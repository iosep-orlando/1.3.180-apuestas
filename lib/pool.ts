import type { Pick } from "./types";

// ---------------------------------------------------------------------------
// El reparto del pool (apuesta mutua). Todo lo apostado se reparte entre
// quienes acertaron, en proporción a lo que apostó cada uno. Sin comisión:
// lo repartido es exactamente lo cobrado.
//
// En céntimos, la proporción casi nunca es exacta: 100 € entre tres
// apuestas iguales dan 33,333… €. Se usa el método del mayor resto: cada uno
// recibe la parte entera, y los céntimos que sobran van, de a uno, a los de
// mayor fracción (a igual fracción, a la apuesta más antigua). Así el total
// repartido es siempre igual al pool, céntimo a céntimo.
// ---------------------------------------------------------------------------

export const PICKS: Pick[] = ["1", "X", "2"];

export interface PoolBet {
  id: string;
  pick: Pick;
  amountCents: number;
  /** Para desempatar los restos: la más antigua primero. */
  createdAt: Date;
}

export type Payout = { id: string; kind: "win" | "lose" | "refund"; amountCents: number };

export function poolTotals(bets: { pick: Pick; amountCents: number }[]) {
  const byPick: Record<Pick, number> = { "1": 0, X: 0, "2": 0 };
  for (const b of bets) byPick[b.pick] += b.amountCents;
  return { byPick, totalCents: byPick["1"] + byPick.X + byPick["2"] };
}

/**
 * Cuánto se cobra por cada euro apostado a una opción, con lo apostado hasta
 * ahora: pool total / apostado a esa opción. Cambia con cada apuesta nueva
 * (por eso es una cuota "en vivo", no una promesa). null si nadie apostó ahí.
 */
export function liveOdds(byPick: Record<Pick, number>): Record<Pick, number | null> {
  const total = byPick["1"] + byPick.X + byPick["2"];
  const odds = (p: Pick) => (byPick[p] > 0 ? total / byPick[p] : null);
  return { "1": odds("1"), X: odds("X"), "2": odds("2") };
}

/**
 * El reparto al declarar el resultado. Solo entran las apuestas pagadas (eso
 * lo filtra quien llama). Si nadie acertó, se devuelve a cada uno lo suyo.
 */
export function settle(bets: PoolBet[], result: Pick): Payout[] {
  const { totalCents } = poolTotals(bets);
  const winners = bets.filter((b) => b.pick === result);
  if (winners.length === 0) return bets.map((b) => ({ id: b.id, kind: "refund", amountCents: b.amountCents }));

  const winnersTotal = winners.reduce((s, b) => s + b.amountCents, 0);
  // Parte entera y resto de cada ganador, con enteros (BigInt no hace falta:
  // 500 € × 100000 apuestas = 5·10^9 céntimos, lejos de 2^53).
  const shares = winners.map((b) => {
    const exact = totalCents * b.amountCents;
    return { bet: b, cents: Math.floor(exact / winnersTotal), remainder: exact % winnersTotal };
  });
  let leftover = totalCents - shares.reduce((s, x) => s + x.cents, 0);
  const byRemainder = [...shares].sort((a, b) => b.remainder - a.remainder || a.bet.createdAt.getTime() - b.bet.createdAt.getTime() || a.bet.id.localeCompare(b.bet.id));
  for (const s of byRemainder) {
    if (leftover === 0) break;
    s.cents += 1;
    leftover -= 1;
  }
  const won = new Map(shares.map((s) => [s.bet.id, s.cents]));
  return bets.map((b) => (won.has(b.id) ? { id: b.id, kind: "win", amountCents: won.get(b.id)! } : { id: b.id, kind: "lose", amountCents: 0 }));
}

/** Anular un partido: a cada uno, lo suyo. */
export function refundAll(bets: { id: string; amountCents: number }[]): Payout[] {
  return bets.map((b) => ({ id: b.id, kind: "refund", amountCents: b.amountCents }));
}
