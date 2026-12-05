import { ApiError, handle, readJson } from "@/lib/api";
import { requireAdmin, requireUser } from "@/lib/auth";
import { startBet } from "@/lib/store/bets";
import { adminBets } from "@/lib/store/matches";
import { validateBet } from "@/lib/validation";

// GET: todas las apuestas del partido (admin).
export const GET = handle(async (_request: Request, ctx: RouteContext<"/api/matches/[id]/bets">) => {
  await requireAdmin();
  const { id } = await ctx.params;
  return Response.json({ bets: await adminBets(id) });
});

// POST: apostar. Devuelve el formulario firmado para ir a pagar a REDSYS.
// El importe se valida aquí y viaja firmado: el navegador no lo puede cambiar.
export const POST = handle(async (request: Request, ctx: RouteContext<"/api/matches/[id]/bets">) => {
  const caller = await requireUser();
  const { id } = await ctx.params;
  const input = validateBet(await readJson(request));
  if (!input.ok) throw new ApiError(400, input.error);
  return Response.json(await startBet(caller, id, input.value.pick, input.value.amountCents), { status: 201 });
});
