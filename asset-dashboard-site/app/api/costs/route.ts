import {settleDue} from "../../../lib/battleBoard";
import { owner, input, json, sameOrigin } from "../../../lib/server";
import { combined, report, append, validClose } from "../../../lib/portfolio";
import {
  categories,
  amount,
  booked,
  tradeDay,
} from "../../../shared/src/budget";
import { actual } from "../../../shared/src/capitalPlan";
export const dynamic = "force-dynamic";
export async function GET() {
  if (!(await owner())) return json({ error: "需要所有者登录" }, 403);
  try {
    return json(await report(await combined()));
  } catch {
    return json({ error: "成本暂时无法读取" }, 503);
  }
}
export async function POST(req: Request) {
  if (!(await owner()) || !sameOrigin(req))
    return json({ error: "需要所有者同源操作" }, 403);
  try {
    const { event, key } = await input(req);
    if (!["anchor", "adjustment", "quote"].includes(event.kind)) throw Error("不支持的校准类型");
    if (!/^[a-f0-9-]{36}$/.test(key)) throw Error("请求标识无效");
    const b = await combined(),
      q = event.value;
    if (!validClose(q.asset, q.priceDate ?? q.date))
      throw Error("市场尚未收盘");
    if (event.kind === "adjustment") {
      const sell = b.e.trades.find(
        (t) =>
          t.id === q.sellId &&
          t.asset === q.asset &&
          booked(t) &&
          t.type === "sell",
      );
      if (!sell) throw Error("卖出无效");
      const buy = b.e.trades.find(
        (t) =>
          t.id === q.buyId &&
          t.asset === q.asset &&
          booked(t) &&
          t.type === "buy" &&
          !t.planId,
      );
      if (
        q.buyId &&
        (!buy || tradeDay(buy) < tradeDay(sell) || amount(buy) < amount(sell))
      )
        throw Error("请选择同标的、足额且不早于赎回的买入");
      q.date = tradeDay(buy ?? sell);
    }
    if (event.kind === "anchor") {
      const snap = b.c?.state.snapshots.find((s) => s.date === q.date);
      if (!snap || !b.c) throw Error("请选用已有快照日期");
      q.valueFen = actual(b.c.state, snap)[
        categories[q.asset as keyof typeof categories]
      ];
    }
    await append([event], key);
    await settleDue().catch(()=>null);
    return json(await report(b, true));
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "校准失败" }, 400);
  }
}
