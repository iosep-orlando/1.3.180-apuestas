import { ApiError, handle, readJson } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { resolveMatch } from "@/lib/store/matches";
import { validateResult } from "@/lib/validation";

// Declarar el resultado (1, X o 2): dispara el reparto del pool (admin).
export const POST = handle(async (request: Request, ctx: RouteContext<"/api/matches/[id]/resolve">) => {
  await requireAdmin();
  const { id } = await ctx.params;
  const result = validateResult(await readJson(request));
  if (!result.ok) throw new ApiError(400, result.error);
  return Response.json({ match: await resolveMatch(id, result.value) });
});
