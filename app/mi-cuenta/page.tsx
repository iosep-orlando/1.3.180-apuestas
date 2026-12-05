import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PICK_BG } from "@/components/PoolBars";
import { button } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { pickName } from "@/lib/match";
import { formatEuros } from "@/lib/money";
import { pageUser } from "@/lib/page-auth";
import { getAccount } from "@/lib/store/bets";
import type { BetDTO } from "@/lib/types";

export const metadata: Metadata = { title: "Mi cuenta" };

export default function AccountPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10">
      <Suspense fallback={<p className="text-muted">Cargando…</p>}>
        <Account />
      </Suspense>
    </main>
  );
}

// La consulta lleva el userId de la sesión: cada uno ve solo lo suyo.
async function Account() {
  const caller = await pageUser("/mi-cuenta");
  const account = await getAccount(caller);
  return (
    <>
      <section>
        <p className="etiqueta">Saldo</p>
        <p className="cifra mt-1 text-6xl" data-testid="saldo">{formatEuros(account.balanceCents)}</p>
        <p className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <span><span className="text-muted">Ganado </span><span className="font-medium text-ok tabular">+{formatEuros(account.wonCents)}</span></span>
          <span><span className="text-muted">Devuelto </span><span className="font-medium tabular">+{formatEuros(account.refundedCents)}</span></span>
        </p>
        <p className="mt-2 text-xs text-muted">El saldo es la suma de lo ganado y lo devuelto. Cada importe aparece junto a la apuesta que lo generó.</p>
      </section>

      <section className="mt-10" aria-labelledby="movimientos">
        <h2 id="movimientos" className="titulo text-lg">Apuestas</h2>
        {account.bets.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-dashed border-line p-8 text-center">
            <p className="text-muted">Todavía no tienes apuestas pagadas.</p>
            <Link href="/" className={`${button} mt-4`}>Ver los partidos</Link>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
            {account.bets.map((b) => (
              <li key={b.id}>
                <Link href={`/partidos/${b.matchId}`} className="flex items-center gap-4 px-5 py-4 hover:bg-hoja/60">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-semibold text-white ${PICK_BG[b.pick]}`} aria-label={`Apostaste ${b.pick}`}>{b.pick}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{b.match.team1} – {b.match.team2}</span>
                    <span className="block text-sm text-muted">
                      {formatEuros(b.amountCents)} a {pickName(b.pick, b.match.team1, b.match.team2)} · {formatDateTime(b.createdAt)}
                    </span>
                  </span>
                  <Outcome bet={b} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Outcome({ bet }: { bet: BetDTO }) {
  const s = bet.settlement;
  if (!s) return <span className="rounded-full bg-hoja px-2.5 py-1 text-xs text-muted">{bet.match.status === "open" ? "En juego" : "Esperando resultado"}</span>;
  if (s.kind === "win") return <span className="text-right"><span className="block font-semibold text-ok tabular">+{formatEuros(s.amountCents)}</span><span className="text-xs text-muted">Acertaste</span></span>;
  if (s.kind === "refund") return <span className="max-w-48 text-right"><span className="block font-semibold tabular">+{formatEuros(s.amountCents)}</span><span className="text-xs text-muted">{s.reason}</span></span>;
  return <span className="text-right text-sm text-muted">No acertaste ({bet.match.result})</span>;
}
