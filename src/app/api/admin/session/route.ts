import { adminEnabled, isAdmin } from "@/lib/server/admin";

export const dynamic = "force-dynamic";

/** Lets the panel decide between "disabled", "log in" and "show the tools" without leaking anything else. */
export async function GET(req: Request): Promise<Response> {
  return Response.json({ enabled: adminEnabled(), admin: isAdmin(req) }, { headers: { "Cache-Control": "no-store" } });
}
