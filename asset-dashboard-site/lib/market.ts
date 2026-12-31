import { runtime } from "./server";
import { marketObservation, validateArgs } from "../shared/server/mcp";
import {
  codes,
  series,
  instant,
  validateObservation,
  validity,
  closures,
  marketDay,
  coverage,
  benchmarkStart,
  usMarket,
  closeStamp,
  withDividends,
  type RecordValue,
  type Code,
  type Observation,
} from "../shared/src/research.ts";
import { requirements } from "../shared/src/battle.ts";
import type { Asset } from "../shared/src/execution.ts";
const db = runtime.DB;
export const now = () => new Date().toISOString();
export const local = (t: string) =>
  new Date(Date.parse(t) + 28800000).toISOString().slice(0, 10);
export const plus = (t: string, s: number) =>
  new Date(Date.parse(t) + s * 1000).toISOString();
export const digest = async (s: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
export async function scope() {
  if (!runtime.OWNER_EMAIL) throw Error("未配置所有者");
  return digest(runtime.OWNER_EMAIL.toLowerCase());
}

export async function quotes(limit: string, cutoff = limit) {
  const q = await db
    .prepare(
      "SELECT version,asset,day,recorded_at,payload FROM cost_events WHERE kind='quote' AND recorded_at<=? AND day<=? ORDER BY version",
    )
    .bind(limit, local(limit))
    .all<any>();
  const latest = new Map<string, any>();
  for (const r of q.results) {
    const key = r.asset + ":" + r.day;
    const quote = JSON.parse(r.payload);
    if (!quote.closed && closeStamp(r.day, usMarket(r.asset)) > cutoff)
      continue;
    // Only the first terminal print may arrive after the market cutoff.
    if (r.recorded_at > cutoff) {
      if (latest.has(key) || quote.closed) continue;
      delete quote.usdGold;
      delete quote.fx;
      delete quote.fxDate;
    }
    latest.set(key, {
      ...quote,
      version: r.version,
      acquired: r.recorded_at,
    });
  }
  return [...latest.values()].sort((x, y) => x.date.localeCompare(y.date));
}

const stable = (v: unknown) =>
  JSON.stringify(v, (_, o) =>
    o && typeof o === "object" && !Array.isArray(o)
      ? Object.fromEntries(
          Object.keys(o)
            .sort()
            .map((k) => [k, o[k]]),
        )
      : o,
  );
const batchKey = (s: string) => {
  if (!/^[A-Za-z0-9_.-]{1,96}$/.test(s)) throw Error("batch_id 格式错误");
  return s;
};
async function receipt(owner: string, batch: string, stamp: string) {
  const r = await db
    .prepare(
      "SELECT digest,created,receipt FROM research_batches WHERE id=? AND created<=?",
    )
    .bind(owner + ":" + batchKey(batch), stamp)
    .first<any>();
  return r
    ? { ...JSON.parse(r.receipt), digest: r.digest, ingested_at: r.created }
    : null;
}
export async function writeMarket(args: any, retry = 0): Promise<any> {
  const owner = await scope(),
    batch = batchKey(args.batch_id),
    hash = await digest(stable(args.observations));
  const existing = await receipt(owner, batch, now());
  if (existing) {
    if (existing.digest !== hash)
      throw Error("批次已存在且内容不一致，禁止覆盖");
    return { ...existing, replayed: true };
  }
  const stamp = now();
  const errors: { index: number; reason: string }[] = [],
    items: { o: Observation; hash: string; index: number }[] = [];
  const seen = new Map<string, string>();
  let skipped = 0,
    revised = 0;
  for (const [index, raw] of args.observations.entries()) {
    try {
      validateArgs(raw, marketObservation);
      const o = validateObservation(raw, stamp);
      const key = o.series_id + ":" + o.observed_at,
        d = await digest(stable(o));
      if (seen.has(key)) {
        if (seen.get(key) !== d) throw Error("同批次同一时点的观测冲突");
        skipped++;
        continue;
      }
      seen.set(key, d);
      items.push({ o, hash: d, index });
    } catch (e) {
      errors.push({
        index,
        reason: e instanceof Error ? e.message : "指标校验失败",
      });
    }
  }
  const prior = items.length
    ? await db.batch<any>(
        items.map(({ o }) =>
          db
            .prepare(
              "SELECT version,revision,digest FROM research_observations WHERE owner=? AND series=? AND observed=? ORDER BY revision DESC LIMIT 1",
            )
            .bind(owner, o.series_id, o.observed_at),
        ),
      )
    : [];
  const writes: D1PreparedStatement[] = [];
  // Compute ingestion on D1 at insertion, not from the client's collection timestamp.
  for (const [i, { o, hash: d }] of items.entries()) {
    const old = prior[i].results[0];
    if (old?.digest === d) {
      skipped++;
      continue;
    }
    if (old) revised++;
    writes.push(
      db
        .prepare(
          "INSERT INTO research_observations(owner,batch,series,observed,created,digest,supersedes,revision,payload) VALUES(?,?,?,?,(SELECT created FROM research_batches WHERE id=?),?,?,?,?)",
        )
        .bind(
          owner,
          batch,
          o.series_id,
          o.observed_at,
          owner + ":" + batch,
          d,
          old?.version ?? null,
          (old?.revision ?? 0) + 1,
          JSON.stringify(o),
        ),
    );
  }
  const result = {
    batch_id: batch,
    success: writes.length,
    skipped,
    failed: errors.length,
    revised,
    errors,
  };
  try {
    await db.batch([
      db
        .prepare(
          "INSERT INTO research_batches(id,digest,created,receipt) VALUES(?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now'),?)",
        )
        .bind(owner + ":" + batch, hash, JSON.stringify(result)),
      ...writes,
    ]);
  } catch (err) {
    if (retry < 2 && String(err).includes("UNIQUE"))
      return writeMarket(args, retry + 1);
    throw Error("研究数据未确认入库，请先按批次回读");
  }
  return { ...result, digest: hash, replayed: false };
}
async function observationsAt(
  owner: string,
  stamp: string,
  history = false,
  batch?: string,
  compact = false,
  cutoff = stamp,
): Promise<RecordValue[]> {
  // Restrict all version and latest-observation lookups to the same time
  // horizon. Late delivery needs a provable publication time or the close itself.
  const restricted = cutoff < stamp;
  const prefix = restricted
    ? `WITH eligible AS (
    SELECT * FROM research_observations WHERE owner=? AND created<=? AND observed<=?
    AND (created<=? OR (revision=1 AND
      (json_extract(payload,'$.published_at')<=? OR
       (series='DIVIDEND_CLOSE' AND observed=? AND json_extract(payload,'$.published_at') IS NULL))))
  ) `
    : "";
  const sql =
    "SELECT o.*, (SELECT n.created FROM research_observations n WHERE n.owner=o.owner AND n.series=o.series AND n.observed=o.observed AND n.revision=o.revision+1 AND n.created<=?) superseded, (SELECT first.created FROM research_observations first WHERE first.owner=o.owner AND first.series=o.series AND first.observed=o.observed AND first.revision=1) first_time FROM research_observations o WHERE o.owner=? AND o.created<=?" +
    (batch ? " AND o.batch=?" : "") +
    (history || batch
      ? ""
      : " AND NOT EXISTS (SELECT 1 FROM research_observations n WHERE n.owner=o.owner AND n.series=o.series AND n.observed=o.observed AND n.revision>o.revision AND n.created<=?)") +
    (compact
      ? " AND (o.series='DIVIDEND_CLOSE' OR o.observed=(SELECT MAX(p.observed) FROM research_observations p WHERE p.owner=o.owner AND p.series=o.series AND p.created<=?))"
      : "") +
    " ORDER BY o.observed DESC,o.version DESC";
  const r = await db
    .prepare(
      restricted
        ? prefix + sql.replaceAll("research_observations", "eligible")
        : sql,
    )
    .bind(
      ...(restricted ? [owner, stamp, cutoff, cutoff, cutoff, cutoff] : []),
      stamp,
      owner,
      stamp,
      ...(batch ? [batch] : history ? [] : [stamp]),
      ...(compact ? [stamp] : []),
    )
    .all<any>();
  return r.results.map((x) => ({
    ...JSON.parse(x.payload),
    version: x.version,
    superseded_at: x.superseded,
    revision: x.revision,
    batch_id: x.batch,
    supersedes: x.supersedes,
    ingested_at: x.created,
    available_at: x.created,
    first_ingested_at: x.first_time,
    digest: x.digest,
  }));
}
export async function marketSnapshot(stamp: string, cutoff = stamp) {
  const [base, data] = await Promise.all([
    quotes(stamp, cutoff),
    observationsAt(await scope(), stamp, false, undefined, true, cutoff),
  ]);
  return { prices: withDividends(base, data), data };
}
export async function reviewSource(
  stamp: string,
  market?: Awaited<ReturnType<typeof marketSnapshot>>,
) {
  const live = market ?? (await marketSnapshot(stamp));
  // At a Shanghai same-day confirmation only domestic assets can already
  // have closed. US instruments use the trade date in New York.
  const { marketCutoff } = benchmarkStart("CSI300", local(stamp), stamp);
  const cn =
    marketCutoff < stamp ? await marketSnapshot(stamp, marketCutoff) : live;
  return (asset: Asset) => {
    const { prices, data } = usMarket(asset) ? live : cn;
    return coverage(asset, prices, data, stamp);
  };
}
export async function readMarket(name: string, args: any) {
  const stamp = args.as_of ? instant(args.as_of) : now();
  if (stamp > now()) throw Error("截止时间不能晚于当前时间");
  if (args.from && args.to && args.from > args.to)
    throw Error("起止日期顺序错误");
  if (name === "get_research_coverage") {
    const evidence = await reviewSource(stamp);
    return {
      as_of: stamp,
      assets: (Object.keys(requirements) as Asset[])
        .filter((a) => !args.asset || args.asset === a)
        .map((a) => {
          const { facts, ...report } = evidence(a);
          return report;
        }),
      catalog: codes
        .filter((k) => !args.asset || series[k].assets.includes(args.asset))
        .map((k) => ({ series_id: k, ...series[k] })),
    };
  }
  const owner = await scope(),
    batch = args.batch_id == null ? undefined : batchKey(args.batch_id);
  const [rows, prices] = await Promise.all([
    observationsAt(owner, stamp, args.include_history, batch),
    quotes(stamp),
  ]);
  const cal = closures(prices),
    latest = args.latest_only ?? (!args.include_history && !batch);
  const ids = new Set<Code>();
  const results = [];
  for (const r of rows) {
    const code = r.series_id,
      s = series[code],
      day = marketDay(r.observed_at, s.market === "US");
    if (
      (args.series_id && code !== args.series_id) ||
      (args.asset && !s.assets.includes(args.asset)) ||
      (args.from && day < args.from) ||
      (args.to && day > args.to)
    )
      continue;
    const state = validity(r, stamp, cal);
    if (r.superseded_at) state.valid = false;
    if (latest && (ids.has(code) || !state.valid)) continue;
    ids.add(code);
    results.push({ ...r, ...state });
  }
  const start = args.offset ?? 0;
  return {
    as_of: stamp,
    total: results.length,
    receipt: batch ? await receipt(owner, batch, stamp) : undefined,
    observations: results.slice(start, start + (args.limit ?? 50)),
  };
}
