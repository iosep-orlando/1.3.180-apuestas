"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, errorMessage } from "@/lib/fetcher";
import { pickName } from "@/lib/match";
import { PICKS } from "@/lib/pool";
import type { MatchDTO, Pick } from "@/lib/types";
import FormError from "./FormError";
import { button, buttonDanger, buttonSecondary } from "./ui";

/** Cerrar las apuestas, declarar el resultado (reparte el bote) o anular. */
export default function AdminMatchActions({ match }: { match: MatchDTO }) {
  const router = useRouter();
  const [result, setResult] = useState<Pick | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(path: string, json?: object) {
    setPending(true);
    setError(null);
    try {
      await api(`/api/matches/${match.id}/${path}`, { method: "POST", json: json ?? {} });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (match.status === "resolved" || match.status === "void") return null;
  return (
    <section className="space-y-4 rounded-2xl border border-line p-5">
      {match.status === "open" ? (
        <>
          <h2 className="titulo text-base">Apuestas abiertas</h2>
          <p className="text-sm text-muted">Se cierran solas a la hora del partido. Puedes cerrarlas antes.</p>
          <button type="button" disabled={pending} onClick={() => run("close")} className={buttonSecondary}>Cerrar las apuestas</button>
        </>
      ) : (
        <>
          <h2 className="titulo text-base">Declarar el resultado</h2>
          <p className="text-sm text-muted">Al confirmar se reparte el bote entre los que acertaron. No se puede deshacer.</p>
          <div role="radiogroup" aria-label="Resultado" className="grid gap-1.5">
            {PICKS.map((p) => (
              <button key={p} type="button" role="radio" aria-checked={result === p} onClick={() => setResult(p)} className={`${result === p ? button : buttonSecondary} justify-start`}>
                {p} · {pickName(p, match.team1, match.team2)}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={!result || pending}
            onClick={() => result && confirm(`¿Resultado ${result} (${pickName(result, match.team1, match.team2)})? Se reparte el bote.`) && run("resolve", { result })}
            className={`${button} w-full`}
          >
            {pending ? "Repartiendo…" : "Confirmar y repartir"}
          </button>
        </>
      )}
      <div className="border-t border-line pt-4">
        <button
          type="button"
          disabled={pending}
          onClick={() => confirm("¿Anular el partido? Se devuelve lo apostado a cada uno.") && run("void")}
          className={buttonDanger}
        >
          Anular el partido
        </button>
        <p className="mt-1 text-xs text-muted">Si se suspende: a cada uno se le devuelve lo apostado al saldo.</p>
      </div>
      <FormError message={error} />
    </section>
  );
}
