import type { WithId } from "mongodb";
import { publicUrl } from "../api";
import type { BetDoc, MatchDoc, SettlementDoc } from "../db";
import { escapeHtml } from "../html";
import { pickName } from "../match";
import { formatEuros } from "../money";
import { sendMail } from "../mail";

// ---------------------------------------------------------------------------
// Los avisos por correo. Ninguno es imprescindible: si el correo falla, la
// apuesta o el reparto quedan igual, y se anota en el registro.
// ---------------------------------------------------------------------------

const FOOTER = `<p style="color:#667085;font-size:12px">El Bote es un sitio de práctica: los pagos son de prueba en REDSYS y no hay dinero real.</p>`;
const FOOTER_TEXT = "El Bote es un sitio de práctica: los pagos son de prueba y no hay dinero real.";

async function send(to: string, subject: string, paragraphs: string[], text: string) {
  try {
    await sendMail({ to, subject, html: [...paragraphs.map((p) => `<p>${p}</p>`), FOOTER].join("\n"), text: `${text}\n\n${FOOTER_TEXT}` });
  } catch (error) {
    console.error(`Aviso por correo (${subject})`, error);
  }
}

const vs = (m: MatchDoc) => `${m.team1} - ${m.team2}`;
const link = () => `<a href="${escapeHtml(publicUrl() + "/mi-cuenta")}">Mi cuenta</a>`;

export async function notifyBetPaid(bet: WithId<BetDoc>, match: WithId<MatchDoc>) {
  const choice = pickName(bet.pick, match.team1, match.team2);
  await send(
    bet.email,
    `Apuesta confirmada: ${vs(match)}`,
    [
      `Hemos recibido tu pago. Apuesta de <strong>${escapeHtml(formatEuros(bet.amountCents))}</strong> a <strong>${escapeHtml(choice)}</strong> (${escapeHtml(bet.pick)}) en ${escapeHtml(vs(match))}.`,
      `Número de pedido: ${escapeHtml(bet.order)}. La ves en ${link()}.`,
    ],
    `Apuesta confirmada: ${formatEuros(bet.amountCents)} a ${choice} en ${vs(match)}. Pedido ${bet.order}.`,
  );
}

export async function notifySettlement(bet: WithId<BetDoc>, match: WithId<MatchDoc>, s: SettlementDoc) {
  const subject =
    s.kind === "win" ? `Has ganado ${formatEuros(s.amountCents)} en ${vs(match)}` : s.kind === "refund" ? `Te devolvemos ${formatEuros(s.amountCents)}: ${vs(match)}` : `Resultado: ${vs(match)}`;
  await send(
    bet.email,
    subject,
    [
      `Apostaste ${escapeHtml(formatEuros(bet.amountCents))} a <strong>${escapeHtml(pickName(bet.pick, match.team1, match.team2))}</strong> en ${escapeHtml(vs(match))}.`,
      escapeHtml(s.reason),
      s.amountCents > 0 ? `Se suman <strong>${escapeHtml(formatEuros(s.amountCents))}</strong> a tu saldo. Lo ves en ${link()}.` : `Esta vez no hubo suerte. Tu historial está en ${link()}.`,
    ],
    `${subject}. ${s.reason}`,
  );
}
