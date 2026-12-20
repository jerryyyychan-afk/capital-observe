import React, { useState } from 'react';
import { groups, settingsAt, type State } from './domain';
import {
  balances,
  defaultPlan,
  indexes,
  labels,
  months,
  segments,
  simulation,
  split,
  sources,
  targets,
  validatePlan,
  type Plan,
  type Source,
  type Holdings,
} from './wealth';
import { Vault, cash, percent, signed, Choices } from './Vault';
import { PencilLine } from 'lucide-react';
type Props = {
  state: State;
  busy: boolean;
  action: (path: string, data: unknown, msg: string) => Promise<boolean>;
};
const wan = (n: number) =>
  Number((n / 1e6).toFixed(6)).toLocaleString('zh-CN', { maximumFractionDigits: 6 }) + ' 万';
const diff = (a: number, t: number) =>
  t === a ? '已完成' : (a > t ? '超额 ' : '还差 ') + cash(Math.abs(a - t));
const change = (a: number, old: number, t: number) =>
  t ? (a >= old ? '+' : '') + (((a - old) * 100) / t).toFixed(2) + ' 个百分点' : '—';
const units: Record<keyof Plan, [string, number]> = {
  goal: ['远期总目标', 1e6],
  stable: ['稳健收益', 100],
  growth: ['进取收益', 100],
  cash: ['现金', 100],
  broad: ['三大宽基合计', 1e6],
  overseas: ['海外宽基', 1e6],
  domestic: ['沪深 300', 1e6],
  sp: ['标普 500 权重', 1],
  nd: ['纳指 100 权重', 1],
  buffer: ['备用现金参考', 1e6],
  low: ['年新增 · 情景一', 1e6],
  annual: ['年新增 · 基准', 1e6],
  high: ['年新增 · 情景三', 1e6],
};
const keys = Object.keys(units) as (keyof Plan)[];
function Editor({
  plan,
  save,
  busy,
  close,
}: {
  plan: Plan;
  save: Props['action'];
  busy: boolean;
  close: () => void;
}) {
  const [fields, set] = useState(() =>
    Object.fromEntries(keys.map((k) => [k, String(plan[k] / units[k][1])])),
  );
  const next = { ...plan };
  let error = '';
  try {
    for (const k of keys) {
      const v = fields[k],
        unit = units[k][1];
      if (!/^\d+(\.\d+)?$/.test(v) || (v.split('.')[1]?.length ?? 0) > Math.log10(unit))
        throw Error('请检查' + units[k][0] + '的数值或精度');
      next[k] = Math.round(Number(v) * unit);
    }
    validatePlan(next);
  } catch (e) {
    error = (e as Error).message;
  }
  return (
    <form
      className="wv-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!error && !busy && (await save('blueprint', next, '远期建设计划已保存'))) close();
      }}
    >
      <p>独立保存远期假设，不影响当前配置目标、FIRE 参数或交易账本。海外宽基按两项权重分配。</p>
      <div className="wv-fields">
        {keys.map((k) => (
          <label key={k}>
            {units[k][0]}
            {units[k][1] === 1e6 ? '（万元）' : units[k][1] === 100 ? '（%）' : ''}
            <input
              type="number"
              min="0"
              step={1 / units[k][1]}
              required
              value={fields[k]}
              onChange={(e) => set({ ...fields, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="wv-row">
        <button type="submit" className="primary" disabled={busy || !!error}>
          保存远期规划
        </button>
        <button type="button" onClick={close}>
          取消
        </button>
      </div>
    </form>
  );
}
function Meter({ n, t, tint }: { n: number; t: number; tint?: string }) {
  return (
    <div className="wv-meter" aria-hidden="true">
      <i style={{ width: percent(Math.min(n, t), t), background: tint }} />
    </div>
  );
}
const rate = (h: Holdings, k: string) =>
  !h.known && ['broad', 'csi300_cny', 'other'].includes(k) ? null : (h.progress[k] ?? 0);
const tabNames = ['建设进度', '建仓模拟', '目标金库'];
export function Blueprint({ state, action, busy }: Props) {
  const [editing, edit] = useState(false),
    [tab, pick] = useState(tabNames[0]);
  const plan = state.blueprint ?? defaultPlan;
  const s = state.snapshots.at(-1)!,
    old = state.snapshots.at(-2);
  const b = balances(state, s),
    prev = old ? balances(state, old) : null,
    t = targets(plan);
  return (
    <section className="panel wv-plan wv-grid">
      <div className="wv-head">
        <h2>{wan(plan.goal)}资产建设计划</h2>
        <button onClick={() => edit(!editing)} aria-expanded={editing}>
          <PencilLine size={15} />
          {editing ? '收起编辑' : '编辑规划'}
        </button>
      </div>
      {editing && <Editor plan={plan} save={action} busy={busy} close={() => edit(false)} />}
      <div className="wv-banner">
        <div className="wv-head">
          <div>
            <small>总金融资产 · {s.date}</small>
            <strong>{cash(b.all)}</strong>
          </div>
          <div>
            <small>{diff(b.all, plan.goal)}</small>
            <strong>{percent(b.all, plan.goal)}</strong>
          </div>
        </div>
        <Meter n={b.all} t={plan.goal} />
        <div className="wv-row">
          {[plan.low, plan.annual, plan.high].map((v, i) => (
            <span key={i}>
              年增 {wan(v)} ·{' '}
              {b.all >= plan.goal ? '已达标' : months(plan.goal - b.all, v).toFixed(1) + ' 个月'}
            </span>
          ))}
        </div>
        <small>按固定净增额线性估算，不单独计入投资回报。规划假设可编辑。</small>
      </div>
      <Choices label="建设计划视图" values={tabNames} value={tab} pick={pick} />
      {tab === tabNames[0] && (
        <>
          <div className="wv-buckets">
            {segments.map((g) => {
              const n = b.progress[g],
                goal = t[g];
              return (
                <div key={g}>
                  <div className="wv-head">
                    <b>{groups[g].name}</b>
                    <b style={{ color: groups[g].color }}>{percent(n, goal)}</b>
                  </div>
                  <Meter n={n} t={goal} tint={groups[g].color} />
                  <strong>{cash(n)}</strong>
                  <span>目标 {cash(goal)}</span>
                  <span>{diff(n, goal)}</span>
                  <small>
                    占比 {percent(n, b.all)} · 目标 {percent(goal, plan.goal)}
                  </small>
                  <small>较上期 {prev ? change(n, prev.progress[g], goal) : '—'}</small>
                </div>
              );
            })}
          </div>
          <h3>进取资产拆解</h3>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {['资产', '实际金额', '远期目标', '剩余或超额', '完成率', '较上期'].map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...indexes, 'broad', 'other'].map((k) => {
                  const n = rate(b, k),
                    past = prev ? rate(prev, k) : null;
                  return (
                    <tr key={k} className={k === 'broad' ? 'wv-sum' : ''}>
                      <td>{labels[k]}</td>
                      <td>{n == null ? '待拆分' : cash(n)}</td>
                      <td>{cash(t[k])}</td>
                      <td>{n == null ? '—' : diff(n, t[k])}</td>
                      <td>{n == null ? '—' : percent(n, t[k])}</td>
                      <td>{past == null || n == null ? '—' : change(n, past, t[k])}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <small>
            {b.known
              ? '沪深 300 已从板块基金中单列。三大宽基合计为小计。'
              : b.invalid
                ? '沪深 300 补充金额超过板块基金余额，暂不拆分。'
                : '本期缺少沪深 300 补充记录，暂不拆分板块基金。'}
          </small>
        </>
      )}
      {tab === tabNames[1] && (
        <Simulator key={JSON.stringify(plan)} state={state} b={b} plan={plan} />
      )}
      {tab === tabNames[2] && <Vault state={state} goalOnly />}
    </section>
  );
}
function Simulator({ state, b, plan }: { state: State; b: Holdings; plan: Plan }) {
  const t = targets(plan);
  const [source, choose] = useState<Source>('bank'),
    [input, set] = useState('10'),
    [dest, invest] = useState('按目标分配');
  const [weights, weigh] = useState(() =>
      split(10000, plan.broad ? indexes.map((k) => t[k]) : [1, 1, 1]).map((v) => String(v / 100)),
    ),
    [speed, annual] = useState(1);
  const [risk, stress] = useState('−10%'),
    [rates, price] = useState(['-10', '-10', '-10']),
    [held, include] = useState(true);
  const [link, toggle] = useState(false);
  const amount = Math.round(Number(input) * 1e6),
    growth = [plan.low, plan.annual, plan.high][speed];
  const prior = settingsAt(state, state.snapshots.at(-1)!.date);
  const rateList =
    risk === '自定义'
      ? rates.map((v) => Math.round(Number(v) * 100))
      : indexes.map(() => -Number(risk.slice(1, -1)) * 100);
  const parts =
    dest === '按目标分配'
      ? indexes.map((k) => t[k])
      : dest === '自定义'
        ? weights.map((v) => Math.round(+v * 100))
        : indexes.map((k) => +(labels[k] === dest));
  let result: ReturnType<typeof simulation> | undefined,
    error = '';
  try {
    if (!/^\d+(\.\d{1,6})?$/.test(input) || amount <= 0) throw Error('填写正数金额，最小单位为分');
    if (
      dest === '自定义' &&
      (weights.some((v) => !/^\d+(\.\d{1,2})?$/.test(v)) ||
        parts.reduce((a, c) => a + c, 0) !== 10000)
    )
      throw Error('三项分配之和应为 100%');
    if (risk === '自定义' && rates.some((v) => !/^[-+]?\d+(\.\d{1,2})?$/.test(v)))
      throw Error('请填写三项涨跌幅');
    result = simulation(b, source, amount, parts, rateList, held);
  } catch (e) {
    error = (e as Error).message;
  }
  const custom = (values: string[], update: (v: string[]) => void, title: string) => (
    <div className="wv-fields">
      {indexes.map((id, i) => (
        <label key={id}>
          {labels[id]} {title}（%）
          <input
            type="number"
            step="0.01"
            value={values[i]}
            onChange={(e) => update(values.map((v, j) => (j === i ? e.target.value : v)))}
          />
        </label>
      ))}
    </div>
  );
  const sim = result;
  const shift = sim ? months(plan.goal - sim.net, growth) - months(plan.goal - sim.all, growth) : 0;
  return (
    <div className="wv-grid">
      <small>
        仅作情景试算，不会写入资产、交易或计划。存量转换保持总额不变，未来新增资金计入总额。
      </small>
      <div className="wv-fields">
        <label>
          资金来源
          <select value={source} onChange={(e) => choose(e.target.value as Source)}>
            {Object.entries(sources).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
                {k !== 'external' ? ' · ' + cash(b.amounts[k] ?? 0) : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          模拟投入（万元）
          <input
            type="number"
            min="0"
            step=".000001"
            value={input}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label>
          投入目标
          <select value={dest} onChange={(e) => invest(e.target.value)}>
            {['按目标分配', ...indexes.map((id) => labels[id]), '自定义'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          年新增净资产
          <select value={speed} onChange={(e) => annual(+e.target.value)}>
            {[plan.low, plan.annual, plan.high].map((v, i) => (
              <option key={i} value={i}>
                {wan(v)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Choices
        label="快捷金额"
        values={['1万', '5万', '10万', '15万', '30万', '50万', '自定义']}
        value={['1', '5', '10', '15', '30', '50'].includes(input) ? input + '万' : '自定义'}
        pick={(v) => set(v === '自定义' ? '' : v.slice(0, -1))}
      />
      {dest === '自定义' && custom(weights, weigh, '分配')}
      <h3>压力测试</h3>
      <div className="wv-row">
        <Choices
          label="回撤情景"
          values={['−10%', '−20%', '−30%', '自定义']}
          value={risk}
          pick={stress}
        />
        <label className="wv-check">
          <input type="checkbox" checked={held} onChange={(e) => include(e.target.checked)} />
          本次投入的同类原有仓位同步涨跌
        </label>
      </div>
      {risk === '自定义' && custom(rates, price, '涨跌')}
      {error && <p role="alert">{error}</p>}
      {sim && (
        <>
          {!b.known && (
            <small>
              沪深 300 未能单列，既有部分留在板块基金中，不随压力测试变动。宽基进度仅计已知金额。
            </small>
          )}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>资产</th>
                  <th>当前</th>
                  <th>模拟建仓后</th>
                  <th>压力后</th>
                  <th>目标</th>
                </tr>
              </thead>
              <tbody>
                {[...segments, ...indexes, 'broad', 'total'].map((k) => {
                  const g = segments.find((id) => id === k);
                  const cell = (book: Record<string, number>, all: number) => {
                    const n = k === 'total' ? all : (book[k] ?? 0);
                    return (
                      <td>
                        {cash(n)}{' '}
                        <small>
                          {g ? '占比 ' : '完成 '}
                          {percent(n, g ? all : k === 'total' ? plan.goal : t[k])}
                        </small>
                      </td>
                    );
                  };
                  return (
                    <tr key={k} className={k === 'total' ? 'wv-sum' : ''}>
                      <td>{g ? groups[g].name : (labels[k] ?? '总金融资产')}</td>
                      {cell(b.progress, b.all)}
                      {cell(sim.after, sim.all)}
                      {cell(sim.stressed, sim.net)}
                      <td>{cash(k === 'total' ? plan.goal : t[k])}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="wv-row">
            <span>现金回补 {months(b.progress.CASH - sim.after.CASH, growth).toFixed(1)} 个月</span>
            <small>假设全部年新增资金优先回补现金。</small>
            {sim.after.CASH < plan.buffer && (
              <span>低于备用现金参考 {cash(plan.buffer)}，仍可模拟。</span>
            )}
          </div>
          <div className="wv-buckets">
            <div>
              <small>新增仓位变化</small>
              <strong>{signed(sim.addedDelta)}</strong>
              <small>
                整体变化 {signed(sim.delta)} · {percent(sim.delta, sim.all)}
              </small>
            </div>
            <div>
              <small>压力后总资产</small>
              <strong>{cash(sim.net)}</strong>
              <small>
                FIRE 年支出覆盖{' '}
                {prior?.expense && prior?.withdrawal
                  ? percent(sim.net * prior.withdrawal, prior.expense)
                  : '待配置'}
              </small>
            </div>
            <div>
              <small>压力后建设进度</small>
              <strong>{percent(sim.net, plan.goal)}</strong>
              <small>
                较建仓后{shift < 0 ? '提前' : '延后'} {Math.abs(shift).toFixed(2)} 个月
              </small>
            </div>
          </div>
          <button aria-expanded={link} onClick={() => toggle(!link)}>
            {link ? '收起金库对照' : '在私人金库中对照'}
          </button>
          {link && <Vault state={state} trial={{ after: sim.all, stress: sim.net }} />}
        </>
      )}
    </div>
  );
}
