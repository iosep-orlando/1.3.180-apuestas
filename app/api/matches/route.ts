import { ApiError, handle, readJson } from "@/lib/api";
import { requireAdmin } from "@/lib/auth";
import { createMatch, listAdmin, listPublic } from "@/lib/store/matches";
import { validateMatch } from "@/lib/validation";

// GET: público (los abiertos y los últimos resultados); el admin recibe
// todos con ?todos=1. POST: crear un partido (admin).
export const GET = handle(async (request: Request) => {
  if (new URL(request.url).searchParams.get("todos") === "1") {
    await requireAdmin();
    return Response.json({ matches: await listAdmin() });
  }
  return Response.json(await listPublic());
});

export const POST = handle(async (request: Request) => {
  const caller = await requireAdmin();
  const input = validateMatch(await readJson(request), new Date());
  if (!input.ok) throw new ApiError(400, input.error);
  return Response.json({ match: await createMatch(caller, input.value) }, { status: 201 });
});
