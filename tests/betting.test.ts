import type { Caller } from "@/lib/auth";
import { signedResponse, TEST_MERCHANT, verifyResponse } from "@/lib/redsys";
import { freshCollections } from "./helpers/db";

// El flujo del dinero de punta a punta, con la base en memoria (con sus
// índices únicos) y el correo anotado: apostar → pagar (respuesta firmada
// de REDSYS) → cerrar → resolver → saldo.

let mockCols = freshCollections();
const mockMails: { to: string; subject: string }[] = [];
jest.mock("@/lib/db", () => ({ ...jest.requireActual("@/lib/db"), collections: async () => mockCols }));
jest.mock("@/lib/mail", () => ({ sendMail: async (m: { to: string; subject: string }) => void mockMails.push(m) }));

import { closeMatch, createMatch, getMatch, listAdmin, listPublic, resolveMatch, voidMatch, adminBets } from "@/lib/store/matches";
import { confirmPayment, getAccount, getMyBet, startBet } from "@/lib/store/bets";

const H = 3600_000;
let admin: Caller, ana: Caller, beto: Caller, carla: Caller;

async function person(email: string, role: "admin" | "user"): Promise<Caller> {
  const { insertedId } = await mockCols.users.insertOne({ email, name: email.split("@")[0], role, createdAt: new Date() });
  return { userId: insertedId, email, name: email.split("@")[0], role } as Caller;
}

const newMatch = (hours = 2) => createMatch(admin, { team1: "Atlético Ribera", team2: "CD Albar", startsAt: new Date(Date.now() + hours * H) });

/** Lo que haría REDSYS al pagar: una respuesta firmada con la clave de pruebas. */
function redsysReply(order: string, amountCents: number, code = "0000") {
  const r = signedResponse(TEST_MERCHANT.key, { Ds_Order: order, Ds_Amount: String(amountCents), Ds_Response: code, Ds_AuthorisationCode: code === "0000" ? "123456" : "" });
  return verifyResponse(TEST_MERCHANT.key, r.Ds_MerchantParameters, r.Ds_Signature)!;
}

/** Apostar y pagar: devuelve la apuesta como quedó. */
async function betAndPay(who: Caller, matchId: string, pick: "1" | "X" | "2", euros: number, via: "notificacion" | "retorno" = "notificacion") {
  const { betId, form } = await startBet(who, matchId, pick, euros * 100);
  const params = JSON.parse(Buffer.from(form.fields.Ds_MerchantParameters, "base64").toString());
  await confirmPayment(redsysReply(params.DS_MERCHANT_ORDER, euros * 100), via);
  return { betId, order: params.DS_MERCHANT_ORDER as string };
}

/** Lleva el partido al pasado (como si hubiera empezado). */
async function kickOff(id: string) {
  const { ObjectId } = jest.requireActual("mongodb");
  await mockCols.matches.updateOne({ _id: new ObjectId(id) }, { $set: { startsAt: new Date(Date.now() - H) } });
}

beforeEach(async () => {
  mockCols = freshCollections();
  mockMails.length = 0;
  admin = await person("admin@el-bote.test", "admin");
  ana = await person("ana@el-bote.test", "user");
  beto = await person("beto@el-bote.test", "user");
  carla = await person("carla@el-bote.test", "user");
});

describe("apostar y pagar", () => {
  it("la apuesta cuenta recién cuando el pago está confirmado", async () => {
    const m = await newMatch();
    const { form } = await startBet(ana, m.id, "1", 1000);
    expect((await getMatch(m.id)).pool.totalCents).toBe(0); // pendiente: no cuenta
    const params = JSON.parse(Buffer.from(form.fields.Ds_MerchantParameters, "base64").toString());
    expect(params).toMatchObject({ DS_MERCHANT_AMOUNT: "1000", DS_MERCHANT_CURRENCY: "978" });
    expect(params.DS_MERCHANT_MERCHANTURL).toMatch(/\/api\/redsys\/notificacion$/);
    await confirmPayment(redsysReply(params.DS_MERCHANT_ORDER, 1000), "notificacion");
    expect((await getMatch(m.id)).pool).toMatchObject({ totalCents: 1000, bets: 1, byPick: { "1": 1000, X: 0, "2": 0 } });
    expect(mockMails.map((x) => x.subject)).toEqual(["Apuesta confirmada: Atlético Ribera - CD Albar"]);
  });

  it("la notificación y el retorno llegan los dos: se confirma una sola vez", async () => {
    const m = await newMatch();
    const { form } = await startBet(ana, m.id, "X", 500);
    const order = JSON.parse(Buffer.from(form.fields.Ds_MerchantParameters, "base64").toString()).DS_MERCHANT_ORDER;
    const reply = redsysReply(order, 500);
    await Promise.all([confirmPayment(reply, "notificacion"), confirmPayment(reply, "retorno")]);
    expect((await getMatch(m.id)).pool.totalCents).toBe(500);
    expect(mockMails).toHaveLength(1);
  });

  it("un pago denegado, o por otro importe, no cuenta", async () => {
    const m = await newMatch();
    const a = await startBet(ana, m.id, "1", 1000);
    const orderA = JSON.parse(Buffer.from(a.form.fields.Ds_MerchantParameters, "base64").toString()).DS_MERCHANT_ORDER;
    expect((await confirmPayment(redsysReply(orderA, 1000, "0190"), "retorno"))!.paymentStatus).toBe("failed");
    const b = await startBet(beto, m.id, "1", 1000);
    const orderB = JSON.parse(Buffer.from(b.form.fields.Ds_MerchantParameters, "base64").toString()).DS_MERCHANT_ORDER;
    expect((await confirmPayment(redsysReply(orderB, 1, "0000"), "notificacion"))!.paymentStatus).toBe("failed");
    expect((await getMatch(m.id)).pool.totalCents).toBe(0);
    expect(await confirmPayment(redsysReply("9999ZZZZZZZZ", 100), "notificacion")).toBeNull(); // pedido ajeno
  });

  it("no se apuesta con el partido cerrado, en uno que no existe, ni siendo admin", async () => {
    const m = await newMatch();
    await closeMatch(m.id);
    await expect(startBet(ana, m.id, "1", 1000)).rejects.toMatchObject({ status: 409 });
    const started = await newMatch();
    await kickOff(started.id); // a la hora del partido se cierra solo
    await expect(startBet(ana, started.id, "1", 1000)).rejects.toMatchObject({ status: 409 });
    await expect(startBet(ana, "64f0c0ffee00000000000001", "1", 1000)).rejects.toMatchObject({ status: 404 });
    const open = await newMatch();
    await expect(startBet(admin, open.id, "1", 1000)).rejects.toMatchObject({ status: 403 });
  });

  it("cada uno ve solo sus apuestas", async () => {
    const m = await newMatch();
    const { betId } = await betAndPay(ana, m.id, "1", 10);
    expect((await getMyBet(ana, betId)).paymentStatus).toBe("paid");
    await expect(getMyBet(beto, betId)).rejects.toMatchObject({ status: 404 });
    expect((await getAccount(beto)).bets).toEqual([]);
  });
});

