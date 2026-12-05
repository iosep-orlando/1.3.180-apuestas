import { canBet, canClose, canResolve, canVoid, effectiveStatus, isPick, pickName } from "@/lib/match";
import { formatEuros, formatOdds, parseEuros } from "@/lib/money";
import { validateBet, validateEmail, validateMatch, validateResult } from "@/lib/validation";

const KICKOFF = new Date("2026-12-06T20:00:00Z");
const m = (status: "open" | "closed" | "resolved" | "void" = "open") => ({ status, startsAt: KICKOFF });
const at = (minBefore: number) => new Date(KICKOFF.getTime() - minBefore * 60_000);

describe("el partido según la hora", () => {
  it("se apuesta hasta un instante antes del inicio; a la hora se cierra solo", () => {
    expect(canBet(m(), at(1))).toBe(true);
    expect(canBet(m(), new Date(KICKOFF.getTime() - 1))).toBe(true);
    expect(canBet(m(), at(0))).toBe(false);
    expect(effectiveStatus(m(), at(0))).toBe("closed");
    expect(effectiveStatus(m(), at(5))).toBe("open");
    expect(canBet(m("closed"), at(60))).toBe(false); // el admin lo cerró antes
  });
  it("qué se puede hacer en cada estado", () => {
    expect(canClose(m(), at(5))).toBe(true);
    expect(canClose(m("closed"), at(5))).toBe(false);
    expect(canResolve(m(), at(5))).toBe(false); // primero se cierra
    expect(canResolve(m(), at(-90))).toBe(true); // ya empezó: cerrado solo
    expect(canResolve(m("closed"), at(5))).toBe(true);
    expect(canResolve(m("resolved"), at(-90))).toBe(false);
    expect(canVoid(m())).toBe(true);
    expect(canVoid(m("closed"))).toBe(true);
    expect(canVoid(m("resolved"))).toBe(false);
    expect(canVoid(m("void"))).toBe(false);
  });
  it("1, X, 2", () => {
    expect(["1", "X", "2", "x", 1, null].map(isPick)).toEqual([true, true, true, false, false, false]);
    expect(pickName("1", "Ribera", "Albar")).toBe("Ribera");
    expect(pickName("X", "Ribera", "Albar")).toBe("Empate");
    expect(pickName("2", "Ribera", "Albar")).toBe("Albar");
  });
});

describe("euros en céntimos", () => {
  it("de texto a céntimos, sin coma flotante", () => {
    expect(parseEuros("10")).toBe(1000);
    expect(parseEuros("10,5")).toBe(1050);
    expect(parseEuros("10,10")).toBe(1010);
    expect(parseEuros("10.10")).toBe(1010);
    expect(parseEuros("1.000")).toBe(100_000);
    expect(parseEuros("1.000,25 €")).toBe(100_025);
    expect(parseEuros("0")).toBeNull();
    expect(parseEuros("10,123")).toBeNull();
    expect(parseEuros("diez")).toBeNull();
    expect(parseEuros("-5")).toBeNull();
  });
  it("de céntimos a texto, y las cuotas", () => {
    expect(formatEuros(1050).replace(/\s/g, " ")).toBe("10,50 €");
    expect(formatEuros(1_234_567).replace(/\s/g, " ")).toBe("12.345,67 €");
    expect(formatOdds(1.5)).toBe("1,50");
    expect(formatOdds(2.3456)).toBe("2,35");
  });
});

describe("validación", () => {
  const NOW = new Date("2026-12-01T12:00:00Z");
  const base = { team1: "Atlético Ribera", team2: "CD Albar", startsAt: "2026-12-06T20:00:00Z" };
  it("partido", () => {
    expect(validateMatch(base, NOW)).toEqual({ ok: true, value: { team1: "Atlético Ribera", team2: "CD Albar", startsAt: new Date(base.startsAt) } });
    expect(validateMatch({ ...base, team2: " atlético ribera " }, NOW)).toMatchObject({ ok: false, error: expect.stringMatching(/sí mismo/) });
    expect(validateMatch({ ...base, team1: "" }, NOW).ok).toBe(false);
    expect(validateMatch({ ...base, team1: "x".repeat(41) }, NOW).ok).toBe(false);
    expect(validateMatch({ ...base, startsAt: "2026-12-01T12:05:00Z" }, NOW)).toMatchObject({ ok: false, error: expect.stringMatching(/10 minutos/) });
    expect(validateMatch({ ...base, startsAt: "2028-01-01T00:00:00Z" }, NOW).ok).toBe(false);
    expect(validateMatch({ ...base, startsAt: "mañana" }, NOW).ok).toBe(false);
  });
  it("apuesta: casilla e importe entre 1 € y 500 €", () => {
    expect(validateBet({ pick: "X", amount: "12,50" })).toEqual({ ok: true, value: { pick: "X", amountCents: 1250 } });
    expect(validateBet({ pick: "3", amount: "10" }).ok).toBe(false);
    expect(validateBet({ pick: "1", amount: "0,99" })).toMatchObject({ ok: false, error: "La apuesta mínima es de 1 €." });
    expect(validateBet({ pick: "1", amount: "500,01" })).toMatchObject({ ok: false, error: "La apuesta máxima es de 500 €." });
    expect(validateBet({ pick: "1", amount: 10 }).ok).toBe(false); // llega como texto
  });
  it("resultado y email", () => {
    expect(validateResult({ result: "2" })).toEqual({ ok: true, value: "2" });
    expect(validateResult({ result: "empate" }).ok).toBe(false);
    expect(validateEmail(" Ana@El-Bote.TEST ")).toEqual({ ok: true, value: "ana@el-bote.test" });
    expect(validateEmail("sin-arroba").ok).toBe(false);
  });
});
