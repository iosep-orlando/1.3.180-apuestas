// ---------------------------------------------------------------------------
// Dinero en céntimos de euro (enteros): 0,1 + 0,2 da 0,30000000000000004 en
// coma flotante, y en un reparto esos restos terminan en céntimos que no
// cuadran con lo cobrado. Los importes se escriben y se leen en formato
// español: "1.234,50 €".
// ---------------------------------------------------------------------------

const EUR = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

/** 123450 → "1234,50 €" (Intl en es-ES no separa los miles con 4 cifras; con 5 o más sí). */
export function formatEuros(cents: number): string {
  return EUR.format(cents / 100);
}

/** El importe más alto de una apuesta: 500 €. El más bajo: 1 €. */
export const MIN_BET_CENTS = 100;
export const MAX_BET_CENTS = 50_000;

/**
 * "10", "10,5", "10,50", "1.000" o "10.50" (con punto decimal) → céntimos.
 * Se convierte con texto, no con parseFloat: 10,10 × 100 no da 1010 exacto.
 * null si no es un importe válido.
 */
export function parseEuros(text: string): number | null {
  const s = text.replace(/\s|€/g, "");
  let int: string, dec = "";
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) {
    [int, dec = ""] = s.replace(/\./g, "").split(",");
  } else if (/^\d+([.,]\d{1,2})?$/.test(s)) {
    [int, dec = ""] = s.split(/[.,]/);
  } else {
    return null;
  }
  const cents = Number(int) * 100 + Number(dec.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

/** Una cuota para mostrar: 2.345 → "2,35". */
export const formatOdds = (odds: number) => odds.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
