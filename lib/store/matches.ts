import type { WithId } from "mongodb";
import { ApiError } from "../api";
import type { Caller } from "../auth";
import { collections, matchToDTO, settlementToDTO, toObjectId, type MatchDoc } from "../db";
import { canClose, canResolve, canVoid, pickName } from "../match";
import { refundAll, settle } from "../pool";
import type { AdminBetDTO, MatchDTO, Pick } from "../types";
import type { MatchInput } from "../validation";
import { notifySettlement } from "./notify";

// ---------------------------------------------------------------------------
// Los partidos: el admin los crea, los cierra, declara el resultado (lo que
// dispara el reparto) o los anula. El pool se calcula siempre a partir de
// las apuestas PAGADAS: una apuesta sin pago confirmado no existe para el
// dinero.
// ---------------------------------------------------------------------------

async function paidBets(matchId: WithId<MatchDoc>["_id"]) {
  const { bets } = await collections();
  return bets.find({ matchId, paymentStatus: "paid" }).sort({ createdAt: 1 }).toArray();
}

async function toDTO(doc: WithId<MatchDoc>, now = new Date()): Promise<MatchDTO> {
  return matchToDTO(doc, await paidBets(doc._id), now);
}

export async function getMatchDoc(id: string): Promise<WithId<MatchDoc>> {
  const _id = toObjectId(id);
  const { matches } = await collections();
  const doc = _id ? await matches.findOne({ _id }) : null;
  if (!doc) throw new ApiError(404, "No existe ese partido.");
  return doc;
}

export async function getMatch(id: string): Promise<MatchDTO> {
  return toDTO(await getMatchDoc(id));
}

/** La portada: los que se pueden apostar o esperan resultado, y los últimos resueltos. */
export async function listPublic(now = new Date()): Promise<{ upcoming: MatchDTO[]; finished: MatchDTO[] }> {
  const { matches } = await collections();
  const [upcoming, finished] = await Promise.all([
    matches.find({ status: { $in: ["open", "closed"] } }).sort({ startsAt: 1 }).limit(50).toArray(),
    matches.find({ status: { $in: ["resolved", "void"] } }).sort({ resolvedAt: -1 }).limit(8).toArray(),
  ]);
  return { upcoming: await Promise.all(upcoming.map((m) => toDTO(m, now))), finished: await Promise.all(finished.map((m) => toDTO(m, now))) };
}

export async function listAdmin(now = new Date()): Promise<MatchDTO[]> {
  const { matches } = await collections();
  const docs = await matches.find({}).sort({ startsAt: -1 }).limit(200).toArray();
  return Promise.all(docs.map((m) => toDTO(m, now)));
}

export async function createMatch(caller: Caller, input: MatchInput): Promise<MatchDTO> {
  const { matches } = await collections();
  const doc: MatchDoc = { ...input, status: "open", result: null, closedAt: null, resolvedAt: null, createdAt: new Date(), createdBy: caller.userId };
  const { insertedId } = await matches.insertOne(doc);
  return matchToDTO({ _id: insertedId, ...doc }, []);
}

/** Cerrar las apuestas antes de la hora (a la hora del partido se cierran solas). */
export async function closeMatch(id: string, now = new Date()): Promise<MatchDTO> {
  const match = await getMatchDoc(id);
  if (!canClose(match, now)) throw new ApiError(409, "Las apuestas de este partido ya están cerradas.");
  const { matches } = await collections();
  const updated = await matches.findOneAndUpdate({ _id: match._id, status: "open" }, { $set: { status: "closed", closedAt: now } }, { returnDocument: "after" });
  if (!updated) throw new ApiError(409, "El partido cambió mientras tanto. Recarga la página.");
  return toDTO(updated, now);
}

/**
 * Declarar el resultado y repartir el pool. Primero se marca el partido
 * como resuelto con un update condicionado (dos clics no resuelven dos
 * veces); después se reparte entre las apuestas pagadas, cada una con su
 * `settlement` (solo si no tenía: si algo falla a medias, repetir no paga
 * dos veces).
 */
