import type { MatchStatus, Pick } from "./types";

// ---------------------------------------------------------------------------
// Las reglas de un partido, sin base de datos (también las usa el
// navegador): cuándo se apuesta y qué se puede hacer en cada estado.
//
//   open ──(cierre: el admin, o la hora del partido)──► closed ──► resolved
//     └──────────────────── anular ───────────────────────┴──────► void
// ---------------------------------------------------------------------------

export const PICK_LABEL: Record<Pick, string> = { "1": "Gana el local", X: "Empate", "2": "Gana el visitante" };

export function pickName(pick: Pick, team1: string, team2: string): string {
  return pick === "1" ? team1 : pick === "2" ? team2 : "Empate";
}

export const STATUS_LABEL: Record<MatchStatus, string> = { open: "Abierto", closed: "Cerrado", resolved: "Resuelto", void: "Anulado" };

/** Lo que vale por la hora: un partido abierto se cierra solo cuando empieza. */
export function effectiveStatus(match: { status: MatchStatus; startsAt: Date }, now: Date): MatchStatus {
  return match.status === "open" && now.getTime() >= match.startsAt.getTime() ? "closed" : match.status;
}

/** ¿Se acepta una apuesta ahora? Lo decide el servidor, con su reloj. */
export function canBet(match: { status: MatchStatus; startsAt: Date }, now: Date): boolean {
  return effectiveStatus(match, now) === "open";
}

/** Declarar el resultado: con las apuestas cerradas, una sola vez. */
export const canResolve = (match: { status: MatchStatus; startsAt: Date }, now: Date) => effectiveStatus(match, now) === "closed";
export const canClose = (match: { status: MatchStatus; startsAt: Date }, now: Date) => effectiveStatus(match, now) === "open";
/** Anular: mientras no esté resuelto (después, el dinero ya se repartió). */
export const canVoid = (match: { status: MatchStatus }) => match.status === "open" || match.status === "closed";

export const isPick = (value: unknown): value is Pick => value === "1" || value === "X" || value === "2";
