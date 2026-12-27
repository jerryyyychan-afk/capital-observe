// Read-only projections. Reuse the same snapshot, plan and scenario functions as the UI.
import {
  allocation,
  attribution,
  policyAt,
  settingsAt,
  total,
  type State,
  type Snapshot,
} from './domain.ts';
import { balances, segments, indexes, historyRange } from './wealth.ts';
import {
  live,
  actual,
  catalog,
  target,
  scaled,
  distribution,
  milestone,
  trend,
  fireScenario,
  projectSteps,
  ledger,
  contribution,
  whole,
  type Version,
  type Step,
} from './capitalPlan.ts';
import { defaultAverage, purchasingPower } from './shelfModel.ts';
import type { Trade } from './execution.ts';

const ratio = (n: number | undefined, goal: number | null) =>
  n == null || !goal ? null : n / goal;

function versionInfo(v: Version) {
  return {
    id: v.id,
    stageId: v.blueprintId,
    number: v.number,
    name: v.name,
    effectiveDate: v.date,
    goalFen: v.goal,
    previousId: v.previous,
    changeReason: v.reason,
  };
}
function progress(s: State, v: Version, snap?: Snapshot, prior?: Snapshot) {
  const now = actual(s, snap),
    before = actual(s, prior);
  function row(id: string) {
    const goal = target(v, id),
      n = now[id],
      prev = before[id];
    return {
      id,
      actualFen: n ?? null,
      targetFen: goal,
      gapFen: n == null || goal == null ? null : goal - n,
      completion: ratio(n, goal),
      changePercentagePoints: n == null || prev == null || !goal ? null : (100 * (n - prev)) / goal,
    };
  }
  const items = [...v.items, ...catalog(s).filter((i) => !v.items.some((j) => j.id === i.id))];
  return {
    ...versionInfo(v),
    bufferFen: v.buffer,
    snapshotDate: snap?.date ?? null,
    previousSnapshotDate: prior?.date ?? null,
    total: row('total'),
    broad: row('broad'),
    milestoneFen: now.total == null ? null : milestone(now.total, v.goal),
    scenarios: v.annual.map((annualNetIncreaseFen, i) => ({
      case: ['low', 'base', 'high'][i],
      annualNetIncreaseFen,
      months:
        now.total == null
          ? null
          : now.total >= v.goal
            ? 0
            : annualNetIncreaseFen > 0
              ? ((v.goal - now.total) * 12) / annualNetIncreaseFen
              : null,
    })),
    groups: segments.map((g) => ({
      ...row(g),
      share: v.shares[g] / whole,
      distributionFen: distribution(v, g),
    })),
    items: items.map((i) => ({
      ...row(i.id),
      name: i.name,
      group: i.group,
      mode: i.mode,
      targetShare: i.mode === 'ratio' ? i.value! / whole : null,
      rangeFen: i.mode === 'range' ? [scaled(v.goal, i.value!), scaled(v.goal, i.upper!)] : null,
    })),
  };
}
export function budgetComparison(s: State, snap: Snapshot, v = live(s)) {
  const held = allocation(s, snap),
    planned = allocation(s, snap, true),
    p = policyAt(s, held.asOf);
  return {
    snapshotDate: snap.date,
    policy: p,
    asOf: held.asOf,
    ledgerRevision: held.ledgerRevision,
    pendingFen: held.pendingFen,
    conflicts: held.conflicts,
    cashFractionFen: Math.round(total(snap) * p.cash),
    cashCeilingFen: p.cap,
    cashTargetFen: held.targets.CASH,
    reservedFen: held.reserved,
    budgetValid: !planned.invalid,
    versionId: v?.id ?? null,
    blueprintName: v?.name ?? null,
    goalFen: v?.goal ?? null,
    totalCompletion: ratio(total(snap), v?.goal ?? null),
    groups: segments.map((g) => ({
      id: g,
      heldFen: held.sums[g],
      budgetFen: planned.invalid ? null : planned.sums[g],
      share: ratio(held.sums[g], total(snap)),
      deviationFen: held.sums[g] - held.targets[g],
      actualGapFen: held.targets[g] - held.sums[g],
      plannedGapFen: held.targets[g] - planned.sums[g],
      currentTargetFen: held.targets[g],
      longTermTargetFen: v ? target(v, g) : null,
      longTermCompletion: ratio(held.sums[g], v ? target(v, g) : null),
    })),
    basis:
      '当前现金目标取比例金额和上限的较小值，剩余分配沿用 allocation。蓝图按远期总目标独立分配，未套用当前上限。规划从来源扣除剩余预留及快照后已使用预算，各转入一次。预留无效时预算留空，规划缺口按实持回退。',
  };
}
export function planTrends(s: State, v = live(s)) {
  if (!v) return null;
  const series = (past: boolean) =>
    trend(s, v, past).map(({ version, ...values }) => ({
      ...values,
      versionId: version?.id ?? null,
    }));
  return {
    unit: 'percent',
    rebaseVersionId: v.id,
    rebased: series(false),
    asPublished: series(true),
  };
}
export function fireComparison(s: State, snap: Snapshot, v = live(s)) {
  const now = fireScenario(s, snap),
    cfg = settingsAt(s, snap.date);
  const fixed = cfg?.salary != null && cfg.housing != null ? cfg.salary + cfg.housing : null;
  return {
    snapshotDate: snap.date,
    versionId: v?.id ?? null,
    current: now,
    atGoal: v ? fireScenario(s, snap, v) : null,
    salaryReplacement: now.monthly != null && cfg?.salary ? now.monthly / cfg.salary : null,
    fixedIncomeReplacement: now.monthly != null && fixed ? now.monthly / fixed : null,
    basis:
      '金额为分。coverage 用总资产，fire 用可投资资产。缺参数、区间目标或未分配余额见 issues。达标后为规划情景。',
  };
}
export function blueprintAudit(s: State, id?: string, history = true) {
  const versions = s.blueprints?.versions ?? [];
  const v = id === undefined ? live(s) : versions.find((v) => v.id === id);
  if (id !== undefined && !v) throw Error('查询范围内无该蓝图版本');
  const snap = s.snapshots.at(-1);
  return {
    status: v
      ? 'published'
      : s.blueprint && !s.blueprints
        ? 'legacy_pending_migration'
        : 'no_published_version',
    currentVersionId: live(s)?.id ?? null,
    selected: v ? progress(s, v, snap, s.snapshots.at(-2)) : null,
    ...(history ? { versions: versions.map(versionInfo), trends: planTrends(s, v) } : {}),
    allocation: snap ? budgetComparison(s, snap, v) : null,
    fire: snap ? fireComparison(s, snap, v) : null,
    basis:
      '仅已发布蓝图。gapFen 正数为缺口，负数为超额。完成度是小数，趋势是百分数。年净增量按线性估算，不计收益。未拆分或无单点目标时相关完成度为空。',
  };
}
export function vaultAudit(s: State, months = 0) {
  const list = historyRange(s.snapshots, months),
    snap = list.at(-1),
    v = live(s);
  if (!snap) return null;
  const scope = (fire: boolean) => {
    const { parts, modules, all, known, invalid } = balances(s, snap, fire);
    const start = balances(s, list[0], fire).all;
    return {
      totalFen: all,
      deltaFen: list.length > 1 ? all - balances(s, list.at(-2)!, fire).all : null,
      groups: modules,
      parts,
      split: known ? 'known' : invalid ? 'invalid' : 'unsplit',
      timeline: list.map((item) => {
        const b = balances(s, item, fire);
        return {
          date: item.date,
          totalFen: b.all,
          baseFen: Math.min(start, b.all),
          increaseFen: Math.max(0, b.all - start),
          groupsFen: Object.fromEntries(b.modules.map((m) => [m.id, m.amount])),
        };
      }),
    };
  };
  return {
    snapshotDate: snap.date,
    months,
    all: scope(false),
    fireEligible: scope(true),
    target: v ? progress(s, v, snap, s.snapshots.at(-2)) : null,
    basis:
      '金额和 amount 均为人民币分。两种范围不能相加。沪深300仅从板块基金拆分，未拆分时保留合并项。目标金库按已发布蓝图展示，不计入实持。',
  };
}
export function recordExtras(s: State) {
  return {
    trends: planTrends(s),
    periods: s.snapshots.slice(1).map((end, i) => {
      const start = s.snapshots[i];
      return { start: start.date, end: end.date, ...attribution(s, start, end) };
    }),
  };
}
export function shelfAudit(snap: Snapshot) {
  return {
    averageFen: defaultAverage,
    gameCount: purchasingPower(total(snap), defaultAverage),
    basis: '按站点默认均价估算。本机自定义均价不可读。',
  };
}
export function executionPage(s: State | null, trades: Trade[], revision: number) {
  const v = s ? live(s) : undefined;
  return {
    revision,
    versionId: v?.id ?? null,
    monthly: ledger(trades).map(({ month, asset, net }) => ({
      month,
      asset,
      netFen: net.toString(),
      targetContribution: contribution(v, asset, net),
    })),
    basis:
      '月度净投入按网页 PlanLedger 的确认口径。含自动记账的日报请读 read_config_execution.days，两者不能相加。',
  };
}
export type SimulationStep = {
  from: string;
  to: string;
  amount_fen?: number;
  change_bps?: number;
  weights?: number[];
  added_only?: boolean;
};
export function simulateSteps(s: State, input: SimulationStep[]) {
  const snap = s.snapshots.at(-1),
    v = live(s);
  if (!snap || !v) throw Error('建仓模拟需要快照和已发布蓝图');
  const steps: Step[] = input.map((r) => {
    const market = r.from === 'market';
    if (
      market
        ? r.change_bps == null || r.amount_fen != null
        : r.amount_fen == null || r.change_bps != null || r.added_only != null
    )
      throw Error('市场步骤仅用 change_bps 和可选 added_only，资金步骤仅用 amount_fen');
    if ((r.to === 'broad') !== (r.weights != null)) throw Error('仅 broad 需要三项权重');
    return {
      from: r.from,
      to: r.to,
      amount: market ? r.change_bps! : r.amount_fen!,
      weights: r.weights,
      addedOnly: r.added_only,
    };
  });
  const result = projectSteps(s, snap, steps),
    cash = allocation(s, snap).sums.CASH;
  const cashReplenishmentFen = Math.max(0, cash - result.book.sums.CASH);
  return {
    hypothetical: true,
    persisted: false,
    weightOrder: indexes,
    beforeFen: total(snap),
    afterFen: total(result.snap),
    externalFen: result.external,
    movedFen: result.moved,
    marketFen: result.market,
    cashReplenishmentFen,
    cashReplenishmentMonths: v.annual.map((n) =>
      cashReplenishmentFen ? ratio(cashReplenishmentFen * 12, n) : 0,
    ),
    before: budgetComparison(s, snap, v),
    after: budgetComparison(s, result.snap, v),
    projected: progress(s, v, result.snap, snap),
    fire: fireScenario(s, result.snap),
    basis: '按输入顺序试算，变化以原快照为基准。模拟不写账本和实际持仓。',
  };
}
