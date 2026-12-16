import { signIn } from "@/lib/server/auth";
import { asString, authErrorResponse, clientIp, readJson, withCookie } from "@/lib/server/auth-http";
import { db } from "@/lib/server/db";
import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const identity = await resolveIdentity(req);
  const body = await readJson(req);
  if (!body) return jsonWithIdentity(identity, { error: "invalid", message: "Send JSON." }, { status: 415 });
  try {
    const { cookie, merged } = await signIn(identity, { email: asString(body.email, 300), password: asString(body.password, 300), ip: clientIp(req) });
    const account = await db.user.findUnique({ where: { email: asString(body.email, 300).trim().toLowerCase() }, select: { email: true, name: true } });
    return withCookie({ ok: true, merged, account }, cookie);
  } catch (err) {
    return authErrorResponse(identity, err);
  }
}
