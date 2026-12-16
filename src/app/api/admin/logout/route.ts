import { clearCookie } from "@/lib/server/admin";

export async function POST(): Promise<Response> {
  return Response.json({ ok: true }, { headers: { "Set-Cookie": clearCookie() } });
}
