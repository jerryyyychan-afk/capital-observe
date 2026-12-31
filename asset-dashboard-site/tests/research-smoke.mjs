// Local D1 fixtures only. No hosted URL, production ledger or model invocation.
import assert from "node:assert/strict";
import { randomUUID as id } from "node:crypto";
import { holiday, closeStamp, marketDay } from "../shared/src/research.ts";
import { nextDay } from "../shared/src/battle.ts";
const host = "http://127.0.0.1:4499";
const auth = {
  "oai-authenticated-user-id": "synthetic-mcp-owner",
  "oai-authenticated-user-email": "owner@example.test",
};
async function post(path, b, headers = auth) {
  return fetch(host + path, {
    method: "POST",
    redirect: "error",
    headers: { ...headers, origin: host, "content-type": "application/json" },
    body: JSON.stringify(b),
  });
}
async function call(name, args = {}, fails = false) {
  const res = await post("/mcp", {
    jsonrpc: "2.0",
    id: id(),
    method: "tools/call",
    params: { name, arguments: args },
  });
  assert.equal(res.status, 200);
  const { result } = await res.json();
  assert.equal(
    !!result.isError,
    fails,
    name + " " + (result.isError ? result.content[0].text : ""),
  );
  return result.structuredContent;
}
const write = "write_market_research",
  read = "read_market_research",
  coverage = "get_research_coverage";
for (const name of [write, read, coverage])
  for (const h of [
    {},
    { ...auth, "oai-authenticated-user-email": "not-owner@example.test" },
  ]) {
    const r = await post(
      "/mcp",
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: {} },
      },
      h,
    );
    assert.equal(r.status, 403);
  }
const quoteSrc = "https://fixture.invalid/test";
const before = await call("read_config_execution");
const at = new Date().toISOString(),
  today = marketDay(at, false);
// The price ingestion endpoint opens at 16:00 Shanghai. Before then,
// exercise grace with the last accepted print instead of sending a rejected quote.
let day = today + "T08:00:00.000Z" > at ? nextDay(today, -1) : today;
while (holiday(day, false)) day = nextDay(day, -1);
const dates = [];
for (let d = day; dates.length < 22; d = nextDay(d, -1))
  if (!holiday(d, false)) dates.unshift(d);
const obs = (series_id, value, date = day) => ({
  series_id,
  value,
  unit: series_id === "DIVIDEND_CLOSE" ? "points" : "%",
  observed_at: closeStamp(date, false),
  // The fake issuer publishes at close, even when this suite runs later.
  published_at: closeStamp(date, false),
  collected_at: at,
  source_name: "QA",
  source_url: quoteSrc,
  status: "verified",
  ...(series_id.startsWith("DIVIDEND_") ? { basis: "000922" } : {}),
});
const rate = obs("CN10Y", 2.12),
  first = {
    batch_id: id(),
    observations: [
      rate,
      rate,
      obs("CN10Y", 2.11, dates[18]),
      { ...obs("CSI300_PE_PERCENTILE", 40), basis: "ttm", window: "10Y" },
      obs("DIVIDEND_YIELD", 4),
      ...dates.map((d, i) => obs("DIVIDEND_CLOSE", 300 + i, d)),
      { ...rate, unit: "x" },
      { ...rate, series_id: "private_note" },
      { ...rate, collected_at: "2090-12-01T00:00:00Z" },
    ],
  };
const a = await call(write, first);
assert.equal(a.failed, 3);
assert.equal(a.success, 26);
assert.equal(a.skipped, 1);
assert.equal(a.settlement, "ok");
assert.equal((await call(write, first)).replayed, true);
await call(write, { ...first, observations: [rate] }, true);
const batch = await call(read, { batch_id: first.batch_id });
assert.equal(batch.total, 26);
assert.equal(
  (await call(read, { as_of: at, batch_id: first.batch_id })).total,
  0,
);
const old = (
  await call(read, {
    series_id: "CN10Y",
    from: day,
    to: day,
    latest_only: false,
  })
).observations[0];
assert.equal(old.value, 2.12);
assert.equal(old.published_at, closeStamp(day, false));
assert.equal((await call("read_config_execution")).revision, before.revision);
const prior = await call("read_config_execution");
assert.deepEqual(before.budget, prior.budget);
const save = async (asset, date = today) => {
  const rev = (await call("read_config_execution")).revision;
  const saved = await call("create_execution_entry", {
    asset,
    date,
    amount_yuan: "100",
    side: "buy",
    execution_status: "confirmed",
    user_confirmed: true,
    idempotency_key: id(),
    expected_revision: rev,
  });
  const r = await call("read_config_execution", { entry_id: saved.entry_id });
  assert.equal(r.entries[0].id, saved.entry_id);
  return saved;
};
const historical = await save("CSI300", dates[0]);
assert(!historical.next_review);
const dividend = await save("DIVIDEND", dates[0]);
const quotes = dates.map((date, i) => ({
  asset: "CSI300",
  source: quoteSrc,
  date,
  price: 500 + i,
}));
const close = await post("/api/market-close", { batch: id(), quotes });
assert.equal(close.status, 200);
const audit = async () =>
  (await call("list_cases", { entry_id: historical.entry_id })).cases[0]
    .archive;
