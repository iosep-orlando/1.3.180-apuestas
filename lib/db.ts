import { MongoClient, ObjectId, type Db, type WithId } from "mongodb";
import { effectiveStatus } from "./match";
import { liveOdds, poolTotals } from "./pool";
import type { BetDTO, MatchDTO, PaymentStatus, Pick, Role, SettlementDTO } from "./types";

// ---------------------------------------------------------------------------
// MongoDB: UN cliente por proceso (singleton), las colecciones y sus índices.
// Ninguna ruta crea su propio MongoClient: todas pasan por collections().
// ---------------------------------------------------------------------------

declare global {
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}

function getClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Falta la variable de entorno "MONGODB_URI"');
  // En globalThis: en desarrollo la recarga en caliente vuelve a ejecutar
  // los módulos, y sin esto abriría una conexión nueva en cada cambio.
  global._mongoClientPromise ??= new MongoClient(uri).connect();
  return global._mongoClientPromise;
}

/** MONGODB_DB, si no el nombre de la URI, si no "apuestas". */
export function databaseName(uri: string | undefined, explicit: string | undefined): string {
  if (explicit) return explicit;
  const match = uri?.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : "apuestas";
}

export async function getDb(): Promise<Db> {
  return (await getClient()).db(databaseName(process.env.MONGODB_URI, process.env.MONGODB_DB));
}

/** Para los scripts: cierra la conexión y deja terminar el proceso. */
export async function closeDb(): Promise<void> {
  const client = await global._mongoClientPromise;
  await client?.close();
  global._mongoClientPromise = undefined;
}

// --- Documentos --------------------------------------------------------------

export interface UserDoc {
  email: string;
  name: string;
  /** Se recalcula en cada ingreso con ADMIN_EMAILS (lib/roles.ts). */
  role: Role;
  createdAt: Date;
}

/** Un enlace para entrar. Solo se guarda el hash del token: la base no sirve para entrar. */
export interface MagicLinkDoc {
  email: string;
  tokenHash: string;
  expiresAt: Date;
  used: boolean;
  usedAt: Date | null;
  createdAt: Date;
}

export interface MatchDoc {
  team1: string;
  team2: string;
  /** La hora del partido: a partir de ahí no se apuesta. */
  startsAt: Date;
  status: "open" | "closed" | "resolved" | "void";
  result: Pick | null;
  closedAt: Date | null;
  resolvedAt: Date | null;
  createdAt: Date;
  createdBy: ObjectId;
}

export interface SettlementDoc {
  kind: "win" | "lose" | "refund";
  amountCents: number;
  reason: string;
  at: Date;
}

/**
 * La apuesta, con su pago al lado: solo cuenta (para el pool y el reparto)
 * si paymentStatus es "paid". Lo que ganó o se le devolvió queda en
 * `settlement`, junto a la apuesta que lo generó.
 */
export interface BetDoc {
  matchId: ObjectId;
  userId: ObjectId;
  email: string;
  pick: Pick;
  amountCents: number;
  /** Ds_Merchant_Order de REDSYS: 12 caracteres, único. */
  order: string;
  paymentStatus: PaymentStatus;
  payment: { response: string; authCode: string | null; at: Date; via: "notificacion" | "retorno" } | null;
  createdAt: Date;
  settlement: SettlementDoc | null;
}

/** Un mail guardado en la bandeja de demo (MAIL_TRANSPORT=outbox) en vez de enviarse. */
export interface OutboxDoc {
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
  attachments: { filename: string; size: number; contentType: string }[];
  createdAt: Date;
}

let indexes: Promise<unknown> | undefined;

export async function collections() {
  const db = await getDb();
  const c = {
    users: db.collection<UserDoc>("users"),
    magicLinks: db.collection<MagicLinkDoc>("magic_links"),
    matches: db.collection<MatchDoc>("matches"),
    bets: db.collection<BetDoc>("bets"),
    outbox: db.collection<OutboxDoc>("outbox"),
  };
  indexes ??= Promise.all([
    c.users.createIndex({ email: 1 }, { unique: true }),
    c.magicLinks.createIndex({ tokenHash: 1 }, { unique: true }),
    c.magicLinks.createIndex({ email: 1, createdAt: -1 }),
    // MongoDB borra solo los enlaces vencidos (índice TTL).
    c.magicLinks.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    c.matches.createIndex({ status: 1, startsAt: 1 }),
    // El número de pedido de REDSYS identifica el pago: único.
    c.bets.createIndex({ order: 1 }, { unique: true }),
    c.bets.createIndex({ matchId: 1, paymentStatus: 1 }),
    c.bets.createIndex({ userId: 1, createdAt: -1 }),
    // La bandeja de demo se vacía sola: cada mail dura 3 días.
    c.outbox.createIndex({ createdAt: 1 }, { expireAfterSeconds: 3 * 24 * 60 * 60 }),
    c.outbox.createIndex({ to: 1, createdAt: -1 }),
  ]);
  await indexes;
  return c;
}

/** ObjectId de un texto, o null si no es un id válido (evita un 500 con ids basura). */
export function toObjectId(id: unknown): ObjectId | null {
  return typeof id === "string" && ObjectId.isValid(id) && String(new ObjectId(id)) === id ? new ObjectId(id) : null;
}

/** Error de índice único (código 11000). */
export function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

// --- Documento → DTO -------------------------------------------------------------

/** El partido para mostrar, con el pool calculado a partir de las apuestas PAGADAS. */
export function matchToDTO(doc: WithId<MatchDoc>, paidBets: { pick: Pick; amountCents: number }[], now = new Date()): MatchDTO {
  const { byPick, totalCents } = poolTotals(paidBets);
  return {
    id: doc._id.toString(),
    team1: doc.team1,
    team2: doc.team2,
    startsAt: doc.startsAt.toISOString(),
    status: effectiveStatus(doc, now),
    result: doc.result,
    resolvedAt: doc.resolvedAt?.toISOString() ?? null,
    pool: { totalCents, byPick, odds: liveOdds(byPick), bets: paidBets.length },
  };
}

export const settlementToDTO = (s: SettlementDoc | null): SettlementDTO | null =>
  s ? { kind: s.kind, amountCents: s.amountCents, reason: s.reason, at: s.at.toISOString() } : null;

export function betToDTO(bet: WithId<BetDoc>, match: WithId<MatchDoc> | undefined, now = new Date()): BetDTO {
  return {
    id: bet._id.toString(),
    matchId: bet.matchId.toString(),
    match: match
      ? { team1: match.team1, team2: match.team2, startsAt: match.startsAt.toISOString(), status: effectiveStatus(match, now), result: match.result }
      : { team1: "—", team2: "—", startsAt: bet.createdAt.toISOString(), status: "void", result: null },
    pick: bet.pick,
    amountCents: bet.amountCents,
    paymentStatus: bet.paymentStatus,
    createdAt: bet.createdAt.toISOString(),
    settlement: settlementToDTO(bet.settlement),
  };
}
