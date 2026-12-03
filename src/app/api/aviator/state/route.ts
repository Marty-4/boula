import { jsonError, jsonOk } from "@/lib/http";
import { getSessionUser } from "@/lib/session";
import { aviator } from "@/lib/aviator/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return jsonError("Non authentifié", 401);
  const engine = aviator();
  await engine.ready();
  return jsonOk({ state: engine.snapshot(user.id) });
}
