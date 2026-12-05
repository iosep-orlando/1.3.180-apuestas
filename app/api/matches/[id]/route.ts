import { handle } from "@/lib/api";
import { getMatch } from "@/lib/store/matches";

// El partido, con el pool y las cuotas en vivo (público).
export const GET = handle(async (_request: Request, ctx: RouteContext<"/api/matches/[id]">) => {
  const { id } = await ctx.params;
  return Response.json({ match: await getMatch(id) });
});
