import { isPick } from "./match";
import { MAX_BET_CENTS, MIN_BET_CENTS, parseEuros } from "./money";
import type { Pick } from "./types";

// ---------------------------------------------------------------------------
// Validación de todo lo que llega del navegador. El navegador también
// valida, para avisar antes, pero la que vale es esta.
// ---------------------------------------------------------------------------

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = <T>(error: string): Result<T> => ({ ok: false, error });
const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

const EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;

export function normalizeEmail(value: unknown): string {
  return text(value).toLowerCase();
}

export function validateEmail(value: unknown): Result<string> {
  const email = normalizeEmail(value);
  if (!EMAIL_RE.test(email) || email.length > 254) return fail("Ese email no parece válido.");
  return ok(email);
}

/** El partido empieza al menos dentro de 10 minutos, y a lo sumo dentro de un año. */
export const MIN_LEAD_MS = 10 * 60 * 1000;
const MAX_LEAD_MS = 366 * 24 * 60 * 60 * 1000;

export interface MatchInput {
  team1: string;
  team2: string;
  startsAt: Date;
}

export function validateMatch(body: Record<string, unknown>, now: Date): Result<MatchInput> {
  const team1 = text(body.team1);
  const team2 = text(body.team2);
  if (!team1 || !team2) return fail("Faltan los dos equipos.");
  if (team1.length > 40 || team2.length > 40) return fail("Cada equipo puede tener hasta 40 caracteres.");
  if (team1.toLocaleLowerCase("es") === team2.toLocaleLowerCase("es")) return fail("Un equipo no puede jugar contra sí mismo.");
  const startsAt = new Date(text(body.startsAt));
  if (Number.isNaN(startsAt.getTime())) return fail("Falta la fecha y hora del partido.");
  const lead = startsAt.getTime() - now.getTime();
  if (lead < MIN_LEAD_MS) return fail("El partido tiene que empezar al menos dentro de 10 minutos: hasta entonces se apuesta.");
  if (lead > MAX_LEAD_MS) return fail("El partido puede ser a lo sumo dentro de un año.");
  return ok({ team1, team2, startsAt });
}

export function validateBet(body: Record<string, unknown>): Result<{ pick: Pick; amountCents: number }> {
  if (!isPick(body.pick)) return fail("Elige 1, X o 2.");
  const amountCents = parseEuros(text(body.amount));
  if (amountCents === null) return fail("El importe va en euros, por ejemplo 10 o 12,50.");
  if (amountCents < MIN_BET_CENTS) return fail("La apuesta mínima es de 1 €.");
  if (amountCents > MAX_BET_CENTS) return fail("La apuesta máxima es de 500 €.");
  return ok({ pick: body.pick, amountCents });
}

export function validateResult(body: Record<string, unknown>): Result<Pick> {
  return isPick(body.result) ? ok(body.result) : fail("Elige el resultado: 1, X o 2.");
}
