import { createCipheriv, createHmac, randomInt, timingSafeEqual } from "node:crypto";

// ---------------------------------------------------------------------------
// REDSYS, conexión por redirección, firma HMAC_SHA256_V1:
//
//   1. Los datos del pedido van en un JSON, en Base64: Ds_MerchantParameters.
//   2. La clave del comercio (Base64) se "diversifica" por pedido: se cifra
//      el número de pedido con 3DES (CBC, IV en ceros, relleno con ceros).
//   3. La firma es el HMAC-SHA256 de Ds_MerchantParameters con esa clave
//      diversificada, en Base64: Ds_Signature.
//
// La respuesta (notificación y retorno) llega igual, pero la firma viene en
// Base64 "URL" (- y _ en vez de + y /). Se comprueba recalculándola.
//
// Probado contra los ejemplos publicados de petición y de respuesta con la
// clave de pruebas (tests/redsys.test.ts).
// ---------------------------------------------------------------------------

export const SIGNATURE_VERSION = "HMAC_SHA256_V1";
export const EUR = "978";

/** Los datos públicos del comercio de pruebas de la documentación de REDSYS. */
export const TEST_MERCHANT = { code: "999008881", terminal: "1", key: "sq7HjrUOBfKmC576ILgskD5srU870gJ7" };
export const TEST_URL = "https://sis-t.redsys.es:25443/sis/realizarPago";

export interface RedsysConfig {
  url: string;
  merchantCode: string;
  terminal: string;
  key: string;
}

/** La configuración: variables de entorno, o el comercio de pruebas si faltan. */
export function redsysConfig(env: Record<string, string | undefined> = process.env): RedsysConfig {
  return {
    url: env.REDSYS_URL || TEST_URL,
    merchantCode: env.REDSYS_MERCHANT_CODE || TEST_MERCHANT.code,
    terminal: env.REDSYS_TERMINAL || TEST_MERCHANT.terminal,
    key: env.REDSYS_SECRET_KEY || TEST_MERCHANT.key,
  };
}

/** La clave diversificada del pedido: 3DES-CBC del número de pedido. */
export function orderKey(key: string, order: string): Buffer {
  const cipher = createCipheriv("des-ede3-cbc", Buffer.from(key, "base64"), Buffer.alloc(8, 0));
  cipher.setAutoPadding(false);
  const data = Buffer.from(order, "utf8");
  const padded = Buffer.concat([data, Buffer.alloc((8 - (data.length % 8)) % 8, 0)]);
  return Buffer.concat([cipher.update(padded), cipher.final()]);
}

export function sign(key: string, order: string, merchantParameters: string): string {
  return createHmac("sha256", orderKey(key, order)).update(merchantParameters).digest("base64");
}

/**
 * Número de pedido: 12 caracteres, los 4 primeros numéricos (lo exige
 * REDSYS) y el resto al azar. No se puede repetir en el mismo comercio.
 */
export function newOrder(random: (max: number) => number = randomInt): string {
  const ALPHA = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let order = "";
  for (let i = 0; i < 4; i++) order += String(random(10));
  for (let i = 0; i < 8; i++) order += ALPHA[random(ALPHA.length)];
  return order;
}

export interface PaymentRequest {
  order: string;
  amountCents: number;
  description: string;
  /** Adónde avisa REDSYS servidor a servidor. */
  notificationUrl: string;
  okUrl: string;
  koUrl: string;
}

/** Los tres campos del formulario que el navegador envía a REDSYS. */
export interface RedsysForm {
  url: string;
  fields: { Ds_SignatureVersion: string; Ds_MerchantParameters: string; Ds_Signature: string };
}

export function paymentForm(config: RedsysConfig, req: PaymentRequest): RedsysForm {
  const params = {
    DS_MERCHANT_AMOUNT: String(req.amountCents),
    DS_MERCHANT_ORDER: req.order,
    DS_MERCHANT_MERCHANTCODE: config.merchantCode,
    DS_MERCHANT_CURRENCY: EUR,
    DS_MERCHANT_TRANSACTIONTYPE: "0", // autorización
    DS_MERCHANT_TERMINAL: config.terminal,
    DS_MERCHANT_MERCHANTURL: req.notificationUrl,
    DS_MERCHANT_URLOK: req.okUrl,
    DS_MERCHANT_URLKO: req.koUrl,
    DS_MERCHANT_PRODUCTDESCRIPTION: req.description.slice(0, 125),
    DS_MERCHANT_CONSUMERLANGUAGE: "001", // castellano
  };
  const merchantParameters = Buffer.from(JSON.stringify(params)).toString("base64");
  return {
    url: config.url,
    fields: { Ds_SignatureVersion: SIGNATURE_VERSION, Ds_MerchantParameters: merchantParameters, Ds_Signature: sign(config.key, req.order, merchantParameters) },
  };
}

/** Lo que importa de la respuesta de REDSYS. */
export interface RedsysResult {
  order: string;
  amountCents: number;
  /** Ds_Response: 0000 a 0099 es pago autorizado. */
  response: string;
  authorized: boolean;
  authCode: string | null;
}

const toUrlSafe = (b64: string) => b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/**
 * Comprueba la firma de una respuesta y la decodifica. null si la firma no
 * es válida: entonces no se cree nada de lo que diga.
 */
export function verifyResponse(key: string, merchantParameters: string, signature: string): RedsysResult | null {
  let data: Record<string, string>;
  try {
    data = JSON.parse(Buffer.from(merchantParameters, "base64").toString("utf8"));
  } catch {
    return null;
  }
  const order = data.Ds_Order ?? data.DS_ORDER;
  if (typeof order !== "string" || !order) return null;
  const expected = Buffer.from(toUrlSafe(sign(key, order, merchantParameters)));
  const given = Buffer.from(toUrlSafe(signature));
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const response = String(data.Ds_Response ?? "");
  const code = Number(response);
  const auth = data.Ds_AuthorisationCode ? decodeURIComponent(String(data.Ds_AuthorisationCode)).trim() : "";
  return {
    order,
    amountCents: Number(data.Ds_Amount),
    response,
    authorized: /^\d{1,4}$/.test(response) && code >= 0 && code <= 99,
    authCode: auth || null,
  };
}

/** Para el simulador y los tests: la respuesta firmada que mandaría REDSYS. */
export function signedResponse(key: string, data: Record<string, string>): { Ds_SignatureVersion: string; Ds_MerchantParameters: string; Ds_Signature: string } {
  const merchantParameters = Buffer.from(JSON.stringify(data)).toString("base64");
  return { Ds_SignatureVersion: SIGNATURE_VERSION, Ds_MerchantParameters: merchantParameters, Ds_Signature: toUrlSafe(sign(key, data.Ds_Order, merchantParameters)) };
}
