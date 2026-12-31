import {
  claim,
  seal,
  profile,
  records,
  scope,
  digest,
  settings,
  local,
  now,
  plus,
} from "./battle";
import {
  marketSnapshot,
  reviewSource,
  readMarket,
  writeMarket,
} from "./market";
import { holiday, benchmark } from "../shared/src/research.ts";
import { combined } from "./portfolio";
import { runtime } from "./server";
import { settingsAt } from "./domain";
import { ordered, automatic, tradeDay, amount } from "../shared/src/budget";
import { symbols, type Adjustment } from "../shared/src/positions.ts";
import type { Asset, Trade } from "../shared/src/execution";
import {
  eligible,
  requirements,
  rules,
  periods,
  settle,
  natural,
  nextDay,
  phases,
  seasonAt,
  seasonStats,
  matches,
  verdict,
  isOfficialRule,
  benchmarkValue,
  type Tape,
  type Duel,
  type Board,
} from "../shared/src/battle.ts";
const db = runtime.DB;
const assets = Object.keys(requirements) as Asset[];
async function build(detail: boolean, save = false): Promise<Board> {
  const stamp = now(),
    today = local(stamp),
    owner = await scope();
  const season = seasonAt(stamp);
  const [{ c, e }, events, { prices, data }, links] = await Promise.all([
    combined(today),
    records(),
    marketSnapshot(stamp),
    db
      .prepare(
        "SELECT payload FROM cost_events WHERE kind='adjustment' AND day<=? ORDER BY version",
      )
      .bind(today)
      .all<{ payload: string }>(),
  ]);
  const tape: Tape = {};
  for (const q of prices) {
    const a = q.asset;
    if (a !== "DIVIDEND" && !Object.hasOwn(symbols, a)) continue;
    (tape[a] ??= new Map()).set(q.date, {
      date: q.date,
      price: q.price,
      source: q.source,
      version: q.version,
      fx: q.fx,
      fxDate: q.fxDate,
      closed: q.closed,
      series: (a === "DIVIDEND" ? benchmark : symbols[a]) + " · 价格",
    });
  }
  // Dividend has no separate close-feed task. Never skip an unconfirmed missing quote.
  if (tape.DIVIDEND) {
    const first = tape.DIVIDEND.keys().next().value;
    for (let d = first; d && d <= today; d = nextDay(d)) {
      if (
        !tape.DIVIDEND.has(d) &&
        (holiday(d, false) || tape.CSI300?.get(d)?.closed)
      )
        tape.DIVIDEND.set(d, {
          date: d,
          closed: true,
          version: 0,
          source: "CN",
        });
    }
  }
  const dated = (t: Trade) => {
    let d = t.priceDate ?? tradeDay(t);
    if (!t.priceDate)
      while (
        d < today &&
        (tape[t.asset]?.get(d)?.closed ||
          [0, 6].includes(new Date(d).getUTCDay()))
      )
        d = nextDay(d);
    return d;
  };
  const rows = ordered(e.trades, today),
    trades = rows.filter((t) => eligible(t)),
    pairs = new Map<string, Trade>();
  const adjustments = new Map<string, Adjustment>();
  for (const l of links.results) {
    const x = JSON.parse(l.payload);
    adjustments.set(x.sellId, x);
  }
  for (const a of adjustments.values()) {
    const s = trades.find(
        (x) => x.id === a.sellId && x.type === "sell" && x.asset === a.asset,
      ),
      b = trades.find(
        (x) => x.id === a.buyId && x.type === "buy" && x.asset === a.asset,
      );
    if (
      s &&
      b &&
      !pairs.has(b.id) &&
      tradeDay(b) >= tradeDay(s) &&
      amount(b) >= amount(s)
    ) {
      pairs.set(b.id, s);
      pairs.set(s.id, b);
    }
  }
  const cases: Duel[] = [],
    updates: D1PreparedStatement[] = [];
  const previous =
    detail || save
      ? (
          await db
            .prepare(
              "SELECT id,case_id,created,payload FROM battle_results WHERE substr(case_id,1,65)=? ORDER BY created DESC",
            )
            .bind(owner + ":")
            .all<any>()
        ).results
      : [];
  const seen = new Set(previous.map((r) => r.id));
  for (const t of trades) {
    const history = events.filter((x) => x.entry === t.id),
      ev = history[0],
      input = ev?.input,
      original = input?.reuse ? history.find((x) => x.id === input.reuse) : ev;
    const review = original?.review?.result;
    const mate = pairs.get(t.id),
      sell = t.type === "sell",
      rawFen = amount(t),
      fen = rawFen - (mate ? Math.min(rawFen, amount(mate)) : 0);
    const recorded = tradeDay(t);
    const kind = mate ? "transfer" : (ev?.kind ?? "replay");
    const research = kind === "research" || kind === "official";
    const official =
      kind === "official" &&
      isOfficialRule(input?.rules) &&
      original?.review?.official === true &&
      original.review.rule === input.rules &&
      original.sealed <= original.deadline &&
      original.review.digest === original.digest &&
      input.season === Number(recorded.slice(0, 4));
    let day =
      kind === "official" && input?.benchmarkDay
        ? input.benchmarkDay
        : dated(t);
    if (kind === "official" && !t.priceDate)
      while (
        tape[t.asset]?.get(day)?.closed ||
        holiday(day, t.asset === "SP500" || t.asset === "NASDAQ100")
      )
        day = nextDay(day);
    const rate =
      input && "rate" in input
        ? input.rate
        : c
          ? (settingsAt(c.state, recorded)?.returns.bank ?? null)
          : null;
    const price = tape[t.asset]?.get(day);
    const priced = !!benchmarkValue(t.asset, price);
    const origin = original?.input;
    const status = mate
      ? sell
        ? "渠道迁移"
        : "转入 · 仅净增回放"
      : kind === "paused"
        ? "评审已暂停"
        : !research
          ? "历史回放"
          : review
            ? original.review.late
              ? "迟到点评"
              : origin?.stale?.length && kind === "official"
                ? "研究资料过期 · 未计分"
                : review.status === "insufficient_data"
                  ? "资料不足"
                  : official && !priced
                    ? "已封存 · 等待起价"
                    : "已封存"
            : stamp >= plus(input.first, 86400)
              ? "超时 · 未计分"
              : stamp > ev.deadline
                ? "已过 15 分钟 · 未计分"
                : settings.BATTLE_REVIEW === "off"
                  ? "评审已暂停"
                  : ev.error
                    ? "等待重试"
                    : ev.until > stamp
                      ? "评估中"
                      : "等待评估";
    const row: Duel = {
      id: t.id,
      created: ev?.created ?? t.createdAt,
      recorded,
      day,
      official,
      season: Number(recorded.slice(0, 4)),
      rule: input?.rules ?? rules,
      deadline: ev?.deadline,
      excludedReason: official
        ? undefined
        : mate
          ? "迁移本金及事后识别的净额仅回放"
          : kind === "replay"
            ? "历史或补录，仅回放"
            : kind === "research"
              ? "研究点评，不计分"
              : (original?.review?.reason ?? status),
      asset: t.asset,
      rate,
      side: sell ? "sell" : "buy",
      fen,
      rawFen,
      kind,
      status,
      estimated: origin?.pricing_basis
        ? !["actual_price_date", "product_rule"].includes(origin.pricing_basis)
        : !t.priceDate,
      ...(kind === "official"
        ? {
            timing: origin.timing,
            pricing_basis:
              day !== origin.benchmarkDay
                ? "holiday_adjusted"
                : origin.pricing_basis,
            pricing_status: priced ? "priced" : "waiting",
            benchmark_price: priced ? price : undefined,
            reference_date: origin.reference_date,
            market_cutoff: origin.marketCutoff,
            snapshot_frozen_at: origin.snapshot_frozen_at,
            recorded_at: origin.recorded_at ?? origin.first,
            grace_fields: origin.grace_fields,
          }
        : {}),
      review_status: original?.status,
      version: ev?.rev,
      bp: research ? (review?.p_user_win_bp ?? null) : null,
      reviewId: original?.review_id,
      sealed: original?.sealed,
      reused: input?.reuse ? original?.input.fen : undefined,
      reason: research
        ? (review?.evidence?.[0]?.text ??
          review?.fit?.reason ??
          ev.error ??
          (kind === "official" ? status : "仅研究，不计分"))
        : mate
          ? "关联转仓，迁移本金只计一次"
          : "仅比较两条客观路径",
      results: [],
    };
    if (mate) {
      const from = sell ? day : dated(mate),
        to = sell ? dated(mate) : day,
        days = natural(from, to);
      const p = tape[t.asset]?.get(from),
        q = tape[t.asset]?.get(to);
      const price = (v: typeof p) =>
        v?.price &&
        (t.asset === "SP500" || t.asset === "NASDAQ100"
          ? v.fx && v.price * v.fx
          : v.price);
      row.transfer = {
        other: mate.id,
        fen: rawFen - fen,
        days,
        d:
          sell && days >= 0 && rate != null && price(p) && price(q)
            ? Math.pow(1 + rate, days / 365) - price(q)! / price(p)!
            : undefined,
      };
    }
    if (fen && (detail || official))
      row.results = periods.map((h) => settle(tape, row, h, today));
    row.settlement_status = !official
      ? "excluded"
      : !priced
        ? "waiting_price"
        : row.results.some((r) => r.h === 60 && r.d != null)
          ? "settled"
          : "pending";
    const id = owner + ":" + row.id;
    if (detail) {
      row.history = history;
      row.archive = previous
        .filter((r) => r.case_id === id)
        .map((r) => ({ created: r.created, ...JSON.parse(r.payload) }));
    }
    cases.push(row);
  }
  const indexed = new Map(cases.map((x) => [x.id, x]));
  for (const g of matches(cases)) {
    for (const id of g.members) {
      const x = indexed.get(id)!;
      x.group = g.members;
      x.scoreBp = g.bp;
      if (g.main?.d != null) x.verdict = verdict(g.main.d, g.bp);
    }
  }
  if (save)
    for (const row of cases) {
      const { day, fen, rate } = row;
      const id = owner + ":" + row.id;
      for (const result of row.results) {
        if (result.d == null) continue;
        const payload = JSON.stringify({
          result,
          fen,
          rate,
          side: row.side,
          asset: row.asset,
          day,
          other: row.transfer?.other,
          rev: row.version,
          rule: row.rule,
          ...(isOfficialRule(row.rule)
            ? {
                season: row.season,
                official: row.official,
                reviewId: row.reviewId,
                group: row.group,
                scoreBp: row.scoreBp,
                verdict: result.h === 60 ? row.verdict : undefined,
              }
            : {}),
        });
        const key = await digest(id + ":" + payload);
        if (!seen.has(key))
          updates.push(
            db
              .prepare(
                "INSERT OR IGNORE INTO battle_results(id,case_id,horizon,created,payload) VALUES(?,?,?,?,?)",
              )
              .bind(key, id, result.h, stamp, payload),
          );
      }
    }
  for (let i = 0; i < updates.length; i += 40)
    await db.batch(updates.slice(i, i + 40));
  const grouped = new Map<string, string[]>();
  for (const x of cases.filter((x) => x.kind === "research")) {
    const k = [x.day, x.asset, x.side, x.rate].join("/");
    x.group = grouped.get(k) ?? [];
    x.group.push(x.id);
    grouped.set(k, x.group);
  }
  const evidence = detail ? await reviewSource(stamp, { prices, data }) : null;
  const coverage = evidence
    ? assets.map((asset) => {
        const { facts, ...view } = evidence(asset);
        return view;
      })
    : [];
  const check = await db
    .prepare(
      "SELECT max(created) stamp FROM battle_audit WHERE job=? AND reason='检查完成'",
    )
    .bind(owner)
    .first<string>("stamp");
  return {
    cases: cases.reverse(),
    today,
    ...season,
    asOf: stamp,
    profile: detail ? await profile() : undefined,
    paused: settings.BATTLE_REVIEW === "off",
    settlementPaused: settings.BATTLE_SETTLE === "off",
    auto: rows.filter(automatic).length,
    excluded: e.trades.length - rows.filter(automatic).length - trades.length,
    latest: events
      .map((e) => e.sealed)
      .filter(Boolean)
      .sort()
      .at(-1),
    coverage,
    check: check ?? undefined,
    failed: cases.filter((x) => x.status === "等待重试").length,
    phases: detail
      ? phases(
          cases.filter((x) => x.fen > 0),
          tape,
        )
      : [],
    summary: seasonStats(
      cases.filter((x) => x.season === season.year),
      stamp,
    ),
  };
}
export const board = (compact = false) => build(!compact);
export async function settleDue() {
  if (settings.BATTLE_SETTLE === "off") return "paused";
  await build(true, true);
  const id = await scope();
  await db
    .prepare(
      "INSERT INTO battle_audit VALUES(?,?,?,'检查完成') ON CONFLICT(id) DO UPDATE SET created=excluded.created",
    )
    .bind(id, id, now())
    .run();
  return "ok";
}
export async function battleCall(name: string, args: any): Promise<unknown> {
  if (name === "write_market_research") {
    const saved = await writeMarket(args);
    return {
      ...saved,
      settlement: saved.success
        ? await settleDue().catch(() => "pending")
        : "unchanged",
    };
  }
  if (name === "get_research_coverage" || name === "read_market_research")
    return readMarket(name, args);
  if (name === "claim_reviews") {
    const settlement = args.entry_id
      ? undefined
      : await settleDue().catch(() => "pending");
    return {
      ...(await claim(args.entry_id ? "chat" : "schedule", args.entry_id)),
      settlement,
    };
  }
  if (name === "seal_review")
    return seal(
      String(args.lease).startsWith("schedule_") ? "schedule" : "chat",
      args,
    );
  if (name === "get_review") {
    if (!args.entry_id) throw Error("需要 entry_id");
    const versions = await records(args.entry_id);
    const current = versions[0];
    const match =
      current?.kind === "official"
        ? (await board(true)).cases.find((x) => x.id === args.entry_id)
        : undefined;
    const original = current?.input.reuse
      ? versions.find((v) => v.id === current.input.reuse)
      : current;
    return {
      entry_id: args.entry_id,
      review_id: original?.review_id ?? null,
      sealed_at: original?.sealed ?? null,
      rule: current?.input.rules,
      official: match?.official ?? false,
      excludedReason: match?.excludedReason,
      review_status: original?.status,
      pricing_status: match?.pricing_status,
      settlement_status: match?.settlement_status,
      benchmark_day: match?.day,
      pricing_basis: match?.pricing_basis,
      benchmark_price: match?.benchmark_price,
      timing: match?.timing,
      market_cutoff: match?.market_cutoff,
      reference_date: match?.reference_date,
      recorded_at: match?.recorded_at,
      snapshot_frozen_at: match?.snapshot_frozen_at,
      review_deadline: match?.deadline,
      grace_fields: match?.grace_fields,
      verdict: match?.verdict,
      season: current?.input.season,
      status: original?.status ?? "missing",
      error: original?.error ?? null,
      until: original?.until ?? null,
      lease: null,
      versions,
    };
  }
  const b = await board(name === "list_review_summaries");
  const rows = b.cases.filter(
    (x) =>
      (!args.rule || args.rule === x.rule) &&
      (!args.asset || args.asset === x.asset) &&
      (!args.year || Number(x.recorded.slice(0, 4)) === args.year) &&
      (!args.timing || args.timing === x.timing) &&
      (!args.status ||
        args.status === x.status ||
        (args.status === "已封存" && x.status.startsWith("已封存"))) &&
      (!args.entry_id || x.id === args.entry_id) &&
      (!args.ids || args.ids.includes(x.id)) &&
      (!args.from || x.recorded >= args.from) &&
      (!args.to || x.recorded <= args.to),
  );
  const start = args.offset ?? 0;
  const meta = {
    rule: b.rule,
    official: b.official,
    total: rows.length,
    today: b.today,
  };
  if (name === "get_battle_summary") {
    const year = args.year ?? b.year;
    const sample = rows.filter((x) => x.season === year);
    return {
      ...meta,
      year,
      rule: args.rule ?? (year < 2027 ? rules : b.rule),
      official:
        args.rule !== rules && year >= 2027 && b.official && year <= b.year,
      summary: seasonStats(sample, b.asOf),
      waiting_for_price: sample.filter(
        (x) => x.official && x.pricing_status === "waiting",
      ).length,
      officialEntries: sample.filter((x) => x.official).length,
      researchSealed: rows.filter((x) => x.kind === "research" && x.sealed)
        .length,
      research: rows.filter((x) => x.kind === "research").length,
      sealed: rows.filter((x) => x.sealed).length,
      coverage: b.coverage,
      lastCheck: b.check,
      latest: b.latest,
      paused: b.paused,
      settlementPaused: b.settlementPaused,
    };
  }
  return { ...meta, cases: rows.slice(start, start + (args.limit ?? 20)) };
}
