import { activeVersionRow } from "@/lib/server/syllabus";
import { SYLLABUS, SYLLABUS_VERSION } from "@/data/syllabus";

export const dynamic = "force-dynamic";

/** The syllabus the app is currently using. The client loads this once at start and falls back to the built-in copy offline. */
export async function GET(): Promise<Response> {
  try {
    const row = await activeVersionRow();
    if (row) return Response.json({ version: row.version, chapters: row.data }, { headers: { "Cache-Control": "no-cache" } });
  } catch (err) {
    console.warn("[syllabus] serving the built-in copy:", err instanceof Error ? err.message : err);
  }
  return Response.json({ version: SYLLABUS_VERSION, chapters: SYLLABUS }, { headers: { "Cache-Control": "no-cache" } });
}
