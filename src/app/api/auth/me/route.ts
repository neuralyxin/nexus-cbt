import { jsonWithIdentity, resolveIdentity } from "@/lib/server/identity";

export const dynamic = "force-dynamic";

/** Who the app thinks this visitor is. Never includes anything secret. */
export async function GET(req: Request): Promise<Response> {
  const identity = await resolveIdentity(req);
  return jsonWithIdentity(identity, { account: identity.account });
}
