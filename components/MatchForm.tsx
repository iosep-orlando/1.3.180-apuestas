"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, errorMessage } from "@/lib/fetcher";
import type { MatchDTO } from "@/lib/types";
import FormError from "./FormError";
import { button, hint, input, label } from "./ui";

/**
 * "2026-12-06T21:00" (hora de Madrid, del campo) → ISO. Madrid cambia de
 * hora en verano: se calcula el desfase de esa fecha con Intl.
 */
export function fromMadrid(local: string): string {
  if (!local) return "";
  const guess = new Date(`${local}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Madrid", timeZoneName: "longOffset" }).formatToParts(guess);
  const offset = parts.find((p) => p.type === "timeZoneName")?.value.replace("GMT", "") || "+00:00";
  return new Date(`${local}:00${offset}`).toISOString();
}

export default function MatchForm() {
  const router = useRouter();
  const [form, setForm] = useState({ team1: "", team2: "", startsAt: "" });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (field: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [field]: e.target.value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const { match } = await api<{ match: MatchDTO }>("/api/matches", { method: "POST", json: { ...form, startsAt: fromMadrid(form.startsAt) } });
      router.push(`/admin/partidos/${match.id}`);
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-line p-5" aria-labelledby="nuevo">
      <h2 id="nuevo" className="titulo text-lg">Nuevo partido</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="team1" className={label}>Local (1)</label>
          <input id="team1" required maxLength={40} value={form.team1} onChange={set("team1")} placeholder="Atlético Ribera" className={input} />
        </div>
        <div>
          <label htmlFor="team2" className={label}>Visitante (2)</label>
          <input id="team2" required maxLength={40} value={form.team2} onChange={set("team2")} placeholder="CD Albar" className={input} />
        </div>
      </div>
      <div>
        <label htmlFor="startsAt" className={label}>Fecha y hora del partido</label>
        <input id="startsAt" type="datetime-local" required value={form.startsAt} onChange={set("startsAt")} className={input} />
        <p className={hint}>Hora de Madrid. A esa hora se cierran las apuestas solas.</p>
      </div>
      <FormError message={error} />
      <button type="submit" disabled={pending} className={`${button} w-full`}>{pending ? "Creando…" : "Crear partido"}</button>
    </form>
  );
}
