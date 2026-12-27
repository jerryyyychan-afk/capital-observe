import { runtime, read } from "./server";
import {
  ExecutionRepository,
  type SQLDatabase,
} from "../shared/server/execution-repository";
import { localToday } from "../shared/server/execution-service";
import { projectBudget, type Cutover } from "../shared/src/budget";
import {
  position,
  validateEvent,
  instruments,
  abroad,
  type Event,
  type Anchor,
  type DayRow,
  type Instrument,
  type Adjustment,
  type CostReference,
} from "../shared/src/positions.ts";
import type { Execution } from "../shared/src/execution";
import { asOf } from "../shared/src/v2-audit";
import { actual } from "../shared/src/capitalPlan";
import {
  amount,
  automatic,
  categories,
  ordered,
  tradeDay,
} from "../shared/src/budget";
import type { State, Snapshot } from "./domain";
export const book = () =>
  new ExecutionRepository(runtime.DB as unknown as SQLDatabase);
export function config(): { cut?: Cutover; anchors?: Anchor[] } {
  const json = (runtime as { PORTFOLIO_OPENING?: string }).PORTFOLIO_OPENING;
  return json ? JSON.parse(json) : {};
}
export function attach(
  state: State,
  snap: Snapshot,
  e: Execution,
  end = localToday(),
) {
  state.budget = projectBudget(
    state,
    snap,
    end,
    e.trades,
    e.revision,
    config().cut,
  );
}
export async function combined(end?: string, ledger?: Execution) {
  const date = end ?? localToday();
  for (let i = 0; i < 3; i++) {
    const c = await read(),
      e = ledger ?? (await book().load());
    if (
      !ledger &&
      c &&
      (
        await runtime.DB.prepare(
          "SELECT revision FROM capital WHERE id=1",
        ).first<{ revision: number }>()
      )?.revision !== c.revision
    )
      continue;
    const snap = c?.state.snapshots.findLast((s) => s.date <= date);
    if (c && snap) attach(c.state, snap, e, date);
    return { c, e, date };
  }
  throw Error("数据版本变化，请刷新重试");
}
export async function append(events: Event[], key: string) {
  if (!events.length || events.length > 80)
    throw Error("每批仅支持 1 至 80 条");
  const now = new Date().toISOString();
  const statements = events.map((e) => {
    validateEvent(e, localToday());
    const { asset, date } = e.value;
    const id = key + ":" + e.kind + ":" + asset + ":" + date;
    return runtime.DB.prepare(
      "INSERT INTO cost_events(event_key,day,asset,kind,payload,recorded_at) VALUES (?,?,?,?,?,?) ON CONFLICT(event_key) DO NOTHING",
    ).bind(id, date, asset, e.kind, JSON.stringify(e.value), now);
  });
  await runtime.DB.batch(statements);
}
export async function seed() {
  const anchors = config().anchors;
  if (!anchors?.length) return;
  const state = (await read())?.state;
  if (!state) throw Error("缺少快照");
  for (const a of anchors) {
    const snap = state.snapshots.find((s) => s.date === a.date);
    if (!snap || actual(state, snap)[categories[a.asset]] !== a.valueFen)
      throw Error("快照与校准市值不符");
  }
  await append(
    anchors.map((value) => ({
      kind: "anchor",
      value,
      version: 0,
      recordedAt: "",
    })),
    "opening-v1",
  );
}
// Only import an owner-provisioned batch. No transaction IDs or values come from the HTTP caller.
export async function seedHistory(key: string) {
  const env = runtime as {
    PORTFOLIO_HISTORY?: string;
    PORTFOLIO_FX_SOURCES?: string;
  };
  if (!env.PORTFOLIO_HISTORY) return;
  const batch: {
    key: string;
    ledger: number;
    market: number;
    adjustment: Adjustment;
    transferFen: number;
    addedFen: number;
    refs: Omit<CostReference, "fxSources">[];
  } = JSON.parse(env.PORTFOLIO_HISTORY);
  if (batch.key !== key) return;
  const a = batch.adjustment;
  const prior = await runtime.DB.prepare(
    "SELECT version FROM cost_events WHERE event_key=?",
  )
    .bind(key + ":adjustment:" + a.asset + ":" + a.date)
    .first();
  if (prior) return;
  const bundle = await combined();
  const before = await report(bundle);
  const trades = ordered(bundle.e.trades, bundle.date).filter(
    (t) => t.asset === a.asset && !automatic(t),
  );
  const sell = trades.find((t) => t.id === a.sellId && t.type === "sell");
  const buy = trades.find((t) => t.id === a.buyId && t.type === "buy");
  if (
    before.ledgerRevision !== batch.ledger ||
    before.marketVersion !== batch.market ||
    !sell ||
    !buy ||
    tradeDay(sell) > tradeDay(buy) ||
    tradeDay(buy) !== a.date ||
    amount(sell) !== batch.transferFen ||
    amount(buy) !== batch.transferFen + batch.addedFen
  )
    throw Error("请先重新核对转仓及数据版本");
  const fxSources = JSON.parse(env.PORTFOLIO_FX_SOURCES ?? "{}");
  const events: Event[] = [
    { kind: "adjustment", value: a, version: 0, recordedAt: "" },
  ];
  for (const ref of batch.refs) {
    const p = before.positions.find((p) => p.asset === ref.asset);
    if (
      !p?.rows.some((r) => r.date === ref.start && r.cost != null) ||
      !p.rows.some(
        (r) => r.date === ref.date && r.status === "快照校准" && r.fx,
      )
    )
      throw Error("校准与参考区间不一致");
    events.push({
      kind: "reference",
      value: { ...ref, fxSources },
      version: 0,
      recordedAt: "",
    });
  }
  await append(events, key);
}
export async function report(
  bundle: Awaited<ReturnType<typeof combined>>,
  persist = false,
) {
  const { c, e, date } = bundle;
  if (!c) throw Error("暂无资产记录");
  const state = asOf(c.state, date);
  const [events, daily] = await runtime.DB.batch<Record<string, unknown>>([
    runtime.DB.prepare(
      "SELECT * FROM cost_events WHERE day<=? ORDER BY version",
    ).bind(date),
    runtime.DB.prepare(
      "SELECT id,payload FROM cost_daily WHERE substr(id,-10)<=? ORDER BY id",
    ).bind(date),
  ]);
  const history: Event[] = events.results.map(
    (r) =>
      ({
        kind: r.kind,
        value: JSON.parse(String(r.payload)),
        recordedAt: r.recorded_at,
        version: r.version,
      }) as Event,
  );
  const marketVersion = history.at(-1)?.version ?? 0;
  const old = new Map(
    daily.results.map((r) => [
      String(r.id),
      JSON.parse(String(r.payload)) as DayRow,
    ]),
  );
  const pending: D1PreparedStatement[] = [];
  const positions = instruments.map((asset) => {
    const cache = [...old]
      .filter(([id]) => id.startsWith(asset + ":"))
      .map(([, r]) => r);
    const pos = position(state, e.trades, history, asset, date, cache);
    return {
      ...pos,
      rows: pos.rows.map((row) => {
        const id = asset + ":" + row.date;
        if (persist && old.get(id) !== row)
          pending.push(
            runtime.DB.prepare(
              "INSERT INTO cost_daily(id,payload,ledger,market) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,ledger=excluded.ledger,market=excluded.market WHERE excluded.ledger>=ledger AND excluded.market>=market",
            ).bind(id, JSON.stringify(row), e.revision, marketVersion),
          );
        const { key, ...safe } = row;
        return safe;
      }),
    };
  });
  for (let i = 0; i < pending.length; i += 60)
    await runtime.DB.batch(pending.slice(i, i + 60));
  return {
    date,
    marketVersion,
    ledgerRevision: e.revision,
    capitalRevision: c.revision,
    positions,
    calibrations: history
      .filter((x) => x.kind !== "quote")
      .map((x) =>
        x.kind === "reference"
          ? {
              ...x,
              value: {
                asset: x.value.asset,
                date: x.value.date,
                start: x.value.start,
              },
            }
          : x,
      ),
    basis:
      "金额为分，basis 为剩余本金（元），qty 为等效份额。buyFen 不含转仓本金。美股 cost 按当日汇率，fixedChange 自首次校准比较。referencePeriod.change 为固定汇率下自区间首日收盘的变化，非全历史。scenarioOnlyFixedFxCost 仅供休市顺延或跨渠道净额试算，不能当作实际成本。基准价存在跟踪误差。已含账本，禁止重复叠加。",
  };
}
export function validClose(asset: Instrument, date: string, now = new Date()) {
  const zone = abroad(asset) ? "America/New_York" : "Asia/Shanghai";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("sv-SE", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  const today = [parts.year, parts.month, parts.day].join("-");
  return date < today || (date === today && Number(parts.hour) >= 16);
}
