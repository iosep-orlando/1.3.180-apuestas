import { handle } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { voidMatch } from "@/lib/store/matches";

// Anular un partido suspendido: se devuelve lo apostado (admin).
export const POST = handle(async (_request: Request, ctx: RouteContext<"/api/matches/[id]/void">) => {
  await requireAdmin();
  const { id } = await ctx.params;
  return Response.json({ match: await voidMatch(id) });
});
