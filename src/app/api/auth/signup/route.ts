import { signUp } from "@/lib/server/auth";
import { asString, authErrorResponse, readJson, withCookie } from "@/lib/server/auth-http";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const identity = await resolveIdentity(req);
  const body = await readJson(req);
  if (!body) return jsonWithIdentity(identity, { error: "invalid", message: "Send JSON." }, { status: 415 });
  try {
    const { cookie, email } = await signUp(identity, { email: asString(body.email, 300), password: asString(body.password, 300), name: asString(body.name, 100) });
    return withCookie({ ok: true, account: { email, name: asString(body.name, 100).trim() || null } }, cookie);
  } catch (err) {
    return authErrorResponse(identity, err);
  }
}
