import React, { useState } from 'react';
import { PencilLine, History, ChevronDown, Plus } from 'lucide-react';
import {
  groups,
  allocation,
  policyAt,
  total,
  settingsAt,
  type State,
  type Snapshot,
  type Group,
} from './domain';
import { defaultPlan, indexes, labels, segments, split } from './wealth';
import { Vault, cash, percent, signed, Choices } from './Vault';
import {
  actual,
  catalog,
  check,
  day,
  distribution,
  duration,
  legacy,
  live,
  milestone,
  modes,
  point,
  projectSteps,
  scaled,
  stamp,
  target,
  type Item,
  type Spec,
  type Step,
  type Version,
  type Draft,
  type Write,
} from './capitalPlan';
import { Meter, fmt, ratio, deltaText } from './PlanLinks';
type Props = {
  state: State;
  busy: boolean;
  action: (path: string, data: unknown, msg: string) => Promise<boolean>;
  tools: React.ReactNode;
  start?: string;
};
const tabs = ['建设进度', '建仓模拟', '目标金库'];
const scenarios = ['低档', '基准', '高档'];
const wan = (n: number) =>
  Number((n / 1e6).toFixed(6)).toLocaleString('zh-CN', { maximumFractionDigits: 6 }) + ' 万';
const versionLabel = (v: Version) =>
  stamp(v) +
  ' · ' +
  v.date +
  ' ' +
  new Date(v.createdAt).toLocaleTimeString('zh-CN', { timeZone: 'Asia/Shanghai' });
