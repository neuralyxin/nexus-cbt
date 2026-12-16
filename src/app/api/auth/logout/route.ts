import { clearSessionCookie } from "@/lib/server/identity";

export const dynamic = "force-dynamic";

/** Clears this device's cookie. The next request becomes a fresh guest. Other devices stay signed in (use a password change for that). */
export async function POST(): Promise<Response> {
  return Response.json({ ok: true }, { headers: { "Set-Cookie": clearSessionCookie(), "Cache-Control": "no-store" } });
}
