import { changePassword } from "@/lib/server/auth";
import { asString, authErrorResponse, readJson, withCookie } from "@/lib/server/auth-http";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";

export const dynamic = "force-dynamic";

/** Changes the password and signs out every OTHER device by bumping the session version. */
export async function POST(req: Request): Promise<Response> {
  const identity = await resolveIdentity(req);
  const body = await readJson(req);
  if (!body) return jsonWithIdentity(identity, { error: "invalid", message: "Send JSON." }, { status: 415 });
  try {
    const { cookie } = await changePassword(identity, { current: asString(body.current, 300), next: asString(body.next, 300) });
    return withCookie({ ok: true }, cookie);
  } catch (err) {
    return authErrorResponse(identity, err);
  }
}
