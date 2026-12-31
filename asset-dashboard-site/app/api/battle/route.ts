import { owner, json } from "../../../lib/server";
import { board } from "../../../lib/battleBoard";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  if (!(await owner())) return json({ error: "需要所有者登录" }, 403);
  try {
    return json(
      await board(new URL(req.url).searchParams.get("compact") === "1"),
    );
  } catch {
    return json({ error: "对决数据暂时无法读取" }, 503);
  }
}