describe("resolver y repartir", () => {
  it("el ejemplo completo: 60 € de bote, aciertan Ana (10 €) y Beto (30 €)", async () => {
    const m = await newMatch();
    await betAndPay(ana, m.id, "1", 10);
    await betAndPay(beto, m.id, "1", 30, "retorno");
    await betAndPay(carla, m.id, "X", 20);
    await startBet(carla, m.id, "2", 100 * 100); // sin pagar: no entra en el bote
    expect((await getMatch(m.id)).pool.odds).toEqual({ "1": 1.5, X: 3, "2": null });

    await expect(resolveMatch(m.id, "1")).rejects.toMatchObject({ message: "Primero hay que cerrar las apuestas." });
    await closeMatch(m.id);
    mockMails.length = 0;
    const resolved = await resolveMatch(m.id, "1");
    expect(resolved).toMatchObject({ status: "resolved", result: "1" });

    expect(await getAccount(ana)).toMatchObject({ balanceCents: 1500, wonCents: 1500, refundedCents: 0 });
    expect(await getAccount(beto)).toMatchObject({ balanceCents: 4500 });
    expect(await getAccount(carla)).toMatchObject({ balanceCents: 0 });
    expect((await getAccount(carla)).bets.map((b) => b.settlement?.kind)).toEqual(["lose"]);
    expect(mockMails.map((x) => x.subject.replace(/\s/g, " ")).sort()).toEqual(["Has ganado 15,00 € en Atlético Ribera - CD Albar", "Has ganado 45,00 € en Atlético Ribera - CD Albar", "Resultado: Atlético Ribera - CD Albar"]);
    await expect(resolveMatch(m.id, "2")).rejects.toMatchObject({ status: 409 }); // una sola vez
    await expect(voidMatch(m.id)).rejects.toMatchObject({ status: 409 });
  });

  it("si nadie acierta, cada uno recupera lo apostado", async () => {
    const m = await newMatch();
    await betAndPay(ana, m.id, "1", 10);
    await betAndPay(beto, m.id, "2", 25);
    await kickOff(m.id);
    await resolveMatch(m.id, "X");
    expect(await getAccount(ana)).toMatchObject({ balanceCents: 1000, refundedCents: 1000 });
    expect(await getAccount(beto)).toMatchObject({ balanceCents: 2500 });
  });

  it("anular devuelve lo apostado", async () => {
    const m = await newMatch();
    await betAndPay(ana, m.id, "1", 12.5);
    await voidMatch(m.id);
    expect((await getAccount(ana)).bets[0].settlement).toMatchObject({ kind: "refund", amountCents: 1250, reason: "Partido anulado: se devuelve lo apostado." });
    await expect(voidMatch(m.id)).rejects.toMatchObject({ status: 409 });
  });

  it("un pago que se confirma con el partido ya resuelto se devuelve (no entró en el reparto)", async () => {
    const m = await newMatch();
    await betAndPay(ana, m.id, "1", 10);
    const late = await startBet(beto, m.id, "1", 2000);
    const order = JSON.parse(Buffer.from(late.form.fields.Ds_MerchantParameters, "base64").toString()).DS_MERCHANT_ORDER;
    await kickOff(m.id);
    await resolveMatch(m.id, "1");
    expect(await getAccount(ana)).toMatchObject({ balanceCents: 1000 }); // el bote solo tenía lo de Ana
    await confirmPayment(redsysReply(order, 2000), "notificacion");
    expect((await getAccount(beto)).bets[0].settlement).toMatchObject({ kind: "refund", amountCents: 2000 });
  });

  it("listados y apuestas para el admin", async () => {
    const m = await newMatch();
    await betAndPay(ana, m.id, "2", 5);
    await startBet(beto, m.id, "1", 700);
    expect((await listPublic()).upcoming.map((x) => x.id)).toEqual([m.id]);
    expect((await listAdmin()).map((x) => x.pool.totalCents)).toEqual([500]);
    expect((await adminBets(m.id)).map((b) => [b.email, b.paymentStatus]).sort()).toEqual([["ana@el-bote.test", "paid"], ["beto@el-bote.test", "pending"]]);
    await expect(getMatch("no-es-un-id")).rejects.toMatchObject({ status: 404 });
    await expect(closeMatch(m.id).then(() => closeMatch(m.id))).rejects.toMatchObject({ status: 409 });
  });
});
