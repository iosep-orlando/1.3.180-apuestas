import { expect, test, type Browser, type Page } from "@playwright/test";

// El flujo completo del dinero, como lo haría la gente: el admin crea un
// partido, tres personas se registran (enlace mágico) y apuestan pagando en
// la pasarela, el admin declara el resultado y cada uno ve su saldo.

const run = Date.now().toString(36); // emails nuevos en cada ejecución
const email = (name: string) => `${name}-${run}@e2e.test`;

/** Registro / login con enlace mágico, leyendo el correo de la bandeja de demo. */
async function login(page: Page, address: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(address);
  await page.getByRole("button", { name: "Envíame el enlace" }).click();
  await expect(page.getByText("Revisa tu correo")).toBeVisible();
  const { mails } = await (await page.request.get(`/api/outbox?para=${encodeURIComponent(address)}`)).json();
  const html = await (await page.request.get(`/api/outbox/${mails[0].id}`)).text();
  const link = html.match(/href="([^"]+auth\/verify[^"]+)"/)![1].replace(/&amp;/g, "&");
  await page.goto(link);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/auth"));
}

async function newUser(browser: Browser, address: string) {
  const page = await (await browser.newContext()).newPage();
  await login(page, address);
  return page;
}

/** Apuesta y paga en la pasarela (simulada). `pagar` elige qué botón tocar. */
async function bet(page: Page, matchUrl: string, pick: "1" | "X" | "2", euros: string, pagar = "#pagar") {
  await page.goto(matchUrl);
  await page.getByRole("radio", { name: new RegExp(`^${pick}:`) }).click();
  await page.getByLabel("Importe (€)").fill(euros);
  await page.getByRole("button", { name: /^Pagar .+ con tarjeta$/ }).click();
  await page.waitForURL(/\/api\/redsys-sim/);
  await page.click(pagar);
  await page.waitForURL(/\/pago\/resultado/);
}

/** "21:00" de dentro de una hora, en hora de Madrid, para el campo datetime-local. */
function inAnHourMadrid() {
  const d = new Date(Date.now() + 60 * 60_000);
  const f = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  return f.format(d).replace(" ", "T");
}

test("registro, apuesta, pago, resolución y saldo", async ({ browser }) => {
  // El admin crea el partido.
  const admin = await newUser(browser, "admin@e2e.test");
  await expect(admin).toHaveURL(/\/admin$/);
  const local = `Local ${run}`;
  await admin.getByLabel("Local (1)").fill(local);
  await admin.getByLabel("Visitante (2)").fill("Visitante E2E");
  await admin.getByLabel("Fecha y hora del partido").fill(inAnHourMadrid());
  await admin.getByRole("button", { name: "Crear partido" }).click();
  await admin.waitForURL(/\/admin\/partidos\/[0-9a-f]{24}$/);
  const matchUrl = admin.url().replace("/admin/partidos/", "/partidos/");

  // Tres personas se registran y apuestan: Ana 10 € y Beto 30 € al 1, Carla 20 € al X.
  const ana = await newUser(browser, email("ana"));
  await bet(ana, matchUrl, "1", "10");
  await expect(ana.getByRole("heading", { name: "Apuesta confirmada" })).toBeVisible();

  const beto = await newUser(browser, email("beto"));
  // Primero la tarjeta se deniega: esa apuesta no cuenta.
  await bet(beto, matchUrl, "1", "500", "#denegar");
  await expect(beto.getByRole("heading", { name: "Pago no realizado" })).toBeVisible();
  // Después paga sin que llegue la notificación (como en localhost): confirma el retorno.
  await bet(beto, matchUrl, "1", "30", "#pagar-sin-notificacion");
  await expect(beto.getByRole("heading", { name: "Apuesta confirmada" })).toBeVisible();

  const carla = await newUser(browser, email("carla"));
  await bet(carla, matchUrl, "X", "20");
  await expect(carla.getByRole("heading", { name: "Apuesta confirmada" })).toBeVisible();

  // El bote: 60 € (los 500 € denegados no cuentan); cuotas 1,50 / 3,00.
  await ana.goto(matchUrl);
  await expect(ana.getByText(/^60,00\s€$/)).toBeVisible();
  await expect(ana.getByText("en 3 apuestas pagadas")).toBeVisible();
  await expect(ana.getByText("cuota 1,50")).toBeVisible();
  await expect(ana.getByText("cuota 3,00")).toBeVisible();

  // El admin cierra, declara el 1 y se reparte.
  await admin.reload();
  await admin.getByRole("button", { name: "Cerrar las apuestas" }).click();
  await admin.getByRole("radio", { name: new RegExp(`^1 · ${local}`) }).click();
  admin.once("dialog", (d) => d.accept());
  await admin.getByRole("button", { name: "Confirmar y repartir" }).click();
  await expect(admin.getByText(/Resuelto · resultado 1/)).toBeVisible();

  // Cada uno ve su saldo: Ana 15 €, Beto 45 €, Carla 0 €.
  for (const [page, saldo] of [[ana, "15,00 €"], [beto, "45,00 €"], [carla, "0,00 €"]] as const) {
    await page.goto("/mi-cuenta");
    await expect(page.getByTestId("saldo")).toHaveText(new RegExp(saldo.replace(" ", "\\s")));
  }
  await expect(carla.getByText(/No acertaste/)).toBeVisible();
});

test("la notificación sin firma no confirma nada, y un apostador no entra a /admin", async ({ browser }) => {
  const page = await newUser(browser, email("dani"));
  const res = await page.request.post("/api/redsys/notificacion", { form: { Ds_MerchantParameters: "e30=", Ds_Signature: "falsa", Ds_SignatureVersion: "HMAC_SHA256_V1" } });
  expect(res.status()).toBe(400);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/mi-cuenta$/);
});
