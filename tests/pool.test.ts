import { liveOdds, poolTotals, refundAll, settle, type PoolBet } from "@/lib/pool";

const t0 = new Date("2026-12-01T10:00:00Z");
const bet = (id: string, pick: "1" | "X" | "2", euros: number, minute = 0): PoolBet => ({ id, pick, amountCents: Math.round(euros * 100), createdAt: new Date(t0.getTime() + minute * 60_000) });
const total = (payouts: { amountCents: number }[]) => payouts.reduce((s, p) => s + p.amountCents, 0);

describe("reparto proporcional del pool", () => {
  it("el ejemplo del enunciado: el bote se reparte en proporción a lo apostado", () => {
    // Bote 60 €: Ana 10 € y Beto 30 € al 1 (aciertan), Carla 20 € al X.
    const bets = [bet("ana", "1", 10), bet("beto", "1", 30, 1), bet("carla", "X", 20, 2)];
    expect(settle(bets, "1")).toEqual([
      { id: "ana", kind: "win", amountCents: 1500 },
      { id: "beto", kind: "win", amountCents: 4500 },
      { id: "carla", kind: "lose", amountCents: 0 },
    ]);
  });

  it("se reparte EXACTAMENTE el bote: los céntimos que sobran van al mayor resto", () => {
    // 100 € entre tres apuestas iguales: 33,33 + 33,33 + 33,34.
    const bets = [bet("a", "2", 10), bet("b", "2", 10, 1), bet("c", "2", 10, 2), bet("d", "1", 70, 3)];
    const p = settle(bets, "2");
    expect(total(p)).toBe(10_000);
    expect(p.filter((x) => x.kind === "win").map((x) => x.amountCents)).toEqual([3334, 3333, 3333]); // empate de restos: la más antigua
  });

  it("con importes raros, nunca se pierde ni se inventa un céntimo", () => {
    let seed = 7;
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    for (let round = 0; round < 300; round++) {
      const bets = Array.from({ length: 1 + Math.floor(rand() * 40) }, (_, i) => bet(`b${i}`, (["1", "X", "2"] as const)[Math.floor(rand() * 3)], 1 + Math.floor(rand() * 49_900) / 100, i));
      for (const result of ["1", "X", "2"] as const) {
        const p = settle(bets, result);
        expect(total(p)).toBe(poolTotals(bets).totalCents); // siempre el bote entero
        for (const x of p) expect(Number.isInteger(x.amountCents) && x.amountCents >= 0).toBe(true);
      }
    }
  });

  it("quien apuesta el doble cobra el doble (salvo un céntimo de redondeo)", () => {
    const p = settle([bet("a", "X", 7), bet("b", "X", 14, 1), bet("c", "1", 9.99, 2)], "X");
    const [a, b] = p;
    expect(Math.abs(b.amountCents - 2 * a.amountCents)).toBeLessThanOrEqual(1);
  });

  it("si nadie acierta, se devuelve a cada uno lo suyo", () => {
    const bets = [bet("a", "1", 10), bet("b", "1", 5.5, 1)];
    expect(settle(bets, "X")).toEqual([
      { id: "a", kind: "refund", amountCents: 1000 },
      { id: "b", kind: "refund", amountCents: 550 },
    ]);
  });

  it("si todos aciertan, cada uno recupera lo suyo", () => {
    expect(settle([bet("a", "2", 10), bet("b", "2", 20, 1)], "2").map((p) => p.amountCents)).toEqual([1000, 2000]);
  });

  it("sin apuestas no hay nada que repartir", () => {
    expect(settle([], "1")).toEqual([]);
  });

  it("anular devuelve todo", () => {
    expect(refundAll([{ id: "a", amountCents: 1234 }])).toEqual([{ id: "a", kind: "refund", amountCents: 1234 }]);
  });
});

describe("cuotas en vivo", () => {
  it("bote / lo apostado a esa casilla; null si nadie apostó ahí", () => {
    const { byPick, totalCents } = poolTotals([bet("a", "1", 10), bet("b", "1", 30), bet("c", "X", 20)]);
    expect(byPick).toEqual({ "1": 4000, X: 2000, "2": 0 });
    expect(totalCents).toBe(6000);
    expect(liveOdds(byPick)).toEqual({ "1": 1.5, X: 3, "2": null });
  });
});
