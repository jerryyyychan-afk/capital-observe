import React, { useEffect, useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { total, type State } from './domain';
import { accountHistory } from './capital-v2';
const amount = (n: number) => '¥' + (n / 100).toLocaleString('zh-CN', { maximumFractionDigits: 0 });
const pct = (n: number) => (n * 100).toFixed(1) + '%';
function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <section className="panel account-stat">
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <p>{note}</p>}
    </section>
  );
}
function Panel({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="panel account-panel">
      <div className="account-section">
        <h2>{title}</h2>
        {note && (
          <details className="account-context">
            <summary aria-label={`${title}口径`}>口径</summary>
            <p>{note}</p>
          </details>
        )}
      </div>
      {children}
    </section>
  );
}
function useLocal<T>(key: string, initial: T) {
  const [value, setValue] = useState(initial),
    [ready, setReady] = useState(false),
    [error, setError] = useState(false);
  useEffect(() => {
    try {
      const v = localStorage.getItem(key);
      if (v) setValue({ ...initial, ...JSON.parse(v) });
    } catch {}
    setReady(true);
  }, [key]);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(key, JSON.stringify(value));
        setError(false);
      } catch {
        setError(true);
      }
  }, [value, ready, key]);
  return [value, setValue, error] as const;
}
export function ActiveAccount({ state }: { state: State }) {
  const h = accountHistory(state),
    [range, setRange] = useState('ALL'),
    [record, setRecord, storageError] = useLocal('capital-v2-active', {
      stop: '',
      confirmed: false,
    });
  const last = h.latest;
  const cut = new Date((last?.date ?? '2000-01-01') + 'T00:00:00Z');
  if (range === 'YTD') cut.setUTCMonth(0, 1);
  else if (range !== 'ALL') cut.setUTCMonth(cut.getUTCMonth() - Number(range));
  const points = h.points
    .filter((p) => range === 'ALL' || p.date >= cut.toISOString().slice(0, 10))
    .map((p) => ({ ...p, value: p.value / 1000000 }));
  const whole = last ? total(state.snapshots.find((s) => s.date === last.date)!) : 0;
  const days =
    last && record.stop
      ? Math.floor((Date.parse(last.date) - Date.parse(record.stop)) / 86400000)
      : null;
  return (
    <div className="active-account">
      <div className="balance-hero panel">
        <div className="balance-value">
          <span>美股账户 · CNY</span>
          <strong>{last ? amount(last.value) : '暂无记录'}</strong>
        </div>
        <p>{last?.date ?? '暂无快照'} · 人民币余额，未剔除汇率与资金进出</p>
      </div>
      <div className="account-grid two">
        <Stat
          label="账户占总金融资产"
          value={last && whole > 0 ? pct(last.value / whole) : '—'}
          note="同日资产口径"
        />
        <Stat label="账户现金 / 已投资金额 · USD" value="未记录" note="现有快照未拆分" />
      </div>
      <Panel
        title="账户价值历史"
        note="人民币口径 · 余额走势，不是投资收益曲线；汇率与外部资金进出尚未剔除。"
      >
        <div className="segmented">
          {[
            ['1', '1M'],
            ['3', '3M'],
            ['YTD', 'YTD'],
            ['ALL', '全部'],
          ].map(([v, l]) => (
            <button
              key={v}
              aria-pressed={range === v}
              className={range === v ? 'selected' : ''}
              onClick={() => setRange(v)}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="account-chart" role="img" aria-label="美股账户人民币余额历史曲线，单位万元">
          {points.length ? (
            <ResponsiveContainer>
              <AreaChart data={points}>
                <defs>
                  <linearGradient id="active-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop stopColor="#c8b0ff" stopOpacity={0.25} />
                    <stop offset="1" stopColor="#c8b0ff" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" minTickGap={48} />
                <YAxis width={50} />
                <Tooltip formatter={(v) => [Number(v).toFixed(2) + ' 万', '账户余额']} />
                <Area
                  type="linear"
                  dataKey="value"
                  stroke="#c8b0ff"
                  fill="url(#active-fill)"
                  strokeWidth={2}
                  dot={points.length === 1}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <p>此区间暂无账户记录。</p>
          )}
        </div>
      </Panel>
      <div className="account-grid three">
        <Stat
          label="当前距已记录峰值"
          value={last && h.peak > 0 ? pct(h.currentDrawdown) : '—'}
          note={last ? `金额差距 ${amount(h.peak - last.value)}` : undefined}
        />
        <Stat
          label="历史快照观察最大回撤"
          value={h.points.length > 1 && h.peak > 0 ? pct(h.maxDrawdown) : '样本不足'}
          note="含资金进出影响，不代表盘中或净收益回撤"
        />
        <Stat
          label="已记录账户峰值"
          value={last ? amount(h.peak) : '—'}
          note={h.peakDate || '暂无峰值日期'}
        />
      </div>
      <Panel title="交易资本独立性">
        <label>
          停止外部入金日期
          <input
            type="date"
            max={last?.date}
            value={record.stop}
            onChange={(e) => setRecord({ ...record, stop: e.target.value, confirmed: false })}
          />
        </label>
        <label className="account-check">
          <input
            type="checkbox"
            checked={record.confirmed}
            onChange={(e) => setRecord({ ...record, confirmed: e.target.checked })}
          />
          我确认此日期至最新账户快照没有外部入金
        </label>
        <p>
          {record.confirmed && days != null && days >= 0
            ? `按你的确认，截至 ${last!.date} 已 ${days} 天未注入外部本金。`
            : '未确认入金状态，不从余额变化推断。'}
        </p>
        <small>
          {storageError
            ? '浏览器存储不可用，本次设置未保存。'
            : '此声明仅保存在当前浏览器，不属于云端资金流水。'}
        </small>
      </Panel>
      <details className="panel account-panel">
        <summary>关于「如果当初全买了标普」</summary>
        <p>
          当前缺少同币种标普回报序列及完整账户入出金。这里只展示余额走势，不生成基准曲线、超额收益或本金翻倍结论。后续比较须统一起点、币种、股息和费用口径。
        </p>
        <p>这个账户的兴趣与体验价值无法仅用超额收益衡量。</p>
      </details>
    </div>
  );
}