export async function resolveMatch(id: string, result: Pick, now = new Date()): Promise<MatchDTO> {
  const match = await getMatchDoc(id);
  if (!canResolve(match, now)) {
    throw new ApiError(409, match.status === "resolved" || match.status === "void" ? "Este partido ya está resuelto." : "Primero hay que cerrar las apuestas.");
  }
  const { matches, bets } = await collections();
  const updated = await matches.findOneAndUpdate(
    { _id: match._id, status: { $in: ["open", "closed"] } },
    { $set: { status: "resolved", result, resolvedAt: now, closedAt: match.closedAt ?? match.startsAt } },
    { returnDocument: "after" },
  );
  if (!updated) throw new ApiError(409, "Otro admin acaba de resolverlo. Recarga la página.");

  const paid = await paidBets(match._id);
  const payouts = settle(
    paid.map((b) => ({ id: b._id.toString(), pick: b.pick, amountCents: b.amountCents, createdAt: b.createdAt })),
    result,
  );
  const nobodyWon = payouts.every((p) => p.kind === "refund");
  const label = pickName(result, match.team1, match.team2);
  for (const p of payouts) {
    const bet = paid.find((b) => b._id.toString() === p.id)!;
    const reason =
      p.kind === "win" ? `Acertaste (${label}): tu parte del pool.` : p.kind === "refund" ? `Nadie acertó (${label}): se devuelve lo apostado.` : `El resultado fue ${label}.`;
    const settlement = { kind: p.kind, amountCents: p.amountCents, reason, at: now };
    const res = await bets.updateOne({ _id: bet._id, settlement: null }, { $set: { settlement } });
    if (res.modifiedCount) await notifySettlement(bet, updated, settlement);
  }
  if (nobodyWon) console.info(`Partido ${id}: nadie acertó; se devolvió lo apostado.`);
  return toDTO(updated, now);
}

/** Anular (partido suspendido): a cada uno se le devuelve lo apostado al saldo. */
export async function voidMatch(id: string, now = new Date()): Promise<MatchDTO> {
  const match = await getMatchDoc(id);
  if (!canVoid(match)) throw new ApiError(409, "Un partido resuelto no se puede anular: el pool ya se repartió.");
  const { matches, bets } = await collections();
  const updated = await matches.findOneAndUpdate(
    { _id: match._id, status: { $in: ["open", "closed"] } },
    { $set: { status: "void", resolvedAt: now, closedAt: match.closedAt ?? now } },
    { returnDocument: "after" },
  );
  if (!updated) throw new ApiError(409, "El partido cambió mientras tanto. Recarga la página.");
  const paid = await paidBets(match._id);
  for (const p of refundAll(paid.map((b) => ({ id: b._id.toString(), amountCents: b.amountCents })))) {
    const bet = paid.find((b) => b._id.toString() === p.id)!;
    const settlement = { kind: "refund" as const, amountCents: p.amountCents, reason: "Partido anulado: se devuelve lo apostado.", at: now };
    const res = await bets.updateOne({ _id: bet._id, settlement: null }, { $set: { settlement } });
    if (res.modifiedCount) await notifySettlement(bet, updated, settlement);
  }
  return toDTO(updated, now);
}

/** Para el admin: todas las apuestas del partido, también las no pagadas. */
export async function adminBets(id: string): Promise<AdminBetDTO[]> {
  const match = await getMatchDoc(id);
  const { bets } = await collections();
  const list = await bets.find({ matchId: match._id }).sort({ createdAt: -1 }).limit(500).toArray();
  return list.map((b) => ({
    id: b._id.toString(),
    email: b.email,
    pick: b.pick,
    amountCents: b.amountCents,
    paymentStatus: b.paymentStatus,
    createdAt: b.createdAt.toISOString(),
    settlement: settlementToDTO(b.settlement),
  }));
}

