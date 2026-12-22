import { owner, json } from "../../../lib/server";
import { quote } from "../../../shared/server/steam";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  if (!(await owner())) return json({ error: "需要所有者登录" }, 403);
  return json(await quote(new URL(request.url).searchParams.get("appId")));
}
