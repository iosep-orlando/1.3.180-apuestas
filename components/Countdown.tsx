"use client";

import { timeLeft } from "@/lib/format";
import { useNow } from "@/lib/use-now";

/**
 * Cuánto falta para que empiece el partido (y se cierren las apuestas).
 * Solo para mostrar: el cierre lo aplica el servidor al apostar.
 */
export default function Countdown({ until, done, prefix }: { until: string; done: string; prefix: string }) {
  const now = useNow();
  if (now === null) return <span>&nbsp;</span>;
  const ms = new Date(until).getTime() - now;
  return <span>{ms > 0 ? `${prefix} ${timeLeft(ms)}` : done}</span>;
}
