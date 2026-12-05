import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import AdminMatchActions from "@/components/AdminMatchActions";
import { PICK_BG, PoolBreakdown } from "@/components/PoolBars";
import { ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/match";
import { formatEuros } from "@/lib/money";
import { adminBets, getMatch } from "@/lib/store/matches";
import type { PaymentStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Partido" };

const PAYMENT: Record<PaymentStatus, { label: string; cls: string }> = {
  paid: { label: "Pagada", cls: "bg-ok/10 text-ok" },
  pending: { label: "Pendiente", cls: "bg-alerta/10 text-alerta" },
  failed: { label: "Denegada", cls: "bg-error/10 text-error" },
};

// (El layout ya comprobó que es admin.)
export default async function AdminMatchPage({ params }: PageProps<"/admin/partidos/[id]">) {
  await connection();
  const { id } = await params;
  const match = await getMatch(id).catch((e) => {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  });
  const bets = await adminBets(id);
  return (
    <>
      <Link href="/admin" className="text-sm text-muted hover:text-tinta">← Administración</Link>
      <p className="mt-4 text-sm text-muted">
        {formatDateTime(match.startsAt)} · {STATUS_LABEL[match.status]}
        {match.result && ` · resultado ${match.result}`}
      </p>
      <h1 className="titulo mt-1 text-3xl">
        {match.team1} – {match.team2}
      </h1>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-line p-5">
            <p className="etiqueta">Bote</p>
            <p className="cifra mt-1 text-4xl">{formatEuros(match.pool.totalCents)}</p>
            <p className="mb-5 mt-1 text-sm text-muted">{match.pool.bets} apuestas pagadas</p>
            <PoolBreakdown match={match} result={match.result} />
          </section>
          <section className="overflow-hidden rounded-2xl border border-line">
            <div className="px-5 pt-5">
              <h2 className="titulo text-base">Apuestas</h2>
              <p className="text-sm text-muted">Las no pagadas no cuentan para el bote ni para el reparto.</p>
            </div>
            {bets.length === 0 ? (
              <p className="px-5 pb-5 pt-2 text-muted">Todavía no hay apuestas.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="mt-3 w-full text-left text-sm">
                  <thead className="border-y border-line text-xs text-muted">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Apostador</th>
                      <th className="px-5 py-2.5 font-medium">Opción</th>
                      <th className="px-5 py-2.5 text-right font-medium">Importe</th>
                      <th className="px-5 py-2.5 font-medium">Pago</th>
                      <th className="px-5 py-2.5 text-right font-medium">Cobra</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {bets.map((b) => (
                      <tr key={b.id}>
                        <td className="px-5 py-3">{b.email}</td>
                        <td className="px-5 py-3">
                          <span className="inline-flex items-center gap-1.5 font-medium"><span className={`h-2 w-2 rounded-full ${PICK_BG[b.pick]}`} aria-hidden="true" />{b.pick}</span>
                        </td>
                        <td className="px-5 py-3 text-right tabular">{formatEuros(b.amountCents)}</td>
                        <td className="px-5 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${PAYMENT[b.paymentStatus].cls}`}>{PAYMENT[b.paymentStatus].label}</span></td>
                        <td className={`px-5 py-3 text-right tabular ${b.settlement?.kind === "win" ? "font-medium text-ok" : ""}`}>{b.settlement ? formatEuros(b.settlement.amountCents) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
        <AdminMatchActions match={match} />
      </div>
    </>
  );
}
