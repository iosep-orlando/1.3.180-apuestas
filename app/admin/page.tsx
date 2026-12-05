import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import MatchForm from "@/components/MatchForm";
import { formatDateTime } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/match";
import { formatEuros } from "@/lib/money";
import { listAdmin } from "@/lib/store/matches";

export const metadata: Metadata = { title: "Administración" };

// (El layout ya comprobó que es admin.)
export default async function AdminPage() {
  await connection();
  const matches = await listAdmin();
  return (
    <>
      <h1 className="titulo text-3xl">Administración</h1>
      <div className="mt-6 grid items-start gap-8 lg:grid-cols-[1.6fr_1fr]">
        <section aria-labelledby="todos">
          <h2 id="todos" className="titulo text-lg">Partidos</h2>
          {matches.length === 0 ? (
            <p className="mt-3 text-muted">Todavía no hay partidos. Crea el primero con el formulario.</p>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-2xl border border-line">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line text-xs text-muted">
                  <tr>
                    <th className="px-4 py-3 font-medium">Partido</th>
                    <th className="px-4 py-3 font-medium">Hora</th>
                    <th className="px-4 py-3 text-right font-medium">Bote</th>
                    <th className="px-4 py-3 font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {matches.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-3 font-medium">
                        <Link href={`/admin/partidos/${m.id}`} className="hover:underline underline-offset-4">{m.team1} – {m.team2}</Link>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted">{formatDateTime(m.startsAt)}</td>
                      <td className="px-4 py-3 text-right tabular">{formatEuros(m.pool.totalCents)}</td>
                      <td className="px-4 py-3">
                        {m.status === "closed" ? <span className="rounded-full bg-alerta/10 px-2 py-0.5 text-xs font-medium text-alerta">Falta el resultado</span> : <span className="text-muted">{STATUS_LABEL[m.status]}</span>}
                        {m.result && ` (${m.result})`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <MatchForm />
      </div>
    </>
  );
}
