// Datos de ejemplo de El Bote (equipos inventados):
//   - el admin y tres apostadores;
//   - dos partidos abiertos con apuestas (uno empieza en unas horas);
//   - uno que ya empezó: apuestas cerradas, esperando el resultado;
//   - uno resuelto, con el bote repartido.
//
//   npm run seed
//
// Lee .env.local. El admin es SEED_ADMIN_EMAIL, o el primero de
// ADMIN_EMAILS, o admin@el-bote.test; para que entre como admin, su email
// tiene que estar en ADMIN_EMAILS.
//
// Las apuestas de ejemplo se cargan ya pagadas (sin pasar por REDSYS). Se
// puede correr las veces que haga falta: rehace solo estos partidos.

import { existsSync } from "node:fs";
import type { ObjectId } from "mongodb";
import { closeDb, collections, type MatchDoc } from "../lib/db";
import { pickName } from "../lib/match";
import { settle } from "../lib/pool";
import { adminEmails, roleFor } from "../lib/roles";
import type { Pick } from "../lib/types";
import { validateEmail } from "../lib/validation";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const H = 3600_000;

async function main() {
  const adminEmail = validateEmail(process.env.SEED_ADMIN_EMAIL || adminEmails()[0] || "admin@el-bote.test");
  if (!adminEmail.ok) throw new Error("SEED_ADMIN_EMAIL no es un email válido.");
  const { users, matches, bets } = await collections();
  const now = new Date();

  const user = async (email: string, name: string) =>
    (await users.findOneAndUpdate({ email }, { $set: { name, role: roleFor(email) }, $setOnInsert: { email, createdAt: now } }, { upsert: true, returnDocument: "after" }))!;
  const admin = await user(adminEmail.value, "Administración");
  const ana = await user("ana@el-bote.test", "Ana");
  const beto = await user("beto@el-bote.test", "Beto");
  const carla = await user("carla@el-bote.test", "Carla");

  const MATCHES: [string, string][] = [
    ["Atlético Ribera", "CD Albar"],
    ["UD Pinares", "Real Montecillo"],
    ["Deportivo Laguna", "SD Olmedo"],
    ["CF Vallejo", "Unión Brezal"],
  ];
  const old = await matches.find({ $or: MATCHES.map(([team1, team2]) => ({ team1, team2 })) }, { projection: { _id: 1 } }).toArray();
  await bets.deleteMany({ matchId: { $in: old.map((m) => m._id) } });
  await matches.deleteMany({ _id: { $in: old.map((m) => m._id) } });

  let seq = 0;
  async function create(team1: string, team2: string, startsAt: Date, status: MatchDoc["status"], list: [{ _id: ObjectId; email: string }, Pick, number][]) {
    const { insertedId } = await matches.insertOne({ team1, team2, startsAt, status, result: null, closedAt: null, resolvedAt: null, createdAt: new Date(startsAt.getTime() - 72 * H), createdBy: admin._id });
    for (const [i, [who, pick, euros]] of list.entries()) {
      const createdAt = new Date(Math.min(now.getTime(), startsAt.getTime()) - (list.length - i) * H);
      await bets.insertOne({
        matchId: insertedId,
        userId: who._id,
        email: who.email,
        pick,
        amountCents: euros * 100,
        order: `0000SEED${String(++seq).padStart(4, "0")}`,
        paymentStatus: "paid",
        payment: { response: "0000", authCode: "SEMILLA", at: createdAt, via: "notificacion" },
        createdAt,
        settlement: null,
      });
    }
    return insertedId;
  }

  await create("Atlético Ribera", "CD Albar", new Date(now.getTime() + 48 * H), "open", [[ana, "1", 10], [beto, "1", 30], [carla, "X", 20]]);
  await create("UD Pinares", "Real Montecillo", new Date(now.getTime() + 5 * H), "open", [[beto, "2", 15], [carla, "1", 5]]);
  // Ya empezó: apuestas cerradas solas, falta el resultado (para probar el reparto).
  await create("Deportivo Laguna", "SD Olmedo", new Date(now.getTime() - 2 * H), "open", [[ana, "1", 20], [beto, "X", 10], [carla, "1", 10]]);
  // Resuelto ayer: salió el 2.
  const done = await create("CF Vallejo", "Unión Brezal", new Date(now.getTime() - 26 * H), "open", [[ana, "2", 25], [beto, "1", 40], [carla, "2", 15]]);
  const resolvedAt = new Date(now.getTime() - 24 * H);
  await matches.updateOne({ _id: done }, { $set: { status: "resolved", result: "2", closedAt: new Date(now.getTime() - 26 * H), resolvedAt } });
  const paid = await bets.find({ matchId: done }).toArray();
  for (const p of settle(paid.map((b) => ({ id: b._id.toString(), pick: b.pick, amountCents: b.amountCents, createdAt: b.createdAt })), "2")) {
    const label = pickName("2", "CF Vallejo", "Unión Brezal");
    const reason = p.kind === "win" ? `Acertaste (${label}): tu parte del pool.` : `El resultado fue ${label}.`;
    await bets.updateOne({ _id: paid.find((b) => b._id.toString() === p.id)!._id }, { $set: { settlement: { kind: p.kind, amountCents: p.amountCents, reason, at: resolvedAt } } });
  }

  console.log(`Listo. Admin: ${adminEmail.value}. Apostadores: ana, beto y carla @el-bote.test.`);
  console.log("Partidos: dos abiertos, Deportivo Laguna – SD Olmedo esperando el resultado y CF Vallejo – Unión Brezal resuelto (ganaron Ana y Carla).");
  if (roleFor(adminEmail.value) !== "admin") console.warn(`OJO: ${adminEmail.value} no está en ADMIN_EMAILS: entrará como apostador. Añádelo en .env.local.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDb();
    process.exit(); // que no quede esperando conexiones abiertas
  });
