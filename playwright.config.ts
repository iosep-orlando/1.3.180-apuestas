import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// Pruebas de punta a punta: registro → login → apuesta → pago → resolución
// → saldo, en un navegador de verdad contra la app compilada.
//
// Necesitan MongoDB (usan su propia base, apuestas_e2e). El correo va a la
// bandeja de demo (MAIL_TRANSPORT=outbox), de donde se lee el enlace para
// entrar, y REDSYS se sustituye por el simulador de la propia app
// (REDSYS_SIMULATOR=1): firma y verifica igual que el TPV de pruebas, sin
// depender de la red. La app se compila y arranca sola en el puerto 3100.
// La cadena de MongoDB (con usuario, si tu Mongo lo pide) se toma de
// .env.local, como la app. La base sí es otra: apuestas_e2e.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const PORT = 3100;
const BASE = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: BASE, trace: "retain-on-failure", ...devices["Desktop Chrome"] },
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: BASE,
    timeout: 240_000,
    reuseExistingServer: false,
    env: {
      MONGODB_URI: process.env.MONGODB_URI ?? "mongodb://localhost:27017",
      MONGODB_DB: "apuestas_e2e",
      APP_URL: BASE,
      MAIL_TRANSPORT: "outbox",
      ADMIN_EMAILS: "admin@e2e.test",
      JWT_SECRET: "e2e-solo-para-pruebas-0123456789",
      REDSYS_URL: `${BASE}/api/redsys-sim`,
      REDSYS_SIMULATOR: "1",
    },
  },
});
