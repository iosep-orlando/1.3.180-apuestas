import { connection } from "next/server";
import { Suspense } from "react";
import MatchRow from "@/components/MatchRow";
import { formatEuros } from "@/lib/money";
import { listPublic } from "@/lib/store/matches";
import type { MatchDTO } from "@/lib/types";

// La portada: directamente los partidos, como la pantalla de una app de
// banca (sin portada de marketing). Arriba, tres cifras de contexto.
export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10">
      <Suspense fallback={<p className="text-muted">Cargando los partidos…</p>}>
        <Home />
      </Suspense>
    </main>
  );
}

function Section({ title, note, matches }: { title: string; note?: string; matches: MatchDTO[] }) {
  if (matches.length === 0) return null;
  return (
    <section className="mt-10" aria-labelledby={title}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={title} className="titulo text-lg">{title}</h2>
        {note && <p className="text-sm text-muted">{note}</p>}
      </div>
      <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line">
        {matches.map((m) => <MatchRow key={m.id} match={m} />)}
      </ul>
    </section>
  );
}

async function Home() {
  await connection(); // los partidos y el bote se leen en cada visita
  const { upcoming, finished } = await listPublic();
  const open = upcoming.filter((m) => m.status === "open");
  const waiting = upcoming.filter((m) => m.status === "closed");
  const inPlay = open.reduce((s, m) => s + m.pool.totalCents, 0);
  const paidOut = finished.filter((m) => m.status === "resolved").reduce((s, m) => s + m.pool.totalCents, 0);

  return (
    <>
      <header className="max-w-2xl">
        <h1 className="titulo text-3xl">Apuestas con bote común</h1>
        <p className="mt-2 text-muted">
          Apuesta a 1, X o 2. Todo lo apostado en un partido forma un bote que se reparte entre quienes aciertan, en proporción a lo que apostó cada uno. Sin comisión.
        </p>
      </header>

      <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-3">
        {[
          ["En juego", formatEuros(inPlay)],
          ["Partidos abiertos", String(open.length)],
          ["Repartido (últimos)", formatEuros(paidOut)],
        ].map(([k, v]) => (
          <div key={k} className="bg-white px-5 py-4">
            <dt className="etiqueta">{k}</dt>
            <dd className="cifra mt-1 text-2xl">{v}</dd>
          </div>
        ))}
      </dl>

      {open.length === 0 && <p className="mt-10 rounded-2xl border border-dashed border-line p-8 text-center text-muted">Ahora no hay partidos abiertos.</p>}
      <Section title="Abiertos" note="Se cierran a la hora del partido" matches={open} />
      <Section title="Esperando el resultado" matches={waiting} />
      <Section title="Resultados" matches={finished} />
    </>
  );
}
