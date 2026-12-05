import { pickName } from "@/lib/match";
import { formatEuros, formatOdds } from "@/lib/money";
import { PICKS } from "@/lib/pool";
import type { MatchDTO, Pick } from "@/lib/types";

/** Un color por opción, el mismo en todas las pantallas. */
export const PICK_BG: Record<Pick, string> = { "1": "bg-pick1", X: "bg-pickx", "2": "bg-pick2" };
export const PICK_TEXT: Record<Pick, string> = { "1": "text-pick1", X: "text-pickx", "2": "text-pick2" };

const share = (match: MatchDTO, p: Pick) => (match.pool.totalCents ? match.pool.byPick[p] / match.pool.totalCents : 0);

/** La barra apilada del bote: cuánto hay en cada opción (para las listas). */
export function PoolStrip({ match }: { match: MatchDTO }) {
  return (
    <div>
      <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-hoja" aria-hidden="true">
        {PICKS.map((p) => share(match, p) > 0 && <div key={p} className={PICK_BG[p]} style={{ width: `${share(match, p) * 100}%` }} />)}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted tabular">
        {PICKS.map((p) => (
          <span key={p} className="inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${PICK_BG[p]}`} aria-hidden="true" />
            {p} {formatEuros(match.pool.byPick[p])}
          </span>
        ))}
      </p>
    </div>
  );
}

/**
 * El detalle del bote, una fila por opción: lo apostado, el porcentaje del
 * bote y la cuota en vivo (bote / lo apostado ahí). `result` resalta la que
 * salió.
 */
export function PoolBreakdown({ match, result }: { match: MatchDTO; result?: Pick | null }) {
  return (
    <ul className="space-y-4">
      {PICKS.map((p) => {
        const odds = match.pool.odds[p];
        const won = result === p;
        return (
          <li key={p} className={result && !won ? "opacity-45" : ""}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex items-center gap-2 font-medium">
                <span className={`inline-grid h-6 w-6 place-items-center rounded-md text-xs font-semibold text-white ${PICK_BG[p]}`}>{p}</span>
                {pickName(p, match.team1, match.team2)}
                {won && <span className="rounded-full bg-ok/10 px-2 py-0.5 text-xs font-medium text-ok">Resultado</span>}
              </span>
              <span className="text-muted tabular">
                <span className="font-medium text-tinta">{formatEuros(match.pool.byPick[p])}</span> · {Math.round(share(match, p) * 100)} % · {odds ? `cuota ${formatOdds(odds)}` : "sin apuestas"}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-hoja" aria-hidden="true">
              <div className={`h-full rounded-full ${PICK_BG[p]}`} style={{ width: `${share(match, p) * 100}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
