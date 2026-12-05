import { newOrder, orderKey, paymentForm, redsysConfig, sign, signedResponse, TEST_MERCHANT, TEST_URL, verifyResponse } from "@/lib/redsys";

const KEY = TEST_MERCHANT.key; // la clave de pruebas pública de REDSYS

describe("firma HMAC_SHA256_V1, contra ejemplos publicados", () => {
  // Petición y respuesta de ejemplo de la documentación de la librería
  // redsys-pos (MIT), calculadas con la clave de pruebas de REDSYS.
  const REQUEST =
    "eyJEU19NRVJDSEFOVF9BTU9VTlQiOiIxMDAiLCJEU19NRVJDSEFOVF9PUkRFUiI6IjE1MDg0MjgzNjAiLCJEU19NRVJDSEFOVF9NRVJDSEFOVE5BTUUiOiJUZXN0aW5nIFNob3AiLCJEU19NRVJDSEFOVF9NRVJDSEFOVENPREUiOiIzMjcyMzQ2ODgiLCJEU19NRVJDSEFOVF9DVVJSRU5DWSI6Ijk3OCIsIkRTX01FUkNIQU5UX1RSQU5TQUNUSU9OVFlQRSI6IjAiLCJEU19NRVJDSEFOVF9URVJNSU5BTCI6IjEiLCJEU19NRVJDSEFOVF9NRVJDSEFOVFVSTCI6IiIsIkRTX01FUkNIQU5UX1VSTE9LIjoiaHR0cDovL2xvY2FsaG9zdDo4MDgwL3N1Y2Nlc3MiLCJEU19NRVJDSEFOVF9VUkxLTyI6Imh0dHA6Ly9sb2NhbGhvc3Q6ODA4MC9lcnJvciJ9";
  const RESPONSE =
    "eyJEc19EYXRlIjoiMjAlMkYxMCUyRjIwMTciLCJEc19Ib3VyIjoiMTclM0EyMyIsIkRzX1NlY3VyZVBheW1lbnQiOiIwIiwiRHNfQW1vdW50IjoiMTAwIiwiRHNfQ3VycmVuY3kiOiI5NzgiLCJEc19PcmRlciI6IjAwMDA5NjU1RDg0IiwiRHNfTWVyY2hhbnRDb2RlIjoiMzI3MjM0Njg4IiwiRHNfVGVybWluYWwiOiIwMDEiLCJEc19SZXNwb25zZSI6Ijk5MTUiLCJEc19UcmFuc2FjdGlvblR5cGUiOiIwIiwiRHNfTWVyY2hhbnREYXRhIjoiIiwiRHNfQXV0aG9yaXNhdGlvbkNvZGUiOiIrKysrKysiLCJEc19Db25zdW1lckxhbmd1YWdlIjoiMSJ9";

  it("la firma de una petición coincide con la publicada", () => {
    expect(sign(KEY, "1508428360", REQUEST)).toBe("qkMJMWR6Dq32xwbQuguTv39OvXv4KdD1Xg7pZ8phGZI=");
  });

  it("verifica una respuesta publicada (firma en Base64 URL) y la decodifica", () => {
    const r = verifyResponse(KEY, RESPONSE, "vrUsaNbxfonyn4ONUos6oosUaTBY0_SGoKDel6qsHqk");
    expect(r).toEqual({ order: "00009655D84", amountCents: 100, response: "9915", authorized: false, authCode: "++++++" });
  });

  it("una firma alterada, otra clave o parámetros cambiados no pasan", () => {
    expect(verifyResponse(KEY, RESPONSE, "vrUsaNbxfonyn4ONUos6oosUaTBY0_SGoKDel6qsHqX")).toBeNull();
    expect(verifyResponse("Mk9m98IfEblmPfrpsawt7BmxObt98Jev", RESPONSE, "vrUsaNbxfonyn4ONUos6oosUaTBY0_SGoKDel6qsHqk")).toBeNull();
    const tampered = Buffer.from(Buffer.from(RESPONSE, "base64").toString().replace('"Ds_Amount":"100"', '"Ds_Amount":"1"')).toString("base64");
    expect(verifyResponse(KEY, tampered, "vrUsaNbxfonyn4ONUos6oosUaTBY0_SGoKDel6qsHqk")).toBeNull();
    expect(verifyResponse(KEY, "no-es-base64-json", "x")).toBeNull();
    expect(verifyResponse(KEY, Buffer.from("{}").toString("base64"), "x")).toBeNull();
  });

  it("la clave diversificada son 3DES del pedido, en bloques de 8 bytes", () => {
    expect(orderKey(KEY, "1508428360")).toHaveLength(16);
    expect(orderKey(KEY, "12345678")).toHaveLength(8);
  });
});

describe("el formulario de pago", () => {
  const form = paymentForm(redsysConfig({}), {
    order: "1234ABCDEFGH",
    amountCents: 1050,
    description: "Atlético Ribera - CD Albar: Empate",
    notificationUrl: "https://x.test/api/redsys/notificacion",
    okUrl: "https://x.test/pago/resultado?apuesta=1",
    koUrl: "https://x.test/pago/resultado?apuesta=1&ko=1",
  });
  const params = JSON.parse(Buffer.from(form.fields.Ds_MerchantParameters, "base64").toString());

  it("va al TPV de pruebas con el comercio de pruebas, en euros y céntimos", () => {
    expect(form.url).toBe(TEST_URL);
    expect(params).toMatchObject({
      DS_MERCHANT_AMOUNT: "1050",
      DS_MERCHANT_ORDER: "1234ABCDEFGH",
      DS_MERCHANT_MERCHANTCODE: "999008881",
      DS_MERCHANT_CURRENCY: "978",
      DS_MERCHANT_TRANSACTIONTYPE: "0",
      DS_MERCHANT_TERMINAL: "1",
      DS_MERCHANT_MERCHANTURL: "https://x.test/api/redsys/notificacion",
    });
    expect(form.fields.Ds_SignatureVersion).toBe("HMAC_SHA256_V1");
    expect(form.fields.Ds_Signature).toBe(sign(KEY, "1234ABCDEFGH", form.fields.Ds_MerchantParameters));
  });

  it("la configuración sale de las variables de entorno si están", () => {
    expect(redsysConfig({ REDSYS_URL: "http://sim", REDSYS_MERCHANT_CODE: "1", REDSYS_TERMINAL: "2", REDSYS_SECRET_KEY: "k" })).toEqual({ url: "http://sim", merchantCode: "1", terminal: "2", key: "k" });
  });
});

describe("respuestas y pedidos", () => {
  it("una respuesta firmada como REDSYS se verifica; 0000-0099 es pago autorizado", () => {
    for (const [code, ok] of [["0000", true], ["0099", true], ["0100", false], ["0190", false], ["9915", false]] as const) {
      const r = signedResponse(KEY, { Ds_Order: "1234ABCDEFGH", Ds_Amount: "1050", Ds_Response: code, Ds_AuthorisationCode: ok ? "123456" : "" });
      expect(verifyResponse(KEY, r.Ds_MerchantParameters, r.Ds_Signature)).toMatchObject({ order: "1234ABCDEFGH", amountCents: 1050, authorized: ok, authCode: ok ? "123456" : null });
    }
  });

  it("el número de pedido: 12 caracteres, los 4 primeros números", () => {
    for (let i = 0; i < 200; i++) expect(newOrder()).toMatch(/^\d{4}[0-9A-Z]{8}$/);
    expect(newOrder(() => 0)).toBe("000000000000");
  });
});
