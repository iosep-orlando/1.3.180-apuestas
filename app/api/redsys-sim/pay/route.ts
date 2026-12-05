import { redsysConfig, signedResponse } from "@/lib/redsys";

// SIMULADOR DE REDSYS (ver ../route.ts): el pago. Arma la respuesta firmada
// como REDSYS, avisa al servidor (salvo "sin notificación") y vuelve al
// comercio por URLOK o URLKO con los parámetros en la URL.
export async function POST(request: Request) {
  if (process.env.REDSYS_SIMULATOR !== "1") return new Response("No encontrado", { status: 404 });
  const form = await request.formData();
  const action = String(form.get("accion"));
  const req = JSON.parse(Buffer.from(String(form.get("Ds_MerchantParameters")), "base64").toString("utf8")) as Record<string, string>;
  const paid = action !== "denegar";
  const response = signedResponse(redsysConfig().key, {
    Ds_Date: encodeURIComponent(new Date().toLocaleDateString("es-ES")),
    Ds_Amount: req.DS_MERCHANT_AMOUNT,
    Ds_Currency: req.DS_MERCHANT_CURRENCY,
    Ds_Order: req.DS_MERCHANT_ORDER,
    Ds_MerchantCode: req.DS_MERCHANT_MERCHANTCODE,
    Ds_Terminal: req.DS_MERCHANT_TERMINAL,
    Ds_Response: paid ? "0000" : "0190",
    Ds_AuthorisationCode: paid ? "123456" : "",
    Ds_TransactionType: "0",
  });
  if (action === "pagar") {
    await fetch(req.DS_MERCHANT_MERCHANTURL, { method: "POST", body: new URLSearchParams(response) }).catch((e) => console.error("Simulador: notificación", e));
  }
  const back = new URL(paid ? req.DS_MERCHANT_URLOK : req.DS_MERCHANT_URLKO);
  for (const [k, v] of Object.entries(response)) back.searchParams.set(k, v);
  return Response.redirect(back.toString(), 303);
}
