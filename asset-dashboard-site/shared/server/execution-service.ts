import {
  ASSETS,
  ASSET_NAMES,
  categoryAccountId,
  emptyExecution,
  fail,
  oneOf,
  date,
  text,
  minor,
  decimal,
  zone,
  cutoff,
  addDay,
  calendarFor,
  versionAt,
  submissionDay,
  scaled,
  roundDiv,
  executionSummary,
  journalSummary,
  planDueOn,
  type Execution,
  type Trade,
  type Product,
  type PlanVersion,
  type SnapshotLink,
  localTime,
} from '../src/execution.ts';
import type { State } from '../src/domain.ts';
export type Capital = { state: State; revision: number; updatedAt: string } | null;
export type Command = { action: string; data: Record<string, any>; reason: string };
const optional = (v: any, fn: (x: any) => any) =>
  v === null || v === undefined || v === '' ? null : fn(v);
const stamp = (v: any) => {
  if (
    typeof v !== 'string' ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/.test(v) ||
    !Number.isFinite(Date.parse(v))
  )
    fail('提交时间需包含时区偏移');
  date(v.slice(0, 10));
  return new Date(v).toISOString();
};
export function applyExecution(
  current: Execution,
  command: Command,
  actor: string,
  capital: Capital,
  now = new Date().toISOString(),
): Execution {
  const s = structuredClone(current),
    b = command.data;
  if (!b || typeof b !== 'object' || Array.isArray(b)) fail('参数无效');
  const reason = text(command.reason, 1000, true);
  const id = () => crypto.randomUUID();
  const put = (
    key: 'products' | 'plans' | 'versions' | 'trades' | 'calendars' | 'links',
    value: any,
  ) => {
    const list = s[key] as any[];
    const i = list.findIndex((x) => x.id === value.id),
      before = i < 0 ? null : list[i];
    if (i < 0) list.push(value);
    else list[i] = value;
    s.audits.push({
      id: id(),
      entity: key,
      entityId: value.id,
      before,
      after: structuredClone(value),
      actor,
      reason,
      createdAt: now,
    });
  };
  const product = (pid: any) => s.products.find((p) => p.id === pid) ?? fail('产品不存在');
  const trade = (raw: any, old?: Trade, generated = false): Trade => {
    const p = product(raw.productId ?? old?.productId);
    if (old && p.id !== old.productId) fail('不能更换记录所属产品');
    const v = { ...old, ...raw };
    if (
      p.recordingMode === 'category' &&
      (v.quantity || v.nav || v.referencePrice || (v.fxCny && v.fxCny !== '1'))
    )
      fail('分类账本只记录人民币金额，不记录份额、净值或汇率');
    const plannedDate = date(v.plannedDate),
      scheduledDate = date(v.scheduledDate ?? plannedDate);
    const planId = old?.planId ?? (v.planId || null);
    if (planId && !s.plans.some((plan) => plan.id === planId && plan.productId === p.id))
      fail('关联计划与产品不符');
    if (old?.planId && plannedDate !== old.plannedDate)
      fail('计划原日期用于去重，请修改安排日期而非原计划日期');
    const t: Trade = {
      id: old?.id ?? id(),
      productId: p.id,
      asset: p.asset,
      currency: p.currency,
      type: oneOf(v.type, ['buy', 'sell', 'dca']),
      plannedDate,
      scheduledDate,
      submittedAt: optional(v.submittedAt, stamp),
      submittedTimezone: zone(v.submittedTimezone ?? p.timezone),
      priceDate: optional(v.priceDate, date),
      tradeDate: optional(v.tradeDate, date),
      confirmationDate: optional(v.confirmationDate, date),
      requestedMinor: minor(v.requestedMinor),
      executedMinor: optional(v.executedMinor, minor),
      feeMinor: optional(v.feeMinor, minor),
      quantity: optional(v.quantity, decimal),
      nav: optional(v.nav, decimal),
      fxCny: optional(v.fxCny, decimal),
      referencePrice: optional(v.referencePrice, decimal),
      referenceUnit: text(v.referenceUnit ?? '', 80),
      status: oneOf(v.status, [
        'planned',
        'pending',
        'confirmed',
        'skipped',
        'cancelled',
        'failed',
      ]),
      note: text(v.note ?? ''),
      source:
        old?.source ??
        (generated ? 'plan' : oneOf(v.source ?? 'manual', ['manual', 'import', 'daily'])),
      planId,
      versionId:
        old?.versionId ?? (planId ? (versionAt(s, planId, plannedDate)?.id ?? null) : null),
      eventKey: old?.eventKey ?? (planId ? `${planId}:${plannedDate}` : null),
      manualOverride: !generated,
      evidence: text(v.evidence ?? ''),
      calendarStatus: calendarFor(p, scheduledDate, s.calendars).status,
      createdAt: old?.createdAt ?? now,
      updatedAt: now,
    };
    if (t.referencePrice && !t.referenceUnit) fail('参考价格必须注明币种与单位');
    if (t.status === 'pending' && !t.submittedAt) fail('待确认需有真实提交时间；未提交请保留计划');
    if (t.submittedAt) {
      const effective = submissionDay(p, t.submittedAt, s.calendars);
      if (t.tradeDate && t.tradeDate < effective.date)
        fail('成交日期早于产品截止时间规则，请核实或先更新产品日历');
    }
    if (t.status === 'confirmed') {
      if (
        !t.tradeDate ||
        !t.priceDate ||
        !t.confirmationDate ||
        !t.evidence ||
        t.executedMinor === null ||
        t.feeMinor === null
      )
        fail('确认需成交/价格所属/确认日期、成交金额、手续费及真实凭证说明');
      if (t.executedMinor === '0') fail('已确认成交金额必须大于零');
      if (t.confirmationDate < t.tradeDate || t.confirmationDate < t.priceDate)
        fail('确认日期不能早于成交或价格所属日期');
      const today = localTime(now, t.submittedTimezone).date;
      if (t.tradeDate > today || t.priceDate > today || t.confirmationDate > today)
        fail('不能确认未来成交');
      if (t.quantity && t.nav) {
        const calculated = roundDiv(scaled(t.quantity) * scaled(t.nav) * 100n, 10000000000000000n);
        const delta = calculated - BigInt(t.executedMinor);
        if (delta > 1n || delta < -1n) fail('份额 × 实际净值与成交金额不一致（允许 1 分舍入差）');
      }
    }
    return t;
  };
  switch (command.action) {
    case 'simple-plan': {
      const old = b.id ? s.plans.find((p) => p.id === b.id) : undefined;
      if (b.id && !old) fail('定投计划不存在');
      const prev = old ? s.versions.filter((v) => v.planId === old.id).at(-1) : undefined;
      const asset = old ? product(old.productId).asset : oneOf(b.asset, ASSETS);
      const today = localTime(now, 'Asia/Shanghai').date;
      const startDate = date(b.startDate ?? prev?.startDate);
      const next = applyExecution(
        current,
        {
          action: old ? 'plan' : 'category-plan',
          reason,
          data: {
            id: old?.id,
            productId: old?.productId,
            asset,
            startDate,
            endDate: Object.hasOwn(b, 'endDate') ? b.endDate : (prev?.endDate ?? null),
            effectiveDate: old ? today : startDate < today ? startDate : today,
            amountMinor: b.amountMinor ?? prev?.amountMinor,
            frequency: oneOf(b.frequency ?? prev?.frequency, [
              'daily',
              'weekdays',
              'weekly',
              'monthly',
              'trading',
            ]),
            status: b.status ?? prev?.status ?? 'active',
            holidayPolicy: 'submit',
            exceptions: b.exceptions ?? prev?.exceptions ?? [],
          },
        },
        actor,
        null,
        now,
      );
      const target = next.plans.find((p) => p.id === old?.id) ?? next.plans.at(-1)!;
      if (!target.autoRecordFrom) {
        target.autoRecordFrom = old ? today : startDate;
        const audit = next.audits.findLast((a) => a.entity === 'plans' && a.entityId === target.id);
        if (audit) audit.after = structuredClone(target);
      }
      return next;
    }
    case 'enroll-recurring': {
      const p = s.plans.find((p) => p.id === b.id) ?? fail('计划不存在');
      if (product(p.productId).currency !== 'CNY') fail('自动记账仅支持人民币计划');
      put('plans', { ...p, autoRecordFrom: p.autoRecordFrom ?? date(b.from), updatedAt: now });
      break;
    }
    case 'attach-plan-record': {
      const p = s.plans.find((p) => p.id === b.planId) ?? fail('计划不存在');
      const t = s.trades.find((t) => t.id === b.id) ?? fail('记录不存在');
      const v = versionAt(s, p.id, t.tradeDate ?? t.plannedDate);
      if (
        t.planId ||
        t.currency !== 'CNY' ||
        t.asset !== product(p.productId).asset ||
        t.type === 'sell' ||
        !['recorded', 'confirmed'].includes(t.status) ||
        t.executedMinor !== v?.amountMinor
      )
        fail('记录与定投不匹配');
      const day = t.tradeDate ?? t.plannedDate;
      if (s.trades.some((t) => t.eventKey === `${p.id}:${day}`)) fail('当天定投已存在');
      put('trades', {
        ...t,
        planId: p.id,
        versionId: v.id,
        eventKey: `${p.id}:${day}`,
        manualOverride: true,
        updatedAt: now,
      });
      break;
    }
    case 'delete-record': {
      const old = s.trades.find((t) => t.id === b.id) ?? fail('记录不存在');
      put('trades', { ...old, status: 'cancelled', updatedAt: now });
      break;
    }
    case 'auto-record':
    case 'record': {
      const old = b.id ? s.trades.find((t) => t.id === b.id) : undefined;
      if (b.id && !old) fail('记录不存在');
      const asset = oneOf(b.asset, ASSETS),
        day = date(b.date),
        amount = minor(b.amountMinor, true);
      if (day > localTime(now, 'Asia/Shanghai').date) fail('买卖记录日期不能晚于今天');
      const side = oneOf(b.side, ['buy', 'sell']);
      const pid = categoryAccountId(asset);
      if (!s.products.some((p) => p.id === pid))
        put('products', {
          id: pid,
          asset,
          name: ASSET_NAMES[asset],
          currency: 'CNY',
          unit: 'cash',
          recordingMode: 'category',
          historyComplete: false,
          markets: [],
          timezone: 'Asia/Shanghai',
          cutoff: '',
          calendarNote: '',
          createdAt: now,
          updatedAt: now,
        });
      const planId = old?.planId ?? (b.planId || null);
      if (planId) {
        const plan = s.plans.find((p) => p.id === planId) ?? fail('定投计划不存在');
        const account = product(plan.productId);
        if (account.asset !== asset || account.currency !== 'CNY' || side !== 'buy')
          fail('定投记录必须为该分类的买入');
        if (!old && !planDueOn(s, planId, day)) fail('该日不在定投计划内');
        if (old && day !== old.plannedDate) fail('定投记录日期不可更改');
      }
      const eventKey = planId ? `${planId}:${day}` : null;
      const prior = eventKey
        ? s.trades.find((t) => t.eventKey === eventKey && t.id !== old?.id)
        : undefined;
      if (prior && ['recorded', 'confirmed'].includes(prior.status))
        fail('当天的定投已记录，请编辑已有记录');
      const previous = old ?? prior;
      put('trades', {
        id: previous?.id ?? id(),
        productId: pid,
        asset,
        currency: 'CNY',
        type: side,
        plannedDate: day,
        scheduledDate: day,
        tradeDate: day,
        requestedMinor: amount,
        executedMinor: amount,
        status: 'recorded',
        submittedAt: null,
        submittedTimezone: 'Asia/Shanghai',
        priceDate: null,
        confirmationDate: null,
        feeMinor: null,
        quantity: null,
        nav: previous?.nav ?? null,
        fxCny: null,
        referencePrice: null,
        referenceUnit: '',
        note: previous?.note ?? '',
        source: planId ? 'plan' : previous?.source === 'daily' ? 'daily' : 'manual',
        planId,
        versionId: planId ? (versionAt(s, planId, day)?.id ?? null) : null,
        eventKey,
        manualOverride: command.action !== 'auto-record',
        ...{sequence:(previous as (Trade & {sequence?:number})|undefined)?.sequence??current.revision+1},
        evidence: previous?.evidence ?? '',
        ...(previous?.executionConfirmation ? {executionConfirmation: previous.executionConfirmation} : {}),
        calendarStatus: 'unknown',
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
      });
      break;
    }
    case 'category-trade':
    case 'category-plan':
    case 'category-calendar': {
      const asset = oneOf(b.asset, ASSETS);
      if (b.currency && b.currency !== 'CNY') fail('分类记账金额必须已换算成人民币');
      const pid = categoryAccountId(asset);
      if (b.productId && b.productId !== pid) fail('分类账本不接受具体产品');
      const existing = s.products.find((p) => p.id === pid);
      if (existing && (existing.recordingMode !== 'category' || existing.currency !== 'CNY'))
        fail('分类账本设置冲突');
      if (!existing)
        put('products', {
          id: pid,
          asset,
          name: ASSET_NAMES[asset],
          currency: 'CNY',
          unit: 'cash',
          recordingMode: 'category',
          historyComplete: false,
          markets: [],
          timezone: 'Asia/Shanghai',
          cutoff: '',
          calendarNote: '按分类记录人民币金额',
          createdAt: now,
          updatedAt: now,
        });
      const action = command.action.slice('category-'.length);
      const next = applyExecution(
        s,
        {
          action,
          data: { ...b, productId: pid, ...(action === 'calendar' ? { scope: pid } : {}) },
          reason,
        },
        actor,
        capital,
        now,
      );
      next.revision = current.revision + 1;
      return next;
    }
    case 'quick-trade': {
      if (!b.product || !b.trade || b.product.id || b.trade.id || b.trade.planId)
        fail('新产品快捷记录参数无效');
      const withProduct = applyExecution(
        current,
        { action: 'product', data: b.product, reason: '随首笔记录登记产品' },
        actor,
        capital,
        now,
      );
      const next = applyExecution(
        withProduct,
        {
          action: 'trade',
          data: { ...b.trade, productId: withProduct.products.at(-1)!.id },
          reason,
        },
        actor,
        capital,
        now,
      );
      next.revision = current.revision + 1;
      return next;
    }
    case 'product': {
      const old = b.id ? s.products.find((p) => p.id === b.id) : undefined;
      if (b.id && !old) fail('产品不存在');
      if (old?.recordingMode === 'category') fail('固定分类账本无需修改产品设置');
      const v = { ...old, ...b };
      const asset = oneOf(v.asset, ASSETS),
        currency = oneOf(v.currency, ['CNY', 'USD', 'HKD']),
        unit = oneOf(v.unit, ['share', 'gram', 'oz']);
      if (
        !Array.isArray(v.markets) ||
        v.markets.length > 2 ||
        new Set(v.markets).size !== v.markets.length
      )
        fail('市场日历无效');
      const markets = v.markets.map((m: any) => oneOf(m, ['CN', 'US']));
      if (asset === 'CSI300' && text(v.name, 120, true).includes('红利'))
        fail('中证红利不属于沪深300');
      if (
        old &&
        s.trades.some((t) => t.productId === old.id) &&
        (asset !== old.asset || currency !== old.currency || unit !== old.unit)
      )
        fail('已有流水的产品不能修改资产、币种或单位');
      if (v.historyComplete !== undefined && typeof v.historyComplete !== 'boolean')
        fail('完整历史核验需为布尔值');
      put('products', {
        id: old?.id ?? id(),
        historyComplete: v.historyComplete === true,
        asset,
        currency,
        unit,
        markets,
        name: text(v.name, 120, true),
        timezone: zone(v.timezone),
        cutoff: optional(v.cutoff, cutoff) ?? '',
        calendarNote: text(v.calendarNote ?? ''),
        createdAt: old?.createdAt ?? now,
        updatedAt: now,
      });
      break;
    }
    case 'trade': {
      const old = b.id
        ? s.trades.find((t) => t.id === b.id)
        : b.planId
          ? s.trades.find((t) => t.eventKey === `${b.planId}:${date(b.plannedDate)}`)
          : undefined;
      if (b.id && !old) fail('记录不存在');
      put('trades', trade(b, old));
      break;
    }
    case 'batch-confirm': {
      if (!Array.isArray(b.records) || !b.records.length || b.records.length > 100)
        fail('每批需 1–100 条记录');
      if (new Set(b.records.map((x: any) => x.id)).size !== b.records.length) fail('批次记录重复');
      for (const r of b.records) {
        const old = s.trades.find((t) => t.id === r.id) ?? fail('记录不存在');
        if (!['planned', 'pending'].includes(old.status)) fail('只可批量确认计划或待确认记录');
        put('trades', trade({ ...r, status: 'confirmed' }, old));
      }
      break;
    }
    case 'plan': {
      const old = b.id ? s.plans.find((p) => p.id === b.id) : undefined;
      if (b.id && !old) fail('计划不存在');
      const p = product(b.productId ?? old?.productId);
      if (old && old.productId !== p.id) fail('计划不能更换产品');
      const effectiveDate = date(b.effectiveDate);
      const versions = old ? s.versions.filter((v) => v.planId === old.id) : [];
      const prev = versions.at(-1);
      if (prev && (effectiveDate < prev.effectiveDate || prev.status === 'stopped'))
        fail('新版本不能早于现有版本；永久停止后请新建计划');
      const v = { ...prev, ...b };
      const startDate = date(v.startDate),
        endDate = optional(v.endDate, date);
      if (endDate && endDate < startDate) fail('结束日早于开始日');
      if (!Array.isArray(v.exceptions) || v.exceptions.length > 366) fail('例外日期无效');
      const exceptions = v.exceptions.map(date);
      const plan = {
        id: old?.id ?? id(),
        productId: p.id,
        createdAt: old?.createdAt ?? now,
        updatedAt: now,
        ...(old?.autoRecordFrom ? { autoRecordFrom: old.autoRecordFrom } : {}),
      };
      put('plans', plan);
      put('versions', {
        id: id(),
        sequence: versions.length + 1,
        planId: plan.id,
        effectiveDate,
        amountMinor: minor(v.amountMinor, true),
        frequency: oneOf(v.frequency, ['daily', 'weekdays', 'trading', 'weekly', 'monthly']),
        startDate,
        endDate,
        status: oneOf(v.status, ['active', 'paused', 'stopped']),
        holidayPolicy: oneOf(v.holidayPolicy, ['skip', 'roll', 'submit']),
        exceptions,
        createdAt: now,
      });
      break;
    }
    case 'calendar': {
      const scope = oneOf(b.scope, [...s.products.map((p) => p.id), 'CN', 'US']);
      const d = date(b.date),
        old = s.calendars.find((c) => c.scope === scope && c.date === d);
      put('calendars', {
        id: old?.id ?? id(),
        scope,
        date: d,
        status: oneOf(b.status, ['open', 'closed', 'unknown']),
        cutoff: optional(b.cutoff, cutoff),
        reason,
        evidence: text(b.evidence, 1000, true),
        verifiedAt: now,
        createdAt: old?.createdAt ?? now,
        updatedAt: now,
      });
      break;
    }
    case 'generate': {
      const from = date(b.from),
        to = date(b.to);
      if (to < from || Date.parse(to) - Date.parse(from) > 366 * 86400000)
        fail('生成范围最多 367 天');
      const plans = b.planId
        ? [s.plans.find((p) => p.id === b.planId) ?? fail('计划不存在')]
        : s.plans;
      for (const plan of plans) {
        const p = product(plan.productId);
        for (let d = from; d <= to; d = addDay(d)) {
          const v = versionAt(s, plan.id, d);
          if (!v || v.status !== 'active' || d < v.startDate || (v.endDate && d > v.endDate))
            continue;
          if (v.frequency === 'weekdays' && [0, 6].includes(new Date(d).getUTCDay())) continue;
          if (
            v.frequency === 'weekly' &&
            new Date(d).getUTCDay() !== new Date(v.startDate).getUTCDay()
          )
            continue;
          if (v.frequency === 'monthly' && d.slice(8) !== v.startDate.slice(8)) continue;
          const eventKey = `${plan.id}:${d}`;
          if (s.trades.some((t) => t.eventKey === eventKey)) continue;
          let scheduledDate = d,
            status: Trade['status'] = 'planned',
            note = '自动生成计划，未经确认不计入成交';
          let cal = calendarFor(p, d, s.calendars);
          if (v.exceptions.includes(d)) {
            status = 'skipped';
            note = '计划例外日期';
          } else if (cal.status === 'closed') {
            if (v.frequency === 'trading' || v.holidayPolicy === 'skip') {
              status = 'skipped';
              note = '产品或市场休市';
            } else if (v.holidayPolicy === 'roll') {
              let found = false;
              for (let i = 1; i <= 31; i++) {
                const next = addDay(d, i),
                  c = calendarFor(p, next, s.calendars);
                if (c.status === 'unknown') break;
                if (c.status === 'open') {
                  scheduledDate = next;
                  cal = c;
                  found = true;
                  break;
                }
              }
              if (!found) note = '顺延日期待核验，尚未安排扣款';
              else if (
                s.trades.some(
                  (t) =>
                    t.planId === plan.id &&
                    t.scheduledDate === scheduledDate &&
                    t.status !== 'skipped',
                )
              ) {
                status = 'skipped';
                note = '顺延合并：同一计划同一执行日只保留一笔';
              }
            } else note = '休市日仅记录申请计划，未实际提交';
          }
          if (
            status === 'planned' &&
            s.trades.some(
              (t) =>
                t.planId === plan.id && t.scheduledDate === scheduledDate && t.status !== 'skipped',
            )
          ) {
            status = 'skipped';
            note = '同一执行日去重';
          }
          const nextVersion = versionAt(s, plan.id, scheduledDate);
          if (nextVersion?.status !== 'active') {
            status = 'skipped';
            note = '顺延日计划已暂停或停止';
          }
          put(
            'trades',
            trade(
              {
                productId: p.id,
                type: 'dca',
                plannedDate: d,
                scheduledDate,
                requestedMinor: v.amountMinor,
                status,
                note,
                planId: plan.id,
                versionId: v.id,
                eventKey,
              },
              undefined,
              true,
            ),
          );
        }
      }
      break;
    }
    case 'link': {
      const p = product(b.productId),
        snapshotDate = date(b.snapshotDate),
        snap = capital?.state.snapshots.find((x) => x.date === snapshotDate);
      if (!snap) fail('资产快照不存在');
      const categoryId = text(b.categoryId, 100, true);
      if (
        p.asset === 'CSI300' &&
        (categoryId === 'dividend_fund' ||
          capital?.state.categories.find((c) => c.id === categoryId)?.name.includes('红利'))
      )
        fail('沪深300不得关联中证红利');
      if (snap.values[categoryId] === undefined) fail('快照分类不存在');
      if (
        !Array.isArray(b.tradeIds) ||
        !b.tradeIds.length ||
        new Set(b.tradeIds).size !== b.tradeIds.length
      )
        fail('选择不重复的已确认交易');
      for (const tid of b.tradeIds) {
        const t = s.trades.find((t) => t.id === tid);
        if (!t || t.productId !== p.id || t.status !== 'confirmed' || t.tradeDate! > snapshotDate)
          fail('关联必须为快照日期前该产品已确认交易');
      }
      const existing = s.links.find((l) => l.productId === p.id && l.snapshotDate === snapshotDate);
      const link: SnapshotLink = {
        id: existing?.id ?? id(),
        productId: p.id,
        snapshotDate,
        categoryId,
        tradeIds: b.tradeIds,
        marketValueMinor: minor(b.marketValueMinor),
        note: text(b.note ?? ''),
        capitalRevision: capital!.revision,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      put('links', link);
      break;
    }
    default:
      fail('操作不存在', 404);
  }
  if (s.audits.length - current.audits.length > 400) fail('单次变更过多，请缩小生成范围');
  if (s.trades.length > 10000 || s.audits.length > 50000)
    fail('记录规模超出单次账本限制，请导出后联系维护');
  s.revision = current.revision + 1;
  s.updatedAt = now;
  return s;
}
export interface Repository {
  load(): Promise<Execution>;
  receipt(key: string): Promise<{ hash: string; revision: number } | null>;
  commit(before: Execution, after: Execution, key: string, hash: string): Promise<void>;
}
/** Materialize only dates covered by enabled plans; preserve manual edits and deletion tombstones. */
export function reconcileRecurring(
  current: Execution,
  now = new Date().toISOString(),
  limit = 100,
): Execution {
  let s = current,
    changed = 0;
  const today = localTime(now, 'Asia/Shanghai').date;
  const run = (action: string, data: Record<string, unknown>, reason: string) => {
    s = applyExecution(s, { action, data, reason }, 'system:recurring-investments', null, now);
    changed++;
  };
  for (const original of current.plans) {
    const account = s.products.find((p) => p.id === original.productId);
    if (!account || account.currency !== 'CNY') continue;
    const latest = s.versions.filter((v) => v.planId === original.id).at(-1);
    if (!latest) continue;
    if (!original.autoRecordFrom) {
      if (latest.status === 'stopped') continue;
      run('enroll-recurring', { id: original.id, from: today }, '启用现有计划自动记账，从今天起');
      if (changed >= limit) break;
    }
    const p = s.plans.find((p) => p.id === original.id)!;
    for (let day = p.autoRecordFrom!; day <= today; day = addDay(day)) {
      if (!planDueOn(s, p.id, day)) continue;
      const v = versionAt(s, p.id, day)!;
      const existing = s.trades.find((t) => t.eventKey === `${p.id}:${day}`);
      if (
        existing &&
        (existing.manualOverride || !['planned', 'pending'].includes(existing.status))
      )
        continue;
      const matching =
        !existing &&
        s.trades.find(
          (t) =>
            !t.planId &&
            t.asset === account.asset &&
            t.currency === 'CNY' &&
            (t.tradeDate ?? t.plannedDate) === day &&
            t.type !== 'sell' &&
            ['recorded', 'confirmed'].includes(t.status) &&
            t.executedMinor === v.amountMinor,
        );
      if (matching)
        run(
          'attach-plan-record',
          { id: matching.id, planId: p.id },
          '复用同日同分类同金额的已有买入，避免重复记账',
        );
      else
        run(
          'auto-record',
          {
            asset: account.asset,
            side: 'buy',
            date: day,
            amountMinor: v.amountMinor,
            planId: p.id,
          },
          '按定投计划自动记账',
        );
      if (changed >= limit) break;
    }
    if (changed >= limit) break;
  }
  if (!changed) return current;
  s.revision = current.revision + 1;
  return s;
}

export async function syncRecurring(repo: Repository, now = new Date().toISOString()) {
  let conflicts = 0;
  for (let batch = 0; batch < 100; batch++) {
    const before = await repo.load(),
      after = reconcileRecurring(before, now);
    if (after === before) return before;
    try {
      await repo.commit(
        before,
        after,
        `recurring-${crypto.randomUUID()}`,
        `recurring:${before.revision}`,
      );
    } catch {
      if (++conflicts >= 5) fail('自动定投同步冲突，请稍后重试', 409);
    }
  }
  fail('自动定投补记尚未完成，将在下次同步继续', 503);
}

export async function executionAPI(
  req: Request,
  path: string,
  deps: {
    authorize: () => Promise<boolean>;
    actor: () => Promise<string>;
    repo: Repository;
    capital: () => Promise<Capital>;
    synchronize?: boolean;
    budget?:(s:Execution)=>Promise<unknown>;
  },
) {
  const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  };
  const json = (v: unknown, status = 200) => Response.json(v, { status, headers });
  if (!(await deps.authorize())) return json({ error: '需要所有者登录' }, 403);
  try {
    if (req.method === 'GET') {
      const s = deps.synchronize ? await syncRecurring(deps.repo) : await deps.repo.load();
      const u = new URL(req.url);
      if (path === 'journal' || path === 'summary') return json(journalSummary(s));
      if(path==='state'&&deps.budget)return json({...s,budget:await deps.budget(s)});
      if (path === 'state' || path === 'export.json')
        return new Response(JSON.stringify(s), {
          headers: {
            ...headers,
            'Content-Type': 'application/json',
            ...(path === 'export.json'
              ? { 'Content-Disposition': 'attachment; filename="execution.json"' }
              : {}),
          },
        });
      if (path === 'transactions') {
        const asset = u.searchParams.get('asset'),
          status = u.searchParams.get('status'),
          from = u.searchParams.get('from'),
          to = u.searchParams.get('to');
        if (asset) oneOf(asset, ASSETS);
        if (status)
          oneOf(status, [
            'recorded',
            'planned',
            'pending',
            'confirmed',
            'skipped',
            'cancelled',
            'failed',
          ]);
        if (from) date(from);
        if (to) date(to);
        return json({
          revision: s.revision,
          updatedAt: s.updatedAt,
          trades: s.trades.filter(
            (t) =>
              (!asset || t.asset === asset) &&
              (!status || t.status === status) &&
              (!from || t.plannedDate >= from) &&
              (!to || t.plannedDate <= to),
          ),
        });
      }
      if (path === 'plans')
        return json({ plans: s.plans, versions: s.versions, updatedAt: s.updatedAt });
      if (path === 'export.csv') {
        const fields = [
          'id',
          'productId',
          'asset',
          'currency',
          'type',
          'plannedDate',
          'scheduledDate',
          'submittedAt',
          'submittedTimezone',
          'priceDate',
          'tradeDate',
          'confirmationDate',
          'requestedMinor',
          'executedMinor',
          'feeMinor',
          'quantity',
          'nav',
          'fxCny',
          'referencePrice',
          'referenceUnit',
          'status',
          'note',
          'source',
          'planId',
          'versionId',
          'eventKey',
          'evidence',
          'createdAt',
          'updatedAt',
        ] as const;
        const quote = (x: unknown) =>
          '"' +
          String(x ?? '')
            .replace(/^[=+\-@\t\r]/, "'$&")
            .replaceAll('"', '""') +
          '"';
        return new Response(
          '\uFEFF' +
            [fields, ...s.trades.map((t) => fields.map((f) => t[f]))]
              .map((r) => r.map(quote).join(','))
              .join('\n'),
          {
            headers: {
              ...headers,
              'Content-Type': 'text/csv; charset=utf-8',
              'Content-Disposition': 'attachment; filename="execution.csv"',
            },
          },
        );
      }
      return json({ error: '接口不存在' }, 404);
    }
    if (req.method !== 'POST' || path !== 'commands') return json({ error: '接口不存在' }, 404);
    if (
      req.headers.get('origin') !== new URL(req.url).origin ||
      !req.headers.get('content-type')?.startsWith('application/json')
    )
      return json({ error: '只允许同源 JSON 请求' }, 403);
    const key = req.headers.get('idempotency-key');
    if (!key || !/^[a-zA-Z0-9_-]{16,100}$/.test(key)) fail('缺少有效幂等标识', 400);
    const raw = await req.text();
    if (raw.length > 262144) fail('请求过大', 413);
    const command = JSON.parse(raw) as Command;
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
    const hash = Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('');
    const replay = await deps.repo.receipt(key);
    if (replay) {
      if (replay.hash !== hash) fail('同一幂等标识不可用于不同内容', 409);
      return json({ ok: true, replayed: true, revision: replay.revision });
    }
    const before = await deps.repo.load();
    if (req.headers.get('if-match') !== String(before.revision))
      fail('数据已变化，请刷新后重试', 409);
    let after = applyExecution(
      before,
      command,
      await deps.actor(),
      command.action === 'link' ? await deps.capital() : null,
    );
    if (deps.synchronize) {
      after = reconcileRecurring(after);
      after.revision = before.revision + 1;
    }
    try {
      await deps.repo.commit(before, after, key, hash);
    } catch {
      const replay = await deps.repo.receipt(key);
      if (replay?.hash === hash)
        return json({ ok: true, replayed: true, revision: replay.revision });
      fail('保存未完成或记录已变化，请刷新后重试', 409);
    }
    const saved = await deps.repo.load();
    if (saved.revision < after.revision) fail('写入尚未验证，请重新读取', 503);
    return json({ ok: true, revision: after.revision, updatedAt: after.updatedAt });
  } catch (e) {
    return json(
      { error: e instanceof Error ? e.message : '执行记录未同步' },
      (e as { status?: number }).status ?? 400,
    );
  }
}
export function localToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}
