import Link from "next/link";
import { formatDateTime } from "@/lib/format";
import { STATUS_LABEL, pickName } from "@/lib/match";
import { formatEuros } from "@/lib/money";
import type { MatchDTO } from "@/lib/types";
import Countdown from "./Countdown";
import { PoolStrip } from "./PoolBars";

const BADGE: Record<MatchDTO["status"], string> = {
  open: "bg-ok/10 text-ok",
  closed: "bg-alerta/10 text-alerta",
  resolved: "bg-hoja text-muted",
  void: "bg-hoja text-muted",
};

/** Un partido en la lista: equipos, hora, bote y cómo se reparte entre 1, X y 2. */
export default function MatchRow({ match }: { match: MatchDTO }) {
  return (
    <li>
      <Link href={`/partidos/${match.id}`} className="grid gap-4 px-5 py-4 transition hover:bg-hoja/60 sm:grid-cols-[1fr_12rem]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">
              {match.team1} <span className="text-muted">–</span> {match.team2}
            </p>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[match.status]}`}>{STATUS_LABEL[match.status]}</span>
          </div>
          <p className="mt-0.5 text-sm text-muted">
            {formatDateTime(match.startsAt)}
            {match.status === "open" && (
              <>
                {" · "}
                <Countdown until={match.startsAt} prefix="cierra en" done="cerrado" />
              </>
            )}
            {match.status === "resolved" && match.result && ` · salió el ${match.result} (${pickName(match.result, match.team1, match.team2)})`}
            {match.status === "void" && " · se devolvió lo apostado"}
          </p>
          <div className="mt-3 max-w-md">
            <PoolStrip match={match} />
          </div>
        </div>
        <div className="sm:text-right">
          <p className="etiqueta">Bote</p>
          <p className="cifra text-2xl">{formatEuros(match.pool.totalCents)}</p>
          <p className="mt-1 text-xs text-muted">{match.pool.bets === 1 ? "1 apuesta" : `${match.pool.bets} apuestas`}</p>
        </div>
      </Link>
    </li>
  );
}
