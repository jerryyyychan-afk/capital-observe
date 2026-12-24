import React, { useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';

import { type State, groups, total, allocation } from './domain';
import { segments, labels } from './wealth';
import { cash, percent, Choices } from './Vault';
import {
  actual,
  live,
  stamp,
  target,
  trend,
  fireScenario,
  contribution,
  ledger,
  type Version,
} from './capitalPlan';
import { ASSET_NAMES, money, type Execution } from './execution';
import './blueprint.css';
export const fmt = (n: number | undefined | null) => (n == null ? '—' : cash(n));
export const ratio = (n: number | undefined | null, t: number | undefined | null) =>
  n == null || !t ? '—' : percent(n, t);
export const deltaText = (n: number | undefined | null, t: number | undefined | null) =>
  n == null || t == null
    ? '—'
    : t === n
      ? '已达到'
      : (t < n ? '超额 ' : '还差 ') + cash(Math.abs(t - n));
export function Meter({ value, goal, color }: { value: number; goal: number; color: string }) {
  return (
    <span className="bp-meter" aria-hidden>
      <i
        style={{
          background: color,
          width: goal ? Math.min(100, (100 * value) / goal) + '%' : '0%',
        }}
      />
    </span>
  );
}
export const jump = () => window.dispatchEvent(new Event('show-blueprint'));
function NoPlan() {
  return <button onClick={jump}>创建首份蓝图</button>;
}
export function MiniPlan({ state }: { state: State }) {
  const v = live(state),
    s = state.snapshots.at(-1);
  if (!v || !s) return <NoPlan />;
  const now = actual(state, s);
  return (
    <button className="bp-mini" onClick={jump}>
      <small>{stamp(v)}</small>
      {['total', ...segments].map((k) => {
        const g = segments.find((g) => g === k),
          tone = g ? groups[g].color : '#9ee6d8';
        return (
          <span key={k}>
            <span className="bp-line">
              {g ? groups[g].name : '总完成度'}
              <b style={{ color: tone }}>{ratio(now[k], target(v, k))}</b>
            </span>
            <Meter value={now[k]!} goal={target(v, k)!} color={tone} />
          </span>
        );
      })}
    </button>
  );
}
export function LongTargets({ state }: { state: State }) {
  const v = live(state),
    s = state.snapshots.at(-1);
  if (!v || !s) return <NoPlan />;
  const budget = allocation(state, s);
  return (
    <section className="panel bp-block">
      <div className="bp-line">
        <h2>{stamp(v)}</h2>
        <button onClick={jump}>前往蓝图编辑</button>
      </div>
      <small>{s.date} · 人民币元 · 远期目标独立于当前预算</small>
      <div className="table-scroll">
        <table className="bp-stack">
          <thead>
            <tr>
              {[
                '大类',
                '实际持有',
                '当前配置目标',
                '远期蓝图目标',
                '远期缺口或超额',
                '远期完成度',
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {segments.map((g) => {
              const n = budget.sums[g],
                t = target(v, g);
              return (
                <tr key={g}>
                  <td>{groups[g].name}</td>
                  <td data-label="实际持有">{cash(n)}</td>
                  <td data-label="当前配置目标">{cash(budget.targets[g])}</td>
                  <td data-label="远期蓝图目标">{fmt(t)}</td>
                  <td data-label="远期缺口或超额">{deltaText(n, t)}</td>
                  <td data-label="远期完成度">{ratio(n, t)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
export function PlanTrend({ state }: { state: State }) {
  const [history, toggle] = useState(false),
    [key, pick] = useState('total');
  const v = live(state),
    versions = state.blueprints?.versions ?? [];
  if (!v) return <NoPlan />;
  const data = trend(state, v, history);
  const names: Record<string, string> = {
    total: '总建设进度',
    ...Object.fromEntries(segments.map((g) => [g, groups[g].name])),
    broad: labels.broad,
  };
  const labelsMode = ['按当前蓝图回溯', '按当时蓝图'];
  const changes = versions.map((version, j) => {
    const old = versions[j - 1],
      first = data.find((d) => d.date >= version.date);
    return {
      id: version.id,
      x: first?.date,
      text:
        version.date +
        ' · ' +
        stamp(version) +
        ' · ' +
        (old ? cash(old.goal) + ' → ' : '') +
        cash(version.goal),
      reason: version.reason || '无调整原因',
    };
  });
  return (
    <section className="panel bp-block">
      <div className="bp-line">
        <h2>建设进度趋势</h2>
        <Choices
          label="历史口径"
          values={labelsMode}
          value={labelsMode[Number(history)]}
          pick={(v) => toggle(v === labelsMode[1])}
        />
      </div>
      <div className="bp-line">
        <select aria-label="完成度指标" value={key} onChange={(e) => pick(e.target.value)}>
          {Object.entries(names).map(([k, n]) => (
            <option value={k} key={k}>
              {n}
            </option>
          ))}
        </select>
        <small>
          {history ? '历史覆盖自 ' + versions[0].date + ' · 变更日取最后一版' : stamp(v)} · 完成度 %
        </small>
      </div>
      {data.some((d) => (d as Record<string, unknown>)[key] != null) ? (
        <div className="bp-chart">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 12, right: 20, bottom: 4, left: 0 }}>
              <CartesianGrid stroke="#ffffff18" vertical={false} strokeDasharray="4 5" />
              <XAxis dataKey="date" minTickGap={36} tick={{ fill: '#aabdc8' }} />
              <YAxis tick={{ fill: '#aabdc8' }} width={50} domain={['auto', 'auto']} />
              <Tooltip
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload;
                  return active && row?.version ? (
                    <div className="bp-tip">
                      {row.date} · {stamp(row.version)}
                      <br />
                      {names[key]} {row[key]?.toFixed(2)}% · 实际总额{' '}
                      {cash(total(state.snapshots.find((s) => s.date === row.date)!))}
                      {history &&
                        changes
                          .filter((c) => c.x === row.date)
                          .map((c) => (
                            <p key={c.id}>
                              {c.text} · {c.reason}
                            </p>
                          ))}
                    </div>
                  ) : null;
                }}
              />
              {history &&
                changes.map(
                  (c) =>
                    c.x && (
                      <ReferenceLine key={c.id} x={c.x} stroke="#f2c783" strokeDasharray="4 3" />
                    ),
                )}
              <Line
                type="linear"
                dataKey={key}
                stroke="#91dfd3"
                strokeWidth={2}
                dot={{ r: 3 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p>此口径暂无可计算快照。</p>
      )}
      {history && (
        <div>
          {changes.map((c) => (
            <details key={c.id}>
              <summary title={c.reason}>{c.text}</summary>
              <p>{c.reason}</p>
            </details>
          ))}
        </div>
      )}
      <small>无生效版本、缺少单点目标或无法拆分时留空。目标变动也会改变完成度。</small>
    </section>
  );
}
export function FirePreview({ state }: { state: State }) {
  const v = live(state),
    s = state.snapshots.at(-1);
  if (!s || !v)
    return (
      <section className="panel bp-line">
        <h2>蓝图达成后</h2>
        {v ? <button onClick={jump}>查看蓝图</button> : <NoPlan />}
      </section>
    );
  const now = fireScenario(state, s),
    after = fireScenario(state, s, v);
  const rows = {
    sum: '总金融资产',
    capital: '可投资资产',
    annual: '预期年收益',
    monthly: '预期月均收益',
    withdraw: '可投资资产年提取额',
    coverage: '年支出覆盖率',
    fire: 'FIRE 完成度',
  };
  return (
    <section className="panel bp-block">
      <div className="bp-line">
        <h2>蓝图达成后</h2>
        <button onClick={jump}>查看资本蓝图</button>
      </div>
      <small>
        {stamp(v)} · 采用 {s.date} 的 FIRE 参数
      </small>
      <div className="table-scroll">
        <table className="bp-stack">
          <thead>
            <tr>
              <th>指标</th>
              <th>当前</th>
              <th>蓝图达成后</th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(rows) as (keyof typeof rows)[]).map((k) => (
              <tr key={k}>
                <td>{rows[k]}</td>
                {[now, after].map((f, j) => (
                  <td data-label={j ? '蓝图达成后' : '当前'} key={j}>
                    {k === 'coverage' || k === 'fire' ? ratio(f[k], 1) : fmt(f[k])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small>
        年支出覆盖率按总资产计算，FIRE
        完成度按可投资资产计算。两者均按情景提取率与年支出折算，预期收益单列。
      </small>
      {now.issues.length > 0 && <small>当前缺项 · {now.issues.join('、')}</small>}
      {after.issues.length > 0 && (
        <p>规划情景缺项 · {after.issues.join('、')}。无法确定的指标留空。</p>
      )}
    </section>
  );
}
export function PlanLedger({ v, data }: { v?: Version; data: Execution }) {
  const [month, set] = useState('');
  const rows = ledger(data.trades),
    months = [...new Set(rows.map((r) => r.month))],
    current = months.includes(month) ? month : months[0];
  return (
    <details className="panel bp-ledger">
      <summary>月度净投入 · {v ? stamp(v) : '未设蓝图'}</summary>
      {current ? (
        <>
          <select aria-label="投入月份" value={current} onChange={(e) => set(e.target.value)}>
            {months.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>资产</th>
                  <th>净投入</th>
                  <th>占远期目标</th>
                </tr>
              </thead>
              <tbody>
                {rows
                  .filter((r) => r.month === current)
                  .map((r) => (
                    <tr key={r.asset}>
                      <td>{ASSET_NAMES[r.asset]}</td>
                      <td>¥{money(r.net.toString())}</td>
                      <td>{contribution(v, r.asset, r.net) ?? '—'}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <small>
            已确认人民币记录覆盖 {months.at(-1)}
            {months.length > 1 && ' 至 ' + months[0]}
            ，缺失月份不推断为零。买入减卖出，持仓完成度以快照为准。
          </small>
        </>
      ) : (
        <p>没有已确认的人民币记录，历史覆盖区间未知。</p>
      )}
    </details>
  );
}
