import { signedResponse, TEST_MERCHANT } from "@/lib/redsys";

// La notificación de REDSYS: cualquiera puede hacer un POST a esa URL, así
// que sin una firma válida no se confirma nada.
const mockConfirm = jest.fn(async () => null);
jest.mock("@/lib/store/bets", () => ({ confirmPayment: (...a: unknown[]) => (mockConfirm as (...x: unknown[]) => unknown)(...a) }));

import { POST } from "@/app/api/redsys/notificacion/route";

const post = (fields: Record<string, string>) => POST(new Request("http://x/api/redsys/notificacion", { method: "POST", body: new URLSearchParams(fields) }));
const reply = signedResponse(TEST_MERCHANT.key, { Ds_Order: "1234ABCDEFGH", Ds_Amount: "1000", Ds_Response: "0000", Ds_AuthorisationCode: "123456" });

beforeEach(() => mockConfirm.mockClear());

it("sin firma, o con una firma falsa: 400 y no se confirma nada", async () => {
  expect((await post({})).status).toBe(400);
  expect((await post({ ...reply, Ds_Signature: "firma-falsa" })).status).toBe(400);
  expect(mockConfirm).not.toHaveBeenCalled();
});

it("con la firma de REDSYS: confirma el pedido", async () => {
  const res = await post(reply);
  expect(res.status).toBe(200);
  expect(mockConfirm).toHaveBeenCalledWith(expect.objectContaining({ order: "1234ABCDEFGH", amountCents: 1000, authorized: true }), "notificacion");
});

it("si falla al guardar, 500 (REDSYS reintenta la notificación)", async () => {
  mockConfirm.mockRejectedValueOnce(new Error("base caída"));
  jest.spyOn(console, "error").mockImplementationOnce(() => {});
  expect((await post(reply)).status).toBe(500);
});
