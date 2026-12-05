import { handle } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getAccount } from "@/lib/store/bets";

// «Mi cuenta»: el historial y el saldo de quien pregunta, y solo los suyos.
export const GET = handle(async () => Response.json({ account: await getAccount(await requireUser()) }));
