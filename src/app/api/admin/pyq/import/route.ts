import { z } from "zod";
import { ensureAdminUser, requireAdmin } from "@/lib/server/admin";
import { importRows, normaliseRow } from "@/lib/server/pyq";
import { ensureSyllabus } from "@/lib/server/syllabus";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const Body = z.object({ rows: z.array(z.record(z.string(), z.unknown())).min(1).max(200), dryRun: z.boolean().default(true), translate: z.boolean().default(false), explain: z.boolean().default(false) });
/** Rows that call a model are slower, so each request handles few; the panel sends the rest in further requests. */
const MAX_WITH_AI = 8;

export async function POST(req: Request): Promise<Response> {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "invalid", message: "Send { rows: [...] } with 1-200 rows." }, { status: 400 });
  const { rows, dryRun, translate, explain } = body.data;
  await ensureSyllabus();

  if (dryRun) {
    const results = rows.map((r, index) => {
      const { value, errors, warnings, label } = normaliseRow(r);
      return { index, ok: value !== null, errors, warnings, label };
    });
    return Response.json({ dryRun: true, results });
  }
  if ((translate || explain) && rows.length > MAX_WITH_AI) return Response.json({ error: "too_many", message: `With AI help, import at most ${MAX_WITH_AI} rows per request.` }, { status: 413 });
  const results = await importRows(rows, { translate, explain }, await ensureAdminUser());
  return Response.json({ dryRun: false, results });
}
