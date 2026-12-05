import { handle } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { closeMatch } from "@/lib/store/matches";

// Cerrar las apuestas antes de la hora (admin).
export const POST = handle(async (_request: Request, ctx: RouteContext<"/api/matches/[id]/close">) => {
  await requireAdmin();
  const { id } = await ctx.params;
  return Response.json({ match: await closeMatch(id) });
});