assert((await audit()).some((x) => x.result.h === 5));
assert(
  (
    await call("list_cases", { entry_id: dividend.entry_id })
  ).cases[0].archive.some((x) => x.result.h === 5),
);
const count = (await audit()).length;
const corrected = await post("/api/costs", {
  event: { kind: "quote", value: { ...quotes[5], price: 503 } },
  key: id(),
});
assert.equal(corrected.status, 200);
assert((await audit()).length > count);
const assets = (await call(coverage)).assets;
assert.equal(assets.length, 5);
assert(assets.find((x) => x.asset === "CSI300").ready);
assert(assets.find((x) => x.asset === "DIVIDEND").ready);
const tx = [await save("CSI300"), await save("DIVIDEND")];
const frozen = await call("get_review", { entry_id: tx[0].entry_id });
const t = await call(write, {
  batch_id: id(),
  observations: [{ ...rate, value: 2.41 }],
});
assert.equal(t.revised, 1);
const latest = await call(read, {
  series_id: "CN10Y",
  include_history: true,
  from: day,
});
assert.equal(latest.observations[0].supersedes, old.version);
assert.equal(latest.observations[0].first_ingested_at, old.ingested_at);
assert.equal(
  (await call(read, { series_id: "CN10Y", as_of: old.ingested_at }))
    .observations[0].value,
  2.12,
);
const status = await call("read_config_execution");
for (const row of tx) {
  const { entry_id, next_review: n } = row;
  assert(
    n.required &&
      n.after_readback &&
      n.action === "claim_reviews" &&
      n.entry_id === entry_id,
  );
  const { job } = await call(n.action, n.arguments);
  assert.equal(job.deadline, n.deadline);
  assert.equal(job.input.facts.cnRate.value, 2.12);
  assert.deepEqual(job.input.missing, []);
  assert.equal(job.input.researchProfile.profile_version, "test");
  const fields = Object.keys(job.input.facts);
  const args = Object.fromEntries(
    ["entry_id", "job_id", "economic_version", "digest", "lease"].map((k) => [
      k,
      job[k],
    ]),
  );
  const label = {
    rating: "insufficient_data",
    reason: "Synthetic contract check",
  };
  const result = {
    status: "scored",
    p_user_win_bp: 5010,
    fit: label,
    execution: label,
    counterpoint: "isolated fixture",
    missing: [],
    evidence: fields.slice(0, 2).map((field) => ({ field, text: "fixture" })),
  };
  const request = {
    ...args,
    result,
    model: "isolated-contract-fixture",
    reasoning: "unknown",
    idempotency_key: id(),
  };
  await call("seal_review", { ...request, lease: "invalid" }, true);
  const receipt = await call("seal_review", request);
  const check = await call("get_review", { entry_id });
  assert.equal(check.review_id, receipt.review_id);
  assert.equal(receipt.official, job.official);
  assert.equal((await call("claim_reviews", { entry_id })).job, null);
  assert.deepEqual(await call("seal_review", request), receipt);
}
assert.equal(
  frozen.versions[0].digest,
  (await call("get_review", { entry_id: tx[0].entry_id })).versions[0].digest,
);
const after = await call("read_config_execution");
assert.equal(after.revision, status.revision);
assert.deepEqual(after.budget, status.budget);
console.log(
  "PASS: private D1 research batch, time travel, revision, two direct review fixtures, independent close + costs settlement; no scheduled claim",
);
