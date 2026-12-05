import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PICK_BG } from "@/components/PoolBars";
import { button } from "@/components/ui";
import { AuthError, requireUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { pickName } from "@/lib/match";
import { formatEuros } from "@/lib/money";
import { redsysConfig, verifyResponse } from "@/lib/redsys";
import { confirmPayment, getMyBet } from "@/lib/store/bets";

export const metadata: Metadata = { title: "Tu apuesta" };

// La vuelta desde REDSYS (URLOK o URLKO). Si trae la respuesta firmada, y
// la firma es válida, confirma desde aquí: es el respaldo de la
// notificación, que no llega a localhost. La URL sola no prueba nada: sin
// firma válida, solo se muestra cómo está la apuesta.
export default function PaymentResultPage(props: PageProps<"/pago/resultado">) {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-14">
      <Suspense fallback={<p className="text-muted">Comprobando el pago…</p>}>
        <Result {...props} />
      </Suspense>
    </main>
  );
}

async function Result({ searchParams }: PageProps<"/pago/resultado">) {
  await connection();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : (v ?? ""));
  const response = verifyResponse(redsysConfig().key, one(sp.Ds_MerchantParameters), one(sp.Ds_Signature));
  if (response) await confirmPayment(response, "retorno");

  const caller = await requireUser().catch((e) => {
    if (e instanceof AuthError) return null;
    throw e;
  });
  if (!caller) return <p>Entra con tu email para ver tu apuesta en <Link href="/mi-cuenta" className="font-medium underline underline-offset-4">Mi cuenta</Link>.</p>;
  const bet = await getMyBet(caller, one(sp.apuesta)).catch(() => null);
  if (!bet) return <p>No encontramos esa apuesta. Mira <Link href="/mi-cuenta" className="font-medium underline underline-offset-4">Mi cuenta</Link>.</p>;

  const state =
    bet.paymentStatus === "paid"
      ? { title: "Apuesta confirmada", tone: "bg-ok/10 text-ok", icon: "✓", text: "Hemos recibido tu pago. Te hemos enviado la confirmación por correo." }
      : bet.paymentStatus === "failed" || one(sp.ko) === "1"
        ? { title: "Pago no realizado", tone: "bg-error/10 text-error", icon: "✕", text: "La pasarela no autorizó el pago, así que la apuesta no cuenta. No se te ha cobrado nada." }
        : { title: "Esperando la confirmación", tone: "bg-alerta/10 text-alerta", icon: "…", text: "REDSYS todavía no ha confirmado el pago. En cuanto llegue, la apuesta aparecerá en Mi cuenta." };

  return (
    <div role="status" className="rounded-2xl border border-line p-6">
      <span className={`inline-grid h-10 w-10 place-items-center rounded-full text-lg font-semibold ${state.tone}`} aria-hidden="true">{state.icon}</span>
      <h1 className="titulo mt-4 text-2xl">{state.title}</h1>
      <p className="mt-2 text-sm text-muted">{state.text}</p>
      <dl className="mt-6 space-y-3 border-t border-line pt-5 text-sm">
        <div className="flex justify-between gap-4"><dt className="text-muted">Partido</dt><dd className="text-right font-medium">{bet.match.team1} – {bet.match.team2}</dd></div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Pronóstico</dt>
          <dd className="flex items-center gap-2 font-medium"><span className={`h-2 w-2 rounded-full ${PICK_BG[bet.pick]}`} aria-hidden="true" />{bet.pick} · {pickName(bet.pick, bet.match.team1, bet.match.team2)}</dd>
        </div>
        <div className="flex justify-between gap-4"><dt className="text-muted">Importe</dt><dd className="cifra text-base">{formatEuros(bet.amountCents)}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-muted">Fecha</dt><dd>{formatDateTime(bet.createdAt)}</dd></div>
      </dl>
      <div className="mt-6 grid gap-2">
        {bet.paymentStatus === "paid" ? (
          <Link href="/mi-cuenta" className={button}>Ver mi cuenta</Link>
        ) : (
          <Link href={`/partidos/${bet.matchId}`} className={button}>{bet.paymentStatus === "failed" || one(sp.ko) === "1" ? "Volver a intentarlo" : "Volver al partido"}</Link>
        )}
      </div>
    </div>
  );
}