function description(p: Spec, i?: Item) {
  if (!i) return '—';
  const value = point(p, i);
  if (i.mode === 'range')
    return cash(scaled(p.goal, i.value!)) + ' – ' + cash(scaled(p.goal, i.upper!));
  if (value == null) return modes[i.mode];
  return (i.mode === 'free' || i.mode === 'natural' ? '估值 ' : '') + cash(value);
}
function diff(p: Spec, i: Item | undefined, n: number | undefined, t: number | null) {
  if (n == null) return '—';
  if (i?.mode === 'range') {
    const min = scaled(p.goal, i.value!),
      max = scaled(p.goal, i.upper!);
    return n < min ? '距下限 ' + cash(min - n) : n > max ? '超上限 ' + cash(n - max) : '区间内';
  }
  if (i && ['free', 'natural', 'none'].includes(i.mode)) return '—';
  return deltaText(n, t);
}
function Progress({ state, p, s }: { state: State; p: Version; s: Snapshot }) {
  const [open, toggle] = useState<Group[]>(['GROWTH']);
  const now = actual(state, s),
    prev = actual(state, state.snapshots[state.snapshots.indexOf(s) - 1]);
  const data = [
    ...p.items,
    ...catalog(state).filter((i) => !p.items.some((old) => old.id === i.id)),
  ];
  function row(id: string, i?: Item) {
    const n = now[id],
      t = target(p, id),
      old = prev[id];
    const reason =
      n == null
        ? ['broad', 'sector_funds', 'csi300_cny'].includes(id) && now.csi300_cny == null
          ? '待拆分'
          : '缺实际值'
        : !t
          ? i?.mode === 'range'
            ? '区间目标'
            : t === 0
              ? '目标为零'
              : '无单点目标'
          : '';
    return (
      <tr key={id} className={i ? '' : 'bp-subtotal'}>
        <td>
          {i?.name ?? '三大宽基小计'}
          {i && i.mode !== 'none' && (
            <small>
              {modes[i.mode]}
              {i.mode === 'ratio' ? ' · ' + i.value! / 10000 + '%' : ''}
            </small>
          )}
        </td>
        <td data-label="实际金额">{fmt(n)}</td>
        <td data-label="远期目标">{i ? description(p, i) : fmt(t)}</td>
        <td data-label="缺口或超额">{diff(p, i, n, t)}</td>
        <td data-label="完成度">
          {ratio(n, t)}
          {reason && <small>{reason}</small>}
        </td>
        <td data-label="较上期（百分点）">
          {old == null || n == null || !t
            ? '—'
            : (n - old > 0 ? '+' : '') + (((n - old) * 100) / t).toFixed(2)}
        </td>
      </tr>
    );
  }
  return (
    <>
      <div className="bp-groups">
        {segments.map((g) => {
          const n = now[g]!,
            t = target(p, g)!,
            expanded = open.includes(g);
          return (
            <button
              key={g}
              className="bp-card"
              style={{ '--tone': groups[g].color } as React.CSSProperties}
              aria-expanded={expanded}
              onClick={() => toggle(expanded ? open.filter((k) => k !== g) : [...open, g])}
            >
              <span className="bp-line">
                <strong>{groups[g].name}</strong>
                <b>
                  {ratio(n, t)}
                  {!t && ' 目标为零'}
                </b>
                <ChevronDown size={16} />
              </span>
              <span className="bp-number">{cash(n)}</span>
              <Meter value={n} goal={t} color={groups[g].color} />
              <span className="bp-line">
                <span>目标 {cash(t)}</span>
                <span>{deltaText(n, t)}</span>
              </span>
              <small>
                当前占比 {percent(n, total(s))} · 远期占比 {p.shares[g] / 10000}%
              </small>
            </button>
          );
        })}
      </div>
      {segments
        .filter((g) => open.includes(g))
        .map((g) => {
          const list = data.filter((i) => i.group === g);
          const d = distribution(p, g);
          return (
            <section className="panel bp-block" key={g}>
              <div className="bp-line">
                <h2>{groups[g].name}明细</h2>
                <small>完成度较上期，单位为百分点 · 两期均按 V{p.number}</small>
              </div>
              <div className="table-scroll">
                <table className="bp-stack">
                  <thead>
                    <tr>
                      {['资产', '实际金额', '远期目标', '缺口或超额', '完成度', '较上期变化'].map(
                        (n) => (
                          <th key={n}>{n}</th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {g === 'GROWTH' && (
                      <>
                        {indexes.map((k) =>
                          row(
                            k,
                            list.find((i) => i.id === k),
                          ),
                        )}
                        {row('broad')}
                      </>
                    )}
                    {list.filter((i) => !indexes.some((k) => k === i.id)).map((i) => row(i.id, i))}
                  </tbody>
                </table>
              </div>
              {g === 'GROWTH' && (
                <small>
                  {now.csi300_cny == null
                    ? '沪深 300 待拆分，板块基金合计 ' +
                      fmt(s.values.sector_funds) +
                      ' 已计入进取资产。'
                    : '沪深 300 已从板块基金扣除，宽基小计只计一次。'}
                </small>
              )}
              <small>
                已明确分配 {cash(d.assigned)} · 区间可变 {cash(d.variable)} · 待细分{' '}
                {cash(d.remaining)}
              </small>
            </section>
          );
        })}
    </>
  );
}

function changes(a: Version, b: Version) {
  const changed = segments
    .filter((g) => a.shares[g] !== b.shares[g])
    .map((g) => groups[g].name + '占比');
  const itemCount = b.items.filter((i) => {
    const old = a.items.find((k) => k.id === i.id);
    return (
      !old ||
      old.mode !== i.mode ||
      old.value !== i.value ||
      old.upper !== i.upper ||
      old.group !== i.group
    );
  }).length;
  if (itemCount) changed.push(itemCount + ' 个子项目标');
  if (a.annual.some((v, j) => b.annual[j] !== v)) changed.push('年净增量');
  if (a.name !== b.name) changed.push('名称');
  if (a.goal !== b.goal) changed.unshift('总目标');
  return changed.length ? '调整了' + changed.join('、') : '规划参数不变';
}
function Comparison({ state, a, b }: { state: State; a?: Spec; b: Spec }) {
  const s = state.snapshots.at(-1),
    all = s ? total(s) : null;
  const values = (p: Spec) => {
    const rows: Record<string, string> = {
      规划名称: p.name,
      生效日期: p.date,
      总目标: cash(p.goal),
      总完成度: ratio(all, p.goal),
    };
    for (const g of segments)
      rows[groups[g].name] = cash(target(p, g)!) + ' · ' + p.shares[g] / 10000 + '%';
    p.annual.forEach(
      (n, i) =>
        (rows[scenarios[i] + '年净增量'] =
          wan(n) + (all == null ? '' : ' · ' + duration(p.goal - all, n))),
    );
    for (const i of p.items)
      rows['item:' + i.id] = [
        modes[i.mode],
        i.mode === 'ratio'
          ? i.value! / 10000 + '%'
          : i.mode === 'range'
            ? i.value! / 10000 + '% – ' + i.upper! / 10000 + '%'
            : '',
        i.mode === 'none' || (point(p, i) == null && i.mode !== 'range') ? '' : description(p, i),
      ]
        .filter(Boolean)
        .join(' · ');
    return rows;
  };
  const old: Record<string, string> = a ? values(a) : {},
    next = values(b);
  return (
    <>
      <p>仅规划变化，实际资产未变。{s ? '按 ' + s.date + ' 快照对比。' : '尚无资产快照。'}</p>
      <div className="table-scroll">
        <table className="bp-stack">
          <thead>
            <tr>
              <th>规划项</th>
              <th>{a && 'number' in a ? stamp(a as Version) : '生效前'}</th>
              <th>{'number' in b ? stamp(b as Version) : '生效后'}</th>
            </tr>
          </thead>
          <tbody>
            {[...new Set([...Object.keys(next), ...Object.keys(old)])].map((k) => (
              <tr key={k} className={old[k] !== next[k] ? 'bp-changed' : ''}>
                <td>
                  {k.startsWith('item:')
                    ? (
                        b.items.find((i) => i.id === k.slice(5)) ??
                        a?.items.find((i) => i.id === k.slice(5))
                      )?.name
                    : k}
                </td>
                <td data-label={a && 'number' in a ? stamp(a as Version) : '生效前'}>
                  {old[k] ?? '—'}
                </td>
                <td data-label={'number' in b ? stamp(b as Version) : '生效后'}>
                  {next[k] ?? '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
function Numeric({
  name,
  n,
  unit = 100,
  on,
  optional = false,
}: {
  name: string;
  n?: number;
  unit?: number;
  on: (n: number | undefined) => void;
  optional?: boolean;
}) {
  const [text, set] = useState(n == null ? '' : String(n / unit));
  return (
    <input
      inputMode="decimal"
      aria-label={name}
      placeholder={optional ? '估值可留空' : '必填'}
      value={text}
      onChange={(e) => {
        const v = e.target.value.trim();
        set(v);
        on(
          !v && optional
            ? undefined
            : /^-?\d+(\.\d*)?$/.test(v) && (v.split('.')[1]?.length ?? 0) <= Math.log10(unit)
              ? Math.round(Number(v) * unit)
              : NaN,
        );
      }}
    />
  );
}
function Editor({
  state,
  initial,
  save,
  close,
  busy,
}: {
  state: State;
  initial: Draft;
  save: (kind: Write['kind'], d: Draft) => Promise<boolean>;
  close: () => void;
  busy: boolean;
}) {
  const [draft, set] = useState(initial),
    [preview, show] = useState(false),
    [error, notify] = useState(''),
    [base, setBase] = useState(state.blueprints?.revision ?? 0);
  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [preview]);
  const p = draft.spec,
    current = live(state),
    changed = base !== (state.blueprints?.revision ?? 0);
  function patch(data: Partial<Spec>) {
    set({ ...draft, spec: { ...p, ...data } });
    notify('');
  }
  function update(i: Item, row: Item) {
    patch({ items: p.items.map((v) => (v.id === i.id ? row : v)) });
  }
  let invalid = '',
    infeasible = '';
  try {
    check(p, false);
  } catch (e) {
    invalid = (e as Error).message;
  }
  if (!invalid)
    try {
      check(p);
    } catch (e) {
      infeasible = (e as Error).message;
    }
  async function write(kind: 'publish' | 'draft') {
    if (await save(kind, draft)) close();
    else {
      show(false);
      notify('写入未完成。已保留输入，请检查页面提示并重新对比。');
    }
  }
  return (
    <section className="panel bp-block">
      <div className="bp-line">
        <h2>{preview ? '生效前对比' : draft.newStage && current ? '开启新蓝图' : '编辑规划'}</h2>
        <button disabled={busy} onClick={close}>
          取消
        </button>
      </div>
      {preview && !changed ? (
        <>
          <Comparison state={state} a={current} b={p} />
          {draft.newStage && current && <p>确认后将归档「{current.name}」，历史版本仍可查看。</p>}
          <div className="bp-actions">
            <button onClick={() => show(false)}>返回编辑</button>
            <button disabled={busy} className="primary" onClick={() => write('publish')}>
              确认生效
            </button>
          </div>
        </>
      ) : (
        <>
          {draft.newStage && current && (
            <div className="bp-line">
              <small>沿用原规划，可重新分配子项。确认生效时归档上一阶段。</small>
              <button onClick={() => patch({ items: catalog(state) })}>清空子项目标</button>
            </div>
          )}
          <div className="bp-fields">
            <label>
              蓝图名称
              <input
                value={p.name}
                maxLength={70}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <label>
              总目标（万元）
              <Numeric
                name="总目标（万元）"
                n={p.goal}
                unit={1e6}
                on={(n) => patch({ goal: n! })}
              />
            </label>
            <label>
              生效日期
              <input
                type="date"
                min={day()}
                max={day()}
                value={p.date}
                onChange={(e) => patch({ date: e.target.value })}
              />
            </label>
            {segments.map((g) => (
              <label key={g}>
                {groups[g].name}占比（%）
                <Numeric
                  name={groups[g].name + '占比'}
                  n={p.shares[g]}
                  unit={10000}
                  on={(n) => patch({ shares: { ...p.shares, [g]: n! } })}
                />
              </label>
            ))}
            {p.annual.map((n, j) => (
              <label key={j}>
                {scenarios[j]}年净增量（万元）
                <Numeric
                  name={scenarios[j] + '年净增量'}
                  n={n}
                  unit={1e6}
                  on={(x) => patch({ annual: p.annual.map((v, k) => (j === k ? x! : v)) })}
                />
              </label>
            ))}
          </div>
          <label>
            调整原因（可选）
            <input
              maxLength={500}
              value={p.reason}
              onChange={(e) => patch({ reason: e.target.value })}
            />
          </label>
          <small>
            比例和区间均占蓝图总额。固定金额与估值单位为元。估值不产生补仓要求，区间按下限计入明确分配。
          </small>
          {segments.map((g) => {
            const d = !invalid ? distribution(p, g) : null;
            return (
              <div className="bp-edit-group" key={g}>
                <h3>
                  {groups[g].name} {d && cash(d.budget)}
                </h3>
                {d && (
                  <p>
                    已明确 {cash(d.assigned)} · 区间可变 {cash(d.variable)} · 待分配{' '}
                    {cash(d.remaining)}
                  </p>
                )}
                {d && d.remaining >= 0 && d.variable > d.remaining && (
                  <p className="bp-warning">上限合计超出预算，实际分配时需在区间内取舍。</p>
                )}
                {p.items
                  .filter((i) => i.group === g)
                  .map((i) => (
                    <div className="bp-edit-row" key={i.id}>
                      <span>{i.name}</span>
                      <select
                        aria-label={i.name + '目标模式'}
                        value={i.mode}
                        onChange={(e) =>
                          update(i, {
                            id: i.id,
                            name: i.name,
                            group: i.group,
                            mode: e.target.value as Item['mode'],
                          })
                        }
                      >
                        {Object.entries(modes).map(([k, n]) => (
                          <option value={k} key={k}>
                            {n}
                          </option>
                        ))}
                      </select>
                      {i.mode !== 'none' && (
                        <div className="bp-inline" key={i.mode}>
                          <Numeric
                            name={i.name + '目标或下限'}
                            optional={['free', 'natural'].includes(i.mode)}
                            n={i.value}
                            unit={['ratio', 'range'].includes(i.mode) ? 10000 : 100}
                            on={(n) => update(i, { ...i, value: n })}
                          />
                          {i.mode === 'range' && (
                            <>
                              至
                              <Numeric
                                name={i.name + '上限'}
                                n={i.upper}
                                unit={10000}
                                on={(n) => update(i, { ...i, upper: n })}
                              />
                            </>
                          )}
                          {['ratio', 'range'].includes(i.mode) ? '%' : '元'}
                        </div>
                      )}
                      {!invalid && ['range', 'ratio'].includes(i.mode) && (
                        <small>{description(p, i)}</small>
                      )}
                    </div>
                  ))}
              </div>
            );
          })}
          {(invalid || infeasible || error) && (
            <p role="alert" className="bp-warning">
              {invalid || infeasible || error}
            </p>
          )}
          {changed && (
            <div role="alert">
              版本已更新，当前输入仍在。
              <button
                onClick={() => {
                  setBase(state.blueprints?.revision ?? 0);
                  notify('');
                  show(true);
                }}
                disabled={!!invalid || !!infeasible}
              >
                重新对比
              </button>
            </div>
          )}
          <div className="bp-actions">
            <button disabled={!!invalid || busy || changed} onClick={() => write('draft')}>
              保存草稿
            </button>
            <button
              className="primary"
              disabled={!!invalid || !!infeasible || busy || changed || p.date !== day()}
              onClick={() => show(true)}
            >
              预览并生效
            </button>
          </div>
          {p.date !== day() && <p>仅支持今天生效，请更新日期。</p>}
        </>
      )}
    </section>
  );
}
function Simulator({
  state,
  p,
  s,
  steps,
  change,
}: {
  state: State;
  p: Version;
  s: Snapshot;
  steps: Step[];
  change: (v: Step[]) => void;
}) {
  const list = catalog(state),
    [source, choose] = useState('external'),
    [dest, pick] = useState('sp500_fund'),
    [value, set] = useState(''),
    [speed, setSpeed] = useState(1),
    [weights, weigh] = useState(['1', '1', '1']),
    [only, scope] = useState(false),
    [error, report] = useState(''),
    [vault, open] = useState(false);
  const market = source === 'market',
    before = allocation(state, s),
    a = total(s);
  let result: ReturnType<typeof projectSteps>;
  try {
    result = projectSteps(state, s, steps);
  } catch {
    return (
      <section className="panel bp-block">
        快照已更新，原模拟不再可用。<button onClick={() => change([])}>重置模拟</button>
      </section>
    );
  }
  const b = total(result.snap);
  const names: Record<string, string> = {
    ...Object.fromEntries(list.map((i) => [i.id, i.name])),
    market: '市场涨跌',
    external: '新增收入',
    broad: '三大宽基',
  };
  function apply(next: Step[]) {
    try {
      projectSteps(state, s, next);
      change(next);
      report('');
    } catch (e) {
      report((e as Error).message);
    }
  }
  function add() {
    if (!/^-?\d+(\.\d{1,2})?$/.test(value)) return report('请输入数值，最多两位小数');
    const amount = Math.round(Number(value) * 100);
    if (dest === 'broad' && weights.some((w) => !/^\d+(\.\d{1,2})?$/.test(w)))
      return report('请填写非负权重，最多两位小数');
    apply([
      ...steps,
      {
        from: source,
        to: dest,
        amount,
        addedOnly: market && only,
        weights: dest === 'broad' ? weights.map((v) => Math.round(100 * Number(v))) : undefined,
      },
    ]);
  }
  const settings = settingsAt(state, s.date);
  return (
    <section className="panel bp-block">
      <div className="bp-line">
        <h2>假设交易</h2>
        <button onClick={() => apply([])}>重置模拟</button>
      </div>
      <small>
        按添加顺序计算，离开页面清空。当前现金上限 {cash(policyAt(state, state.budget?.asOf??s.date).cap)} · 远期现金{' '}
        {cash(target(p, 'CASH')!)}，均不限制转出。
      </small>
      <div className="bp-fields">
        <label>
          资金来源或情景
          <select
            value={source}
            onChange={(e) => {
              choose(e.target.value);
              if (dest === 'broad' && e.target.value === 'market') pick(indexes[0]);
              set('');
            }}
          >
            <option value="external">新增收入</option>
            {list
              .filter((i) => i.group !== 'GROWTH')
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.group === 'CASH' ? '现有现金' : '稳健转出'} · {i.name}{' '}
                  {cash(result.positions[i.id] ?? 0)}
                </option>
              ))}
            <option value="market">市场涨跌</option>
          </select>
        </label>
        <label>
          {market ? '持仓' : '去向'}
          <select value={dest} onChange={(e) => pick(e.target.value)}>
            {list.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
            {!market && <option value="broad">三大宽基分配</option>}
          </select>
        </label>
        <label>
          {market ? '涨跌幅（%）' : '金额（元）'}
          <input
            aria-label={market ? '涨跌幅' : '模拟金额'}
            inputMode="decimal"
            value={value}
            onChange={(e) => set(e.target.value)}
          />
        </label>
      </div>
      {dest === 'broad' && (
        <>
          <div className="bp-fields">
            {indexes.map((k, j) => (
              <label key={k}>
                {labels[k]}权重
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={weights[j]}
                  onChange={(e) => weigh(weights.map((v, i) => (j === i ? e.target.value : v)))}
                />
              </label>
            ))}
          </div>
          <button
            disabled={!target(p, 'broad')}
            onClick={() =>
              weigh(
                split(
                  10000,
                  indexes.map((k) => target(p, k)!),
                ).map((n) => String(n / 100)),
              )
            }
          >
            按单点目标分配
          </button>
        </>
      )}
      <div className="bp-actions">
        {(market ? [-10, -20, -30] : [10000, 50000, 100000, 150000, 300000, 500000]).map((n) => (
          <button key={n} onClick={() => set(String(n))}>
            {market ? n + '%' : wan(n * 100)}
          </button>
        ))}
        {market && (
          <label className="bp-inline">
            <input type="checkbox" checked={only} onChange={(e) => scope(e.target.checked)} />
            仅模拟新增仓位
          </label>
        )}
        <button className="primary" onClick={add}>
          <Plus size={16} />
          添加假设
        </button>
      </div>
      {error && (
        <p role="alert" className="bp-warning">
          {error}
        </p>
      )}
      {steps.map((r, j) => (
        <div className="bp-line bp-step" key={j}>
          <span>
            {j + 1}. {names[r.from]} → {names[r.to]} {r.weights?.map((n) => n / 100).join(' / ')} ·{' '}
            {r.from === 'market' ? r.amount / 100 + '%' : cash(r.amount)}
            {r.addedOnly ? '（新增仓位）' : ''}
          </span>
          <button onClick={() => apply(steps.filter((_, i) => i !== j))}>删除</button>
        </div>
      ))}
      <p>
        新增收入 {cash(result.external)}　内部调仓 {cash(result.moved)}　市场变化{' '}
        {signed(result.market)}
      </p>
      <div className="table-scroll">
        <table className="bp-stack">
          <thead>
            <tr>
              <th>指标</th>
              <th>模拟前</th>
              <th>模拟后</th>
            </tr>
          </thead>
          <tbody>
            {[
              'total',
              ...segments,
              ...list
                .filter((i) =>
                  steps.some(
                    (r) =>
                      [r.from, r.to].includes(i.id) ||
                      (r.weights && indexes.some((k) => k === i.id)),
                  ),
                )
                .map((i) => i.id),
            ].map((k) => {
              const g = segments.find((g) => g === k),
                t = target(p, k),
                i = p.items.find((i) => i.id === k);
              return (
                <tr key={k}>
                  <td>{g ? groups[g].name : k === 'total' ? '总金融资产' : names[k]}</td>
                  {[s, result.snap].map((snap, j) => {
                    const n = actual(state, snap)[k],
                      book = j ? result.book : before;
                    return (
                      <td key={j} data-label={j ? '模拟后' : '模拟前'}>
                        {fmt(n)}
                        {g && (
                          <small>
                            占比 {percent(n!, total(snap))} · 当前预算偏差{' '}
                            {signed(n! - book.targets[g])}
                          </small>
                        )}
                        <small>
                          远期 {ratio(n, t)} · {diff(p, i, n, t)}
                        </small>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="bp-line">
        <span>年净增量</span>
        <Choices
          label="模拟年净增量"
          values={scenarios}
          value={scenarios[speed]}
          pick={(name) => setSpeed(scenarios.indexOf(name))}
        />
      </div>
      <small>
        按每年 {wan(p.annual[speed])} 优先回补现金 ·{' '}
        {before.sums.CASH > result.book.sums.CASH
          ? '现金回补 ' + duration(before.sums.CASH - result.book.sums.CASH, p.annual[speed])
          : '无需回补'}{' '}
        · 距目标 {duration(p.goal - b, p.annual[speed])} · 模拟年支出覆盖{' '}
        {settings?.expense && settings.withdrawal
          ? percent(b * settings.withdrawal, settings.expense)
          : '—'}
      </small>
      <button onClick={() => open(!vault)}>{vault ? '收起金库' : '金库对照'}</button>
      {vault && (
        <Vault
          state={{ ...state, snapshots: [s] }}
          goalOverride={p.goal}
          trial={{ after: a + result.external, stress: b }}
        />
      )}
    </section>
  );
}

export function Blueprint({ state, busy, action, tools, start }: Props) {
  const book = state.blueprints,
    current = live(state),
    versions = book?.versions ?? [],
    latest = state.snapshots.at(-1);
  const [page, go] = useState<'main' | 'history' | 'edit'>('main'),
    [id, view] = useState(''),
    [tab, pick] = useState(start === 'vault' ? tabs[2] : start === 'simulate' ? tabs[1] : tabs[0]),
    [date, seek] = useState(''),
    [steps, change] = useState<Step[]>([]);
  const [draft, setDraft] = useState<Draft>(),
    [left, setLeft] = useState(versions.at(-2)?.id ?? current?.id),
    [right, setRight] = useState(current?.id);
  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [page, id]);
  const p = versions.find((v) => v.id === id) ?? current,
    s = state.snapshots.find((s) => s.date === date) ?? latest;
  const past = p !== current;
  function reset() {
    if (steps.length && !confirm('切换后将重置本页模拟，继续吗？')) return false;
    change([]);
    return true;
  }
  function begin(v?: Version, newStage = false, resume = false) {
    if (!resume && book?.draft && !confirm('已有草稿，保存新规划时将替换它。继续吗？')) return;
    if (!reset()) return;
    const template = v ?? legacy(state, defaultPlan);
    const { name, goal, buffer, shares, items, annual } = template;
    const d = resume
      ? book!.draft!
      : {
          spec: { name, goal, buffer, shares, annual, items, date: day(), reason: '' },
          newStage: !current || newStage,
          source: v?.id ?? null,
        };
    setDraft({
      ...d,
      spec: {
        ...d.spec,
        date: day(),
        items: catalog(state).map((i) => ({
          ...d.spec.items.find((t) => t.id === i.id),
          id: i.id,
          name: i.name,
          group: i.group,
          mode: d.spec.items.find((t) => t.id === i.id)?.mode ?? 'none',
        })),
      },
    });
    go('edit');
  }
  async function save(kind: Write['kind'], draft?: Draft) {
    const ok = await action(
      'blueprint',
      { kind, draft, revision: book?.revision ?? 0 },
      kind === 'publish' ? '蓝图已生效' : kind === 'draft' ? '草稿已保存' : '草稿已丢弃',
    );
    if (ok) {
      view('');
      seek('');
      go('main');
    }
    return ok;
  }
  function history() {
    if (!reset()) return;
    setLeft(versions.at(-2)?.id ?? current?.id);
    setRight(current?.id);
    go('history');
  }
  const n = s ? total(s) : null,
    stage = p && n != null ? milestone(n, p.goal) : null;
  return (
    <div className="bp">
      <header className="bp-line bp-title">
        <div>
          <small>资本蓝图 {p && ' · V' + p.number + ' · ' + (past ? '历史只读' : '执行中')}</small>
          <h1>{p?.name ?? '资本蓝图'}</h1>
          {p && (
            <small>
              生效 {p.date} · 快照 {s?.date ?? '暂无'}
            </small>
          )}
        </div>
        <div className="bp-actions">
          {page === 'main' && p && (
            <>
              <button onClick={history}>
                <History size={16} />
                版本历史
              </button>
              {past ? (
                <button
                  onClick={() => {
                    if (reset()) view('');
                  }}
                >
                  返回生效版
                </button>
              ) : (
                <button className="primary" onClick={() => begin(p)}>
                  <PencilLine size={16} />
                  编辑规划
                </button>
              )}
            </>
          )}
          {tools}
        </div>
      </header>
      {page === 'edit' && draft ? (
        <Editor state={state} initial={draft} save={save} busy={busy} close={() => go('main')} />
      ) : page === 'history' ? (
        <section className="panel bp-block">
          <div className="bp-line">
            <h2>版本历史 · 只读</h2>
            <button
              onClick={() => {
                view('');
                go('main');
              }}
            >
              返回生效版
            </button>
          </div>
          <p>历史覆盖自 {versions[0]?.date} 起。同日快照采用当天最后一版。</p>
          {[...versions].reverse().map((v) => {
            const index = versions.indexOf(v),
              next = versions[index + 1],
              old = versions[index - 1];
            return (
              <div className="bp-history" key={v.id}>
                <div>
                  <strong>
                    {stamp(v)} ·{' '}
                    {v === current
                      ? '执行中'
                      : v.blueprintId === current?.blueprintId
                        ? '历史版本'
                        : '已归档'}
                  </strong>
                  <p>
                    {v.date} 起 · {next ? '至 ' + next.date + ' 切换前' : '至今'} ·{' '}
                    {old ? wan(old.goal) + ' → ' : ''}
                    {wan(v.goal)}
                  </p>
                  {old && <p>{changes(old, v)}</p>}
                  <small>
                    {v.reason || '未填写原因'} ·{' '}
                    {new Date(v.createdAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}
                  </small>
                </div>
                <div className="bp-actions">
                  <button
                    onClick={() => {
                      view(v.id);
                      go('main');
                    }}
                  >
                    查看
                  </button>
                  <button onClick={() => begin(v)}>基于此版新建</button>
                </div>
              </div>
            );
          })}
          {current && <button onClick={() => begin(current, true)}>归档并开启新蓝图</button>}
          {versions.length > 1 && (
            <>
              <h2>版本对比</h2>
              <div className="bp-actions">
                {[left, right].map((key, j) => (
                  <select
                    key={j}
                    aria-label={j ? '对比版本' : '基准版本'}
                    value={key}
                    onChange={(e) => (j ? setRight : setLeft)(e.target.value)}
                  >
                    {versions.map((v) => (
                      <option value={v.id} key={v.id}>
                        {versionLabel(v)}
                      </option>
                    ))}
                  </select>
                ))}
              </div>
              <Comparison
                state={state}
                a={versions.find((v) => v.id === left)}
                b={versions.find((v) => v.id === right) ?? current!}
              />
            </>
          )}
        </section>
      ) : (
        <>
          {book?.draft && !past && (
            <div className="panel bp-line">
              草稿 · {book.draft.spec.name}
              <div className="bp-actions">
                <button onClick={() => begin(undefined, false, true)}>继续编辑</button>
                <button
                  disabled={busy}
                  onClick={() => {
                    if (confirm('丢弃这份草稿？')) void save('discard');
                  }}
                >
                  丢弃草稿
                </button>
              </div>
            </div>
          )}
          {!p ? (
            <section className="panel bp-block">
              <h2>设定下一阶段的资产目标</h2>
              <p>可从示例开始，确认前不会生效。</p>
              <button className="primary" onClick={() => begin()}>
                创建首份蓝图
              </button>
            </section>
          ) : (
            <>
              <section className="panel bp-overview">
                <div className="bp-line">
                  <div>
                    <small>总金融资产</small>
                    <div className="bp-total">{fmt(n)}</div>
                  </div>
                  <div className="bp-goal">
                    <small>远期目标 {cash(p.goal)}</small>
                    <div className="bp-number">{ratio(n, p.goal)}</div>
                  </div>
                </div>
                <Meter value={n ?? 0} goal={p.goal} color="var(--bp-progress)" />
                <div className="bp-line">
                  <span>{deltaText(n, p.goal)}</span>
                  {stage != null && n != null && (
                    <span>
                      {n >= p.goal
                        ? '已达到总目标'
                        : '距 ' +
                          wan(stage) +
                          ' 还差 ' +
                          ((stage - n) / 1e6 < 0.01
                            ? cash(stage - n)
                            : ((stage - n) / 1e6).toFixed(2) + ' 万')}
                    </span>
                  )}
                </div>
                <div className="bp-rates">
                  {p.annual.map((r, i) => (
                    <div key={i}>
                      <small>
                        {scenarios[i]} · 年净增 {wan(r)}
                      </small>
                      <strong>{n == null ? '—' : duration(p.goal - n, r)}</strong>
                    </div>
                  ))}
                </div>
                <small>按固定年净增量估算，不另计投资收益。</small>
              </section>
              <div className="bp-line">
                <Choices label="蓝图视图" values={tabs} value={tab} pick={pick} />
                {s && (
                  <select
                    aria-label="资产快照"
                    value={s.date}
                    onChange={(e) => {
                      if (reset()) seek(e.target.value);
                    }}
                  >
                    {[...state.snapshots].reverse().map((a) => (
                      <option key={a.date}>{a.date}</option>
                    ))}
                  </select>
                )}
              </div>
              {tab === tabs[2] ? (
                <TargetVault state={state} p={p} s={s} />
              ) : !s ? (
                <div className="panel">暂无资产快照，保存快照后可查看完成度和模拟。</div>
              ) : tab === tabs[0] ? (
                <Progress p={p} s={s} state={state} />
              ) : (
                <Simulator state={state} s={s} p={p} steps={steps} change={change} />
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
function TargetVault({ state, p, s }: { state: State; p: Version; s?: Snapshot }) {
  const [key, choose] = useState('total');
  const rows = [
    { id: 'total', name: '全部规划', amount: p.goal },
    ...segments.map((g) => ({ id: g, name: groups[g].name, amount: target(p, g)! })),
    ...p.items.map((i) => ({ id: i.id, name: i.name, amount: point(p, i), i })),
  ];
  const row = rows.find((r) => r.id === key) ?? rows[0];
  const amount = row.amount;
  return (
    <section className="panel bp-block">
      <div className="bp-line">
        <h2>规划值 · V{p.number}</h2>
        <select value={key} aria-label="规划资产" onChange={(e) => choose(e.target.value)}>
          {rows.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} · {'i' in r ? description(p, r.i) : fmt(r.amount)}
            </option>
          ))}
        </select>
      </div>
      {amount != null && amount > 0 ? (
        <Vault
          state={{ ...state, snapshots: [s ?? { date: p.date, values: {}, note: '' }] }}
          goalOnly
          goalOverride={amount}
          planned={{ name: row.name, amount }}
        />
      ) : (
        <p>{'i' in row ? description(p, row.i) : fmt(amount)} · 没有可展示的单点金额</p>
      )}
    </section>
  );
}
