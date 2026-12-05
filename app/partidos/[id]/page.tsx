import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import BetPanel from "@/components/BetPanel";
import Countdown from "@/components/Countdown";
import { PoolBreakdown } from "@/components/PoolBars";
import { ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { STATUS_LABEL, pickName } from "@/lib/match";
import { formatEuros } from "@/lib/money";
import { getMatch } from "@/lib/store/matches";

export const metadata: Metadata = { title: "Partido" };

export default function MatchPage(props: PageProps<"/partidos/[id]">) {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Link href="/" className="text-sm text-muted hover:text-tinta">← Partidos</Link>
      <Suspense fallback={<p className="mt-6 text-muted">Cargando…</p>}>
        <Detail {...props} />
      </Suspense>
    </main>
  );
}

async function Detail({ params }: PageProps<"/partidos/[id]">) {
  await connection(); // el bote y las cuotas cambian con cada apuesta
  const { id } = await params;
  const match = await getMatch(id).catch((e) => {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  });
  return (
    <div className="mt-4 grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
      <div>
        <p className="text-sm text-muted">
          {formatDateTime(match.startsAt)} · {STATUS_LABEL[match.status]}
          {match.status === "open" && (
            <>
              {" · "}
              <Countdown until={match.startsAt} prefix="se cierra en" done="cerrado" />
            </>
          )}
        </p>
        <h1 className="titulo mt-1 text-3xl">
          {match.team1} <span className="text-muted">–</span> {match.team2}
        </h1>

        <section className="mt-8">
          <p className="etiqueta">Bote</p>
          <p className="cifra mt-1 text-5xl">{formatEuros(match.pool.totalCents)}</p>
          <p className="mt-2 text-sm text-muted">
            en {match.pool.bets} {match.pool.bets === 1 ? "apuesta pagada" : "apuestas pagadas"}
          </p>
        </section>

        <section className="mt-8 rounded-2xl border border-line p-5" aria-labelledby="reparto">
          <h2 id="reparto" className="titulo text-base">Cómo está el bote</h2>
          <div className="mt-4">
            <PoolBreakdown match={match} result={match.status === "resolved" ? match.result : null} />
          </div>
          <p className="mt-5 border-t border-line pt-4 text-xs text-muted">
            La cuota es el bote dividido por lo apostado a esa opción: lo que cobra cada euro si acierta. Cambia con cada apuesta hasta el cierre; al final se reparte el bote entero entre los aciertos.
          </p>
        </section>
      </div>

      <aside className="rounded-2xl border border-line p-5 lg:sticky lg:top-6">
        {match.status === "open" ? (
          <BetPanel match={match} />
        ) : (
          <div className="text-sm">
            <p className="titulo text-base">
              {match.status === "resolved" && match.result
                ? `Salió el ${match.result}: ${pickName(match.result, match.team1, match.team2)}`
                : match.status === "void"
                  ? "Partido anulado"
                  : "Apuestas cerradas"}
            </p>
            <p className="mt-2 text-muted">
              {match.status === "resolved"
                ? "El bote ya se repartió entre los que acertaron. Lo ves en Mi cuenta."
                : match.status === "void"
                  ? "Se devolvió lo apostado a cada uno."
                  : "El partido ya empezó. El bote se reparte cuando el admin declare el resultado."}
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
