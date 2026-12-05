import type { WithId } from "mongodb";
import { ApiError, publicUrl } from "../api";
import type { Caller } from "../auth";
import { betToDTO, collections, isDuplicateKey, toObjectId, type BetDoc } from "../db";
import { canBet, pickName } from "../match";
import { newOrder, paymentForm, redsysConfig, type RedsysForm, type RedsysResult } from "../redsys";
import type { AccountDTO, Pick } from "../types";
import { notifyBetPaid, notifySettlement } from "./notify";

// ---------------------------------------------------------------------------
// Apostar y pagar con REDSYS:
//
//   apuesta (pendiente) → formulario firmado → el navegador va a REDSYS →
//   paga → REDSYS avisa al servidor (notificación) y devuelve al usuario
//   (retorno). Cualquiera de los dos, con la firma comprobada, confirma.
//
// La apuesta cuenta solo cuando el pago está confirmado.
// ---------------------------------------------------------------------------

/** Crea la apuesta pendiente y el formulario firmado para ir a pagar. */
export async function startBet(caller: Caller, matchId: string, pick: Pick, amountCents: number, now = new Date()): Promise<{ betId: string; form: RedsysForm }> {
  if (caller.role !== "user") throw new ApiError(403, "El admin organiza los partidos: no apuesta.");
  const { matches, bets } = await collections();
  const _id = toObjectId(matchId);
  const match = _id ? await matches.findOne({ _id }) : null;
  if (!match) throw new ApiError(404, "No existe ese partido.");
  if (!canBet(match, now)) throw new ApiError(409, "Las apuestas de este partido ya están cerradas.");

  // El número de pedido es único: si (muy raramente) se repite, se prueba otro.
  for (let attempt = 0; attempt < 5; attempt++) {
    const order = newOrder();
    const doc: BetDoc = { matchId: match._id, userId: caller.userId, email: caller.email, pick, amountCents, order, paymentStatus: "pending", payment: null, createdAt: now, settlement: null };
    try {
      const { insertedId } = await bets.insertOne(doc);
      const base = publicUrl();
      const form = paymentForm(redsysConfig(), {
        order,
        amountCents,
        description: `${match.team1} - ${match.team2}: ${pickName(pick, match.team1, match.team2)}`,
        notificationUrl: `${base}/api/redsys/notificacion`,
        okUrl: `${base}/pago/resultado?apuesta=${insertedId}`,
        koUrl: `${base}/pago/resultado?apuesta=${insertedId}&ko=1`,
      });
      return { betId: insertedId.toString(), form };
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
    }
  }
  throw new ApiError(500, "No pudimos generar el número de pedido. Inténtalo de nuevo.");
}

/**
 * La respuesta de REDSYS, YA con la firma comprobada. La llaman la
 * notificación (servidor a servidor) y la página de retorno; si llegan las
 * dos, el update condicionado a "pending" hace que solo una la procese.
 */
export async function confirmPayment(result: RedsysResult, via: "notificacion" | "retorno", now = new Date()): Promise<WithId<BetDoc> | null> {
  const { bets, matches } = await collections();
  const bet = await bets.findOne({ order: result.order });
  if (!bet) return null; // un pedido que no es nuestro
  if (bet.paymentStatus !== "pending") return bet; // ya resuelto por el otro camino
  // El importe tiene que ser el de la apuesta: no se acepta un pago por otro importe.
  const ok = result.authorized && result.amountCents === bet.amountCents;
  const updated = await bets.findOneAndUpdate(
    { _id: bet._id, paymentStatus: "pending" },
    { $set: { paymentStatus: ok ? "paid" : "failed", payment: { response: result.response, authCode: result.authCode, at: now, via } } },
    { returnDocument: "after" },
  );
  if (!updated) return bets.findOne({ _id: bet._id });
  if (!ok) return updated;

  const match = await matches.findOne({ _id: bet.matchId });
  if (match && (match.status === "resolved" || match.status === "void")) {
    // El pago llegó con el partido ya resuelto: no entró en el reparto, se devuelve.
    const settlement = { kind: "refund" as const, amountCents: bet.amountCents, reason: "El pago se confirmó con el partido ya resuelto: se devuelve lo apostado.", at: now };
    const res = await bets.findOneAndUpdate({ _id: bet._id, settlement: null }, { $set: { settlement } }, { returnDocument: "after" });
    if (res) await notifySettlement(res, match, settlement);
    return res ?? updated;
  }
  if (match) await notifyBetPaid(updated, match);
  return updated;
}

/** Una apuesta, solo si es de quien pregunta (si no, el mismo 404 que si no existe). */
export async function getMyBet(caller: Caller, id: string) {
  const _id = toObjectId(id);
  const { bets, matches } = await collections();
  const bet = _id ? await bets.findOne({ _id, userId: caller.userId }) : null;
  if (!bet) throw new ApiError(404, "No encontramos esa apuesta.");
  return betToDTO(bet, (await matches.findOne({ _id: bet.matchId })) ?? undefined);
}

/**
 * «Mi cuenta»: el historial de apuestas y el saldo, que es la suma de lo
 * ganado y lo devuelto. Cada importe queda en la apuesta que lo generó, así
 * que el saldo siempre se puede explicar apuesta por apuesta.
 */
export async function getAccount(caller: Caller, now = new Date()): Promise<AccountDTO> {
  const { bets, matches } = await collections();
  const list = await bets.find({ userId: caller.userId, paymentStatus: { $ne: "failed" } }).sort({ createdAt: -1 }).limit(300).toArray();
  const ids = [...new Set(list.map((b) => b.matchId.toString()))].map((s) => toObjectId(s)!);
  const ms = await matches.find({ _id: { $in: ids } }).toArray();
  let wonCents = 0;
  let refundedCents = 0;
  for (const b of list) {
    if (b.settlement?.kind === "win") wonCents += b.settlement.amountCents;
    if (b.settlement?.kind === "refund") refundedCents += b.settlement.amountCents;
  }
  return {
    balanceCents: wonCents + refundedCents,
    wonCents,
    refundedCents,
    bets: list.filter((b) => b.paymentStatus === "paid").map((b) => betToDTO(b, ms.find((m) => m._id.equals(b.matchId)), now)),
  };
}

