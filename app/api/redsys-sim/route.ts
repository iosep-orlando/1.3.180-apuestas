import { escapeHtml } from "@/lib/html";
import { formatEuros } from "@/lib/money";
import { redsysConfig, sign } from "@/lib/redsys";

// ---------------------------------------------------------------------------
// SIMULADOR DE REDSYS, solo para los tests de punta a punta (Playwright) y
// las pruebas sin conexión: hace de "página de pago" en la misma app. Solo
// existe con REDSYS_SIMULATOR=1 y nunca en producción; si no, 404.
//
// Comprueba la firma de la petición igual que REDSYS, y al pagar responde
// como REDSYS: notificación firmada al servidor y vuelta a URLOK/URLKO.
// ---------------------------------------------------------------------------

const simulatorEnabled = () => process.env.REDSYS_SIMULATOR === "1";

export async function POST(request: Request) {
  if (!simulatorEnabled()) return new Response("No encontrado", { status: 404 });
  const form = await request.formData();
  const params = String(form.get("Ds_MerchantParameters") ?? "");
  const signature = String(form.get("Ds_Signature") ?? "");
  let data: Record<string, string>;
  try {
    data = JSON.parse(Buffer.from(params, "base64").toString("utf8"));
  } catch {
    return new Response("Parámetros ilegibles", { status: 400 });
  }
  if (sign(redsysConfig().key, data.DS_MERCHANT_ORDER, params) !== signature) {
    return new Response("SIS0042: la firma de la petición no es válida", { status: 400 });
  }
  const hidden = `<input type="hidden" name="Ds_MerchantParameters" value="${escapeHtml(params)}">`;
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TPV de pruebas (simulado)</title>
<style>body{font-family:system-ui,sans-serif;background:#eef1f4;margin:0;padding:40px 16px;color:#1b1f24}main{max-width:420px;margin:auto;background:#fff;border-radius:8px;padding:24px;box-shadow:0 1px 3px #0002}h1{font-size:18px;margin:0 0 4px}p{color:#555}.total{font-size:28px;font-weight:700;color:#1b1f24}button{width:100%;padding:12px;border:0;border-radius:6px;font-size:16px;margin-top:8px;cursor:pointer}.pagar{background:#c8102e;color:#fff}.denegar{background:#e5e7eb}</style></head>
<body><main><h1>TPV Virtual · entorno de pruebas (simulado)</h1><p>${escapeHtml(data.DS_MERCHANT_PRODUCTDESCRIPTION ?? "")}</p>
<p class="total">${escapeHtml(formatEuros(Number(data.DS_MERCHANT_AMOUNT)))}</p><p>Pedido ${escapeHtml(data.DS_MERCHANT_ORDER)}</p>
<form method="post" action="/api/redsys-sim/pay">${hidden}<input type="hidden" name="accion" value="pagar"><button class="pagar" id="pagar">Pagar</button></form>
<form method="post" action="/api/redsys-sim/pay">${hidden}<input type="hidden" name="accion" value="pagar-sin-notificacion"><button class="denegar" id="pagar-sin-notificacion">Pagar (sin notificación, como en localhost)</button></form>
<form method="post" action="/api/redsys-sim/pay">${hidden}<input type="hidden" name="accion" value="denegar"><button class="denegar" id="denegar">Denegar</button></form>
</main></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
