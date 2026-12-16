import { z } from "zod";
import { adminEnabled, loginAllowed, noteLogin, sessionCookie, tokenMatches } from "@/lib/server/admin";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  if (!adminEnabled()) return Response.json({ error: "admin_disabled" }, { status: 404 });
  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0]?.trim() ?? "local";
  if (!(await loginAllowed(ip))) return Response.json({ error: "too_many_attempts" }, { status: 429 });
  const body = z.object({ token: z.string().min(1).max(200) }).safeParse(await req.json().catch(() => null));
  const ok = body.success && tokenMatches(body.data.token);
  await noteLogin(ip, ok);
  if (!ok) return Response.json({ error: "invalid" }, { status: 401 });
  return Response.json({ ok: true }, { headers: { "Set-Cookie": sessionCookie(), "Cache-Control": "no-store" } });
}
