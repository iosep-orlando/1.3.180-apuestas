"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useGlobal } from "@/lib/context/GlobalContext";
import { api, errorMessage } from "@/lib/fetcher";
import { pickName } from "@/lib/match";
import { formatEuros, formatOdds, MAX_BET_CENTS, MIN_BET_CENTS, parseEuros } from "@/lib/money";
import { PICKS } from "@/lib/pool";
import type { RedsysForm } from "@/lib/redsys";
import type { MatchDTO, Pick } from "@/lib/types";
import FormError from "./FormError";
import { PICK_BG } from "./PoolBars";
import { button, hint, label } from "./ui";

/** Envía el formulario firmado a REDSYS (POST con redirección, como pide la pasarela). */
function goToRedsys({ url, fields }: RedsysForm) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = url;
  for (const [name, value] of Object.entries(fields)) {
    const field = document.createElement("input");
    field.type = "hidden";
    field.name = name;
    field.value = value;
    form.appendChild(field);
  }
  document.body.appendChild(form);
  form.submit();
}

/**
 * El panel de apuesta: opción, importe, lo que se cobraría y a pagar. La
 * estimación usa el bote de ahora más esta apuesta: cambia con cada apuesta
 * nueva hasta el cierre, y así se dice.
 */
export default function BetPanel({ match }: { match: MatchDTO }) {
  const { me } = useGlobal();
  const [pick, setPick] = useState<Pick | null>(null);
  const [amount, setAmount] = useState("10");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cents = parseEuros(amount);
  const valid = cents !== null && cents >= MIN_BET_CENTS && cents <= MAX_BET_CENTS;
  const payout = pick && valid ? Math.floor(((match.pool.totalCents + cents) * cents) / (match.pool.byPick[pick] + cents)) : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!pick) return;
    setPending(true);
    setError(null);
    try {
      const { form } = await api<{ form: RedsysForm }>(`/api/matches/${match.id}/bets`, { method: "POST", json: { pick, amount } });
      goToRedsys(form);
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <span className={label}>Tu pronóstico</span>
        <div role="radiogroup" aria-label="Tu pronóstico" className="grid grid-cols-3 gap-1 rounded-xl bg-hoja p-1">
          {PICKS.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={pick === p}
              aria-label={`${p}: ${pickName(p, match.team1, match.team2)}`}
              onClick={() => setPick(p)}
              className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-2.5 transition ${pick === p ? "bg-white shadow-sm ring-1 ring-line" : "text-muted hover:text-tinta"}`}
            >
              <span className="flex items-center gap-1.5 text-base font-semibold text-tinta">
                <span className={`h-2 w-2 rounded-full ${PICK_BG[p]}`} aria-hidden="true" />
                {p}
              </span>
              <span className="max-w-full truncate text-xs">{pickName(p, match.team1, match.team2)}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <label htmlFor="importe" className={label}>Importe (€)</label>
        <div className="flex items-center rounded-lg border border-line focus-within:border-pick1 focus-within:ring-4 focus-within:ring-pick1/15">
          <input id="importe" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-lg bg-transparent px-3 py-2.5 text-lg font-medium tabular outline-none" />
          <span className="pr-3 text-muted">€</span>
        </div>
        <div className="mt-2 flex gap-1.5">
          {[5, 10, 20, 50].map((v) => (
            <button key={v} type="button" onClick={() => setAmount(String(v))} className="rounded-full border border-line px-3 py-1 text-sm text-muted tabular hover:border-tinta/30 hover:text-tinta">
              {v} €
            </button>
          ))}
        </div>
        <p className={hint}>Entre 1 € y 500 €.</p>
      </div>

      <dl className="space-y-2 rounded-xl bg-hoja px-4 py-3 text-sm" aria-live="polite">
        <div className="flex justify-between gap-3">
          <dt className="text-muted">Si acierta, cobrarías</dt>
          <dd className="font-semibold tabular">{payout !== null ? `≈ ${formatEuros(payout)}` : "—"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted">Cuota con tu apuesta</dt>
          <dd className="tabular">{payout !== null && cents ? formatOdds(payout / cents) : "—"}</dd>
        </div>
        <p className="pt-1 text-xs text-muted">Estimación con el bote de ahora: cambia con cada apuesta hasta el cierre.</p>
      </dl>

      {!me ? (
        <Link href={`/login?next=${encodeURIComponent(`/partidos/${match.id}`)}`} className={`${button} w-full`}>
          Entra para apostar
        </Link>
      ) : me.role === "admin" ? (
        <p className="text-sm text-muted">El admin organiza los partidos: no apuesta.</p>
      ) : (
        <button type="submit" disabled={!pick || !valid || pending} className={`${button} w-full py-3`}>
          {pending ? "Redirigiendo a la pasarela…" : !pick ? "Elige 1, X o 2" : `Pagar ${valid ? formatEuros(cents) : ""} con tarjeta`}
        </button>
      )}
      <p className="text-center text-xs text-muted">Pago seguro en la pasarela de REDSYS (entorno de pruebas).</p>
      <FormError message={error} />
    </form>
  );
}
