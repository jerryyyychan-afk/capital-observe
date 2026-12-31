import {settleDue} from "../../../lib/battleBoard";
// Like the recurring investment job, dispatch authenticates this service on the owner-private Site.
// Only public price observations can be submitted. Never return account information.
import { runtime, owner, json, input } from "../../../lib/server";
import { getChatGPTUser } from "../../chatgpt-auth";
import {
  combined,
  report,
  append,
  validClose,
  seed,
  seedHistory,
} from "../../../lib/portfolio";
import { type Quote, type Event, abroad } from "../../../shared/src/positions.ts";
export const dynamic = "force-dynamic";
async function allowed(req: Request) {
  return (
    !!runtime.OWNER_EMAIL &&
    (!(await getChatGPTUser()) || (await owner())) &&
    (!req.headers.get("origin") ||
      req.headers.get("origin") === new URL(req.url).origin)
  );
}
export async function GET(req: Request) {
  if (!(await allowed(req))) return json({ error: "forbidden" }, 403);
  const r = await runtime.DB.prepare(
    "SELECT asset,day,payload,version FROM cost_events WHERE kind='quote' ORDER BY version DESC LIMIT 100",
  ).all();
  return json({
    quotes: r.results.map((v) => ({
      version: v.version,
      ...JSON.parse(String(v.payload)),
    })),
  });
}
export async function POST(req: Request) {
  if (
    !(await allowed(req)) ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return json({ error: "forbidden" }, 403);
  try {
    const b = await input(req);
    if (
      !Array.isArray(b.quotes) ||
      b.quotes.length > 80 ||
      !/^[a-zA-Z0-9_.-]{3,80}$/.test(b.batch)
    )
      throw Error();
    const events: Event[] = b.quotes.map((q: Quote) => {
      if (
        !validClose(q.asset, q.date) ||
        (!q.closed && [0, 6].includes(new Date(q.date).getUTCDay())) ||
        !q.source.startsWith("https://")
      )
        throw Error();
      return {
        kind: "quote",
        value: {
          asset: q.asset,
          date: q.date,
          source: q.source,
          price: q.price,
          closed: q.closed === true,
          fx: abroad(q.asset) ? q.fx : undefined,
          fxDate: q.fxDate,
          usdGold: q.usdGold,
        },
      };
    });
    if (
      !(await runtime.DB.prepare(
        "SELECT version FROM cost_events WHERE kind='anchor' LIMIT 1",
      ).first())
    )
      await seed();
    if (events.length) await append(events, b.batch);
    else await seedHistory(b.batch);
    await settleDue().catch(()=>null);
    const r = await report(await combined(), true);
    return json({ ok: true, version: r.marketVersion });
  } catch {
    return json({ error: "检查市场日、收盘价、来源及校准版本" }, 422);
  }
}
