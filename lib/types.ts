// Tipos que comparten el servidor y el navegador (los DTO de la API).
// Todo el dinero va en céntimos de euro (enteros).

export type Role = "admin" | "user";

export interface MeDTO {
  id: string;
  email: string;
  name: string;
  role: Role;
}

/** 1 = gana el local, X = empate, 2 = gana el visitante (como en la quiniela). */
export type Pick = "1" | "X" | "2";

/**
 * open: se aceptan apuestas · closed: cerrado, esperando el resultado ·
 * resolved: resultado declarado y pool repartido · void: anulado, todo devuelto.
 */
export type MatchStatus = "open" | "closed" | "resolved" | "void";

export interface PoolDTO {
  totalCents: number;
  /** Lo apostado (pagado) a cada opción. */
  byPick: Record<Pick, number>;
  /** Cuánto se cobraría por cada euro apostado a esa opción, con lo apostado hasta ahora; null si nadie apostó ahí. */
  odds: Record<Pick, number | null>;
  bets: number;
}

export interface MatchDTO {
  id: string;
  team1: string;
  team2: string;
  startsAt: string;
  status: MatchStatus;
  result: Pick | null;
  resolvedAt: string | null;
  pool: PoolDTO;
}

export type PaymentStatus = "pending" | "paid" | "failed";

export interface SettlementDTO {
  /** win: acertó y cobra su parte · lose: no acertó · refund: se le devuelve lo apostado. */
  kind: "win" | "lose" | "refund";
  amountCents: number;
  reason: string;
  at: string;
}

export interface BetDTO {
  id: string;
  matchId: string;
  match: { team1: string; team2: string; startsAt: string; status: MatchStatus; result: Pick | null };
  pick: Pick;
  amountCents: number;
  paymentStatus: PaymentStatus;
  createdAt: string;
  settlement: SettlementDTO | null;
}

export interface AccountDTO {
  /** Lo ganado y lo devuelto, sumado: el saldo de la cuenta. */
  balanceCents: number;
  wonCents: number;
  refundedCents: number;
  bets: BetDTO[];
}

export interface AdminBetDTO {
  id: string;
  email: string;
  pick: Pick;
  amountCents: number;
  paymentStatus: PaymentStatus;
  createdAt: string;
  settlement: SettlementDTO | null;
}
