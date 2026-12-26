'use client';
import { GameShelf, ShelfSettings } from './GameShelf';
import { live, checkBook } from './capitalPlan';
import { MiniPlan, LongTargets, FirePreview, PlanTrend } from './PlanLinks';
import { Blueprint } from './Blueprint';
import { eligible as fireEligible } from './wealth';
import { Eye, EyeOff } from 'lucide-react';
import { ExecutionPanel } from './ExecutionPanel';
import { ActiveAccount } from './ActiveAccount';
import { livingReserve } from './capital-v2';
import { recognizeScreenshot } from './browser-ocr';
import { assessDraft } from './draft-validation';
import {
  DataHint,
  GlassBackground,
  GlassSettings,
  GlassLens,
  useCardLight,
  type DetailRow,
} from './interactions';
import React, { useState, useEffect, useRef, useId } from 'react';
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Plus,
  LayoutDashboard,
  ChartNoAxesCombined,
  ClipboardCheck,
  Flame,
  Layers3,
  Settings2,
  SlidersHorizontal,
  History,
  Upload,
  ChevronRight,
  X,
  Check,
  ImagePlus,
  Download,
  ShieldCheck,
  ArrowRight,
  Wallet,
  Search,
  Trash2,
  RefreshCw,
  FileSpreadsheet,
  Info,
} from 'lucide-react';
import {
  allocation,
  attribution,
  total,
  groups,
  policyAt,
  settingsAt,
  expectation,
  annualExpenseCoverage,
  emptySettings,
  money,
  validDate,
  SUPPLEMENTAL_FIELDS,
  supplementalDraft,
  type State,
  type Snapshot,
  type Group,
  type Settings,
  type Reservation,
} from './domain';
import type { Draft } from '../server/import';
// Asset identity, rather than selection order, determines the chart color.
const assetColors: Record<string, string> = {
  cash_management: '#80dcff',
  us_stocks: '#c1a0ff',
  gold: '#f6ce78',
};
function assetColor(id: string) {
  if (assetColors[id]) return assetColors[id];
  const hash = Array.from(id).reduce((n, char) => (n * 31 + char.charCodeAt(0)) >>> 0, 0);
  return `hsl(${hash % 360} 48% 70%)`;
}
const today = () => new Date().toLocaleDateString('sv-SE');
const yuan = (n: number, d = 2) =>
  new Intl.NumberFormat('zh-CN', { minimumFractionDigits: d, maximumFractionDigits: d }).format(
    n / 100,
  );
const wan = (n: number) => (n / 1000000).toFixed(2);
const pct = (n: number) => (n * 100).toFixed(2) + '%';
const signed = (n: number) => `${n > 0 ? '+' : ''}${yuan(n)}`;
let revision: string | null = null;
const api = async (path: string, data?: unknown) => {
  const r = await fetch(
    '/api/' + path,
    data === undefined
      ? undefined
      : {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(revision ? { 'If-Match': revision } : {}),
          },
          body: JSON.stringify(data),
        },
  );
  const v: any = await r.json();
  if (r.ok && r.headers.get('X-Capital-Revision')) revision = r.headers.get('X-Capital-Revision');
  if (!r.ok) throw Object.assign(new Error(v.error), { source: v.source });
  return v;
};
const download = (data: unknown, name: string) => {
  const u = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
};
const Environment = React.createContext(false);
export default function App({ hosted = false }: { hosted?: boolean }) {
  return (
    <Environment.Provider value={hosted}>
      <Dashboard />
    </Environment.Provider>
  );
}
const pageThemes: Record<string, string> = {
  总览: 'overview',
  资产记录: 'records',
  配置与预算: 'allocation',
  配置执行: 'execution',
  主动账户: 'active',
  资本蓝图: 'blueprint',
  'FIRE 进度': 'freedom',
  设置与数据: 'settings',
};
function Dashboard() {
  const [v3, setV3] = useState(false),
    [hidden, hide] = useState(false);
  useEffect(() => {
    const readVersion = () => {
      const params = new URLSearchParams(location.search);
      setV3(params.get('version') === 'v3');
      setTuning(params.get('glass') === '1');
    };
    readVersion();
    window.addEventListener('popstate', readVersion);
    return () => window.removeEventListener('popstate', readVersion);
  }, []);
  function version(next: boolean) {
    const url = new URL(location.href);
    if (next) url.searchParams.set('version', 'v3');
    else url.searchParams.delete('version');
    history.replaceState(history.state, '', url);
    setV3(next);
  }
  const [tuning, setTuning] = useState(false);
  const glassButton = useRef<HTMLButtonElement>(null);
  function toggleGlass(open: boolean) {
    const url = new URL(location.href);
    if (open) url.searchParams.set('glass', '1');
    else url.searchParams.delete('glass');
    history.replaceState(history.state, '', url);
    setTuning(open);
    if (!open) glassButton.current?.focus({ preventScroll: true });
  }
  const cardLight = useCardLight();
  const hosted = React.useContext(Environment);
  const [state, setState] = useState<State | null>(null),
    [page, setPage] = useState('总览'),
    [toast, setToast] = useState(''),
    [modal, setModal] = useState<'import' | 'flow' | 'reserve' | null>(null),
    [editing, setEditing] = useState<Snapshot | null>(null),
    [busy, setBusy] = useState(false);
  const reload = async () => {
    let fresh: State = await api('state');
    if (fresh.blueprint && !fresh.blueprints) {
      try {
        await api('blueprint', { kind: 'migrate', revision: 0 });
        fresh = await api('state');
      } catch {
        fresh = await api('state').catch(() => fresh);
        if (!fresh.blueprints) setToast('旧计划尚未迁移，原始配置仍在，请刷新重试');
      }
    }
    if (fresh.blueprints) {
      try {
        checkBook(fresh.blueprints);
      } catch {
        setToast('蓝图版本暂时无法读取，其他数据仍可查看。请核对备份。');
        fresh = { ...fresh, blueprints: undefined };
      }
    }
    setState(fresh);
  };
  const [blueTab, openTab] = useState('');
  useEffect(() => {
    function jump() {
      openTab('');
      setPage('资本蓝图');
      window.scrollTo(0, 0);
    }
    const q = new URLSearchParams(location.search);
    const link =
      q.get('blueprint') ??
      (location.hash.startsWith('#blueprint') ? (location.hash.split('/')[1] ?? 'progress') : null);
    if (link !== null) {
      jump();
      openTab(link);
    }
    window.addEventListener('show-blueprint', jump);
    return () => window.removeEventListener('show-blueprint', jump);
  }, []);
  useEffect(() => {
    if (new URLSearchParams(location.search).get('execution') === '1') setPage('配置执行');
    reload().catch((e) => setToast(e.message));
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 7000);
    return () => clearTimeout(t);
  }, [toast]);
  const action = async (path: string, data: unknown, msg = '已保存') => {
    setBusy(true);
    try {
      await api(path, data);
      await reload();
      setToast(msg);
      return true;
    } catch (e) {
      if (path === 'blueprint') await reload().catch(() => {});
      setToast((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const versions = (
    <div className="wv-choices" role="group" aria-label="界面版本">
      <button aria-pressed={!v3} onClick={() => version(false)}>
        V1
      </button>
      <button aria-pressed={v3} title="财富具象化" onClick={() => version(true)}>
        V3 测试
      </button>
    </div>
  );
  const latest = state?.snapshots.at(-1);
  const prev = state?.snapshots.at(-2);
  const openImport = () => {
    setEditing(null);
    setModal('import');
  };
  return (
    <div className="app dark" data-theme={pageThemes[page]} {...cardLight}>
      <GlassBackground />
      <aside className="sidebar" inert={modal !== null}>
        <GlassLens />
        <div className="brand-row">
          <a
            className="brand"
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setPage('总览');
            }}
          >
            <img
              className="brand-mark"
              src="/materials/observatory-mark.png"
              alt=""
              width="36"
              height="36"
            />
            <span>资本观察</span>
          </a>
          <button
            type="button"
            ref={glassButton}
            className="glass-toggle"
            title="调节玻璃材质"
            aria-label="调节玻璃材质"
            aria-expanded={tuning}
            aria-controls={tuning ? 'glass-tuner' : undefined}
            onClick={() => toggleGlass(!tuning)}
          >
            <SlidersHorizontal size={17} />
          </button>
        </div>
        <nav>
          {[
            ['总览', LayoutDashboard],
            ['资产记录', History],
            ['配置与预算', ChartNoAxesCombined],
            ['配置执行', ClipboardCheck],
            ['主动账户', TrendingUp],
            ['资本蓝图', Layers3],
            ['FIRE 进度', Flame],
            ['设置与数据', Settings2],
          ].map(([name, Icon]) => (
            <button
              key={name as string}
              aria-label={name as string}
              aria-current={page === name ? 'page' : undefined}
              className={page === name ? 'nav active' : 'nav'}
              data-theme={pageThemes[name as string]}
              onClick={() => setPage(name as string)}
            >
              {React.createElement(Icon as typeof LayoutDashboard, { size: 18 })}
              <span className="nav-label">{name as string}</span>
              <span className="nav-short" aria-hidden="true">
                {
                  {
                    总览: '总览',
                    资产记录: '记录',
                    配置与预算: '配置',
                    配置执行: '执行',
                    'FIRE 进度': 'FIRE',
                    设置与数据: '设置',
                    主动账户: '主动',
                    资本蓝图: '蓝图',
                  }[name as string]
                }
              </span>
              {page === name && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        {v3 && page === '总览' && <div className="wv-side-version">{versions}</div>}
        <div className="terminal-status">
          <span className="status-dot" /> {hosted ? '私有工作区' : '本地工作区'}{' '}
          <span className="currency-tag">CNY</span>
        </div>
      </aside>
      <main inert={modal !== null}>
        <div className="content">
          {(page !== '资本蓝图' || hidden) && (
            <div className="page-heading">
              <div>
                <h1>{page === '总览' ? '资产总览' : page}</h1>
                <p>
                  {page === '配置执行'
                    ? '独立买卖记录 · 金额以人民币计'
                    : latest
                      ? `截至 ${latest.date.replaceAll('-', ' / ')} · ${state!.snapshots.length} 期记录`
                      : '尚无记录 · 导入截图或手动录入资产'}
                </p>
              </div>
              <div className="wv-actions">
                {v3 && page === '总览' ? (
                  <div className="wv-heading-version">{versions}</div>
                ) : (
                  versions
                )}
                {(v3 || hidden || state?.blueprints || page === '资本蓝图') && (
                  <button
                    aria-label={hidden ? '显示金额' : '隐藏金额'}
                    onClick={() => hide(!hidden)}
                  >
                    {hidden ? <Eye size={17} /> : <EyeOff size={17} />}
                  </button>
                )}
                {!hidden && page !== '配置执行' && (
                  <button className="primary" onClick={openImport}>
                    <Plus size={17} />
                    录入资产
                  </button>
                )}
              </div>
            </div>
          )}
          {!hidden && page === '配置执行' && (
            <ExecutionPanel hosted={hosted} version={state ? live(state) : undefined} />
          )}
          {hidden ? (
            <div className="empty">已隐藏金额和资产视图</div>
          ) : page === '配置执行' ? null : !state ? (
            <div className="empty">正在读取资产数据…</div>
          ) : (
            <>
              {page === '总览' &&
                (latest ? (
                  <Overview v3={v3} state={state} latest={latest} prev={prev} />
                ) : (
                  <Empty onImport={openImport} />
                ))}
              {page === '资产记录' && (
                <Records
                  state={state}
                  onEdit={(s) => {
                    setEditing(s);
                    setModal('import');
                  }}
                  action={action}
                  busy={busy}
                  onFlow={() => setModal('flow')}
                />
              )}
              {page === '配置与预算' && (
                <AllocationPage
                  state={state}
                  onReserve={() => setModal('reserve')}
                  action={action}
                />
              )}
              {page === '主动账户' &&
                (latest ? <ActiveAccount state={state} /> : <Empty onImport={openImport} />)}
              {page === '资本蓝图' && (
                <Blueprint
                  state={state}
                  action={action}
                  busy={busy}
                  start={blueTab}
                  tools={
                    <button aria-label="隐藏金额" onClick={() => hide(true)}>
                      <EyeOff size={17} />
                    </button>
                  }
                />
              )}
              {page === 'FIRE 进度' && <Fire v3={v3} state={state} action={action} busy={busy} />}
              {page === '设置与数据' && (
                <>
                  {!tuning && <GlassSettings />}
                  <DataSettings
                    v3={v3}
                    state={state}
                    action={action}
                    busy={busy}
                    notify={setToast}
                  />
                </>
              )}
            </>
          )}
          <footer>
            <span>
              <span className="status-dot" />
              {hosted ? '数据保存在私有云端' : '数据保存在此设备'}
            </span>
            <span>
              {page === '配置执行'
                ? '买卖记录独立保存，不计入实际资产'
                : '金额以人民币计 · 快照数据，非实时行情'}
            </span>
          </footer>
        </div>
      </main>
      {tuning && <GlassSettings close={() => toggleGlass(false)} inactive={modal !== null} />}
      {!hidden && toast && (
        <div role="status" className="toast" inert={modal !== null}>
          <Info size={18} />
          {toast}
          <button aria-label="关闭提示" onClick={() => setToast('')}>
            <X size={16} />
          </button>
        </div>
      )}
      {state && modal === 'import' && (
        <ImportModal
          state={state}
          editing={editing}
          close={() => setModal(null)}
          saved={async () => {
            await reload();
            setModal(null);
            setToast('资产记录已保存');
          }}
        />
      )}
      {state && modal === 'flow' && <FlowModal close={() => setModal(null)} action={action} />}{' '}
      {state && modal === 'reserve' && (
        <ReserveModal state={state} close={() => setModal(null)} action={action} />
      )}
    </div>
  );
}
function Empty({ onImport }: { onImport: () => void }) {
  return (
    <div className="welcome">
      <div className="welcome-art">
        <div />
        <div />
        <div />
        <ChartNoAxesCombined size={45} />
      </div>
      <span className="eyebrow">第一期， 从这里开始</span>
      <h2>让资产变化变得清晰。</h2>
      <p>
        继续在 Numbers 维护表格。将截图粘贴到这里，
        <br />
        核对日期和金额后，开始观察你的资本系统。
      </p>
      <button className="primary" onClick={onImport}>
        <ImagePlus size={18} />
        粘贴第一张截图
      </button>
      <div className="welcome-steps">
        <span>01　识别表格</span>
        <ArrowRight size={16} />
        <span>02　核对金额</span>
        <ArrowRight size={16} />
        <span>03　观察变化</span>
      </div>
      <div className="notice">截图只需包含表头、日期和完整的资产行，无需截全历史。</div>
    </div>
  );
}
// On first open a chart can acquire its dimensions before its series mounts.
// Verify the first nonzero layout once. Rebuild only a missing series, without
// changing the user's range or scheduling retries for a one-point history.
function TrendFrame({ count, children }: { count: number; children: React.ReactElement }) {
  const node = useRef<HTMLDivElement>(null);
  const [retry, setRetry] = useState(false);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  function verify(width: number, height: number) {
    cancelAnimationFrame(frame.current);
    if (retry || count < 2 || width <= 0 || height <= 0) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = requestAnimationFrame(() => {
        const chart = node.current;
        if (!chart?.clientWidth || !chart.clientHeight) return;
        const path = chart.querySelector<SVGPathElement>('.recharts-area-curve');
        if (!path?.getAttribute('d') || !path.getBBox().width) setRetry(true);
      });
    });
  }
  return (
    <div className="main-chart" ref={node}>
      <ResponsiveContainer width="100%" height="100%" key={Number(retry)} onResize={verify}>
        {children}
      </ResponsiveContainer>
    </div>
  );
}
function Overview({
  state,
  latest,
  prev,
  v3,
}: {
  v3: boolean;
  state: State;
  latest: Snapshot;
  prev?: Snapshot;
}) {
  const [range, setRange] = useState('ALL'),
    [allHoldings, setAllHoldings] = useState(false),
    [budget, setBudget] = useState(false),
    [long, setLong] = useState(false),
    [selected, setSelected] = useState(['cash_management', 'us_stocks', 'gold']),
    [unit, setUnit] = useState(false);
  const policy = policyAt(state, latest.date);
  const t = total(latest),
    delta = prev ? t - total(prev) : null,
    a = allocation(state, latest, budget),
    exp = expectation(state, latest),
    att = prev ? attribution(state, prev, latest) : null;
  const cut = new Date(latest.date + 'T00:00:00Z');
  if (range === 'YTD') cut.setUTCMonth(0, 1);
  else if (range !== 'ALL') cut.setUTCMonth(cut.getUTCMonth() - Number(range));
  const data = state.snapshots
    .filter((s) => range === 'ALL' || s.date >= cut.toISOString().slice(0, 10))
    .map((s) => {
      const at = allocation(state, s, budget),
        sum = total(s);
      return {
        date: s.date,
        time: Date.parse(s.date + 'T00:00:00Z'),
        total: sum / 1000000,
        ...Object.fromEntries(
          Object.entries(at.sums).map(([g, n]) => [g, sum ? (n / sum) * 100 : 0]),
        ),
        ...Object.fromEntries(
          Object.entries(s.values).map(([id, n]) => [
            id,
            unit ? (sum ? (n / sum) * 100 : 0) : n / 1000000,
          ]),
        ),
      };
    });
  const period = (start: string) => {
    const base = [...state.snapshots].reverse().find((s) => s.date <= start);
    return base ? { delta: t - total(base), date: base.date } : null;
  };
  const month = period(latest.date.slice(0, 7) + '-01'),
    year = period(Number(latest.date.slice(0, 4)) - 1 + '-12-31');
  const comparison = (
    <div className="wealth-meta">
      {delta != null ? (
        <>
          <span className={delta >= 0 ? 'positive' : 'negative'}>
            {delta >= 0 ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />} {signed(delta)}{' '}
            <b>({total(prev!) ? pct(delta / total(prev!)) : '—'})</b>
          </span>
          <span title={prev!.date}>较{v3 ? '上期' : ' ' + prev!.date}</span>
        </>
      ) : (
        <span>首期记录，等待下一次更新</span>
      )}
    </div>
  );
  const orbit = (
    <DataHint
      className="orbit-hint"
      label="资产分布"
      rows={(Object.keys(groups) as Group[]).map(
        (g) =>
          [
            groups[g].name,
            '¥' + yuan(a.sums[g]) + ' · ' + pct(a.sums[g] / Math.max(t, 1)),
          ] as DetailRow,
      )}
      note={budget ? '资本预算口径 · 预留资金按部署目标归类' : '实际持有口径 · 按本期资产余额计算'}
    >
      <AllocationOrbit sums={a.sums} totalValue={t} />
    </DataHint>
  );
  const stats = (
    <div className="summary-stats">
      <Metric
        title="本月资产变化"
        value={month ? signed(month.delta) : '—'}
        note={month ? `基准 ${month.date}` : '缺少期初记录'}
      />
      <Metric
        title="年初至今变化"
        value={year ? signed(year.delta) : '—'}
        note={year ? `基准 ${year.date}` : '缺少年初基准'}
      />
      <Metric
        title="估算投资损益"
        value={att?.pnl != null ? signed(att.pnl) : '待补齐'}
        note={att?.complete ? '较上期 · 已确认现金流' : '需确认区间现金流完整'}
      />
    </div>
  );
  const observations = (
    <section>
      <Section title="本期观察" />
      <div className="insights">
        <Insight
          n="配置"
          title={`进取资产${a.sums.GROWTH < a.targets.GROWTH ? '低于' : '高于'}目标 ${Math.abs(((a.sums.GROWTH - a.targets.GROWTH) / Math.max(t, 1)) * 100).toFixed(2)} 个百分点`}
          text={`与目标金额相差 ${wan(Math.abs(a.sums.GROWTH - a.targets.GROWTH))} 万元。当前展示${budget ? '资本预算' : '实际持有'}口径。`}
        />
        <Insight
          n="敏感度"
          title={`组合每波动 1%，约为 ¥${yuan(t * 0.01, 0)}`}
          text="按当前总资产测算，非波动预测。"
        />
        <Insight
          n="归因"
          title={att?.complete ? '本期现金流已核对' : '资产变化尚不能解释为投资收益'}
          text={
            att?.complete
              ? `收入 ${wan(att.income)} 万，支出 ${wan(att.expense)} 万。估算损益 ${wan(att.pnl!)} 万。`
              : '在资产记录中补充现金流，并确认区间完整后，可查看收益归因。'
          }
        />
      </div>
    </section>
  );
  return (
    <div className={v3 ? 'overview wv-overview' : 'overview'}>
      <section className={v3 ? 'summary wv-summary' : 'summary'}>
        {v3 ? (
          <GameShelf state={state} amount={t} delta={delta} />
        ) : (
          <div className="wealth">
            <GlassLens />
            <div className="label">
              总资产 <span className="tag">CNY</span>
            </div>
            <div className="wealth-number">
              <span>¥</span>
              {yuan(t).split('.')[0]}
              <small>.{yuan(t).split('.')[1]}</small>
            </div>
            {comparison}
          </div>
        )}
        {!v3 && stats}
      </section>
      <div className="analysis-grid">
        <section className="chart-section main-analysis">
          <Section title="总资产趋势" subtitle="万元">
            <div className="segmented">
              <GlassLens capsule />
              {['1', '3', '6', 'YTD', 'ALL'].map((r) => (
                <button
                  aria-pressed={range === r}
                  className={range === r ? 'selected' : ''}
                  onClick={() => setRange(r)}
                  key={r}
                >
                  {Number(r) ? r + 'M' : r}
                </button>
              ))}
            </div>
          </Section>
          <div className="chart-caption">
            <span className="legend-dot" />
            资产总额 <span>单位：万元</span>
          </div>
          <TrendFrame count={data.length}>
            <AreaChart data={data} margin={{ top: 15, right: 20, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="wealth-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={v3 ? '#84eebb' : '#9cf5db'} stopOpacity={0.22} />
                  <stop
                    offset="70%"
                    stopColor={v3 ? '#37bca5' : '#62b7df'}
                    stopOpacity={v3 ? 0.095 : 0.04}
                  />
                  <stop offset="100%" stopColor="#62b7df" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="wealth-stroke" x1="0" y1="1" x2="1" y2="0">
                  <stop offset="0%" stopColor={v3 ? '#72eceb' : '#86a5ff'} />
                  <stop offset="48%" stopColor={v3 ? '#92efd9' : '#79d9ec'} />
                  <stop offset="100%" stopColor={v3 ? '#c3ffc9' : '#d5f6a1'} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#292b30" strokeDasharray="3 5" />
              <XAxis
                hide={v3}
                dataKey="time"
                type="number"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(v) => new Date(v).toISOString().slice(5, 10).replace('-', '/')}
                axisLine={false}
                tickLine={false}
                minTickGap={60}
                tick={{ fill: '#8c909b', fontSize: 'var(--font-caption)' }}
                dy={10}
              />
              <YAxis
                tickCount={v3 ? 7 : 5}
                domain={['auto', 'auto']}
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#8c909b', fontSize: 'var(--font-caption)' }}
                tickFormatter={(v) => Number(v).toFixed(1)}
              />
              <Tooltip
                labelFormatter={(v) => new Date(Number(v)).toISOString().slice(0, 10)}
                contentStyle={tipStyle}
                formatter={(v) => [Number(v).toFixed(2) + ' 万元', '总资产']}
              />
              {/* Draw into the chart SVG directly. The first series must not wait
                    for a separate portal to be registered after the axes mount. */}
              <Area
                zIndex={0}
                isAnimationActive={false}
                type="linear"
                dataKey="total"
                stroke={v3 ? 'url(#wealth-stroke) #92efd9' : 'url(#wealth-stroke) #79d9ec'}
                strokeWidth={2}
                fill="url(#wealth-fill)"
                dot={(props) => {
                  const { cx, cy, index } = props;
                  return index === data.length - 1 || data.length < 3 ? (
                    <g key={index}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r={4}
                        fill="#eaffcf"
                        stroke="#141e1e"
                        strokeWidth={2}
                      />
                    </g>
                  ) : (
                    <g key={index} />
                  );
                }}
                activeDot={{ r: 5, fill: '#eaffcf', stroke: '#141e1e', strokeWidth: 2 }}
              />
            </AreaChart>
          </TrendFrame>
          <div className="chart-foot">
            <span>{data[0]?.date ?? '—'}</span>
            <span>不定期快照 · 连线不代表期间实际走势</span>
            <span>{data.at(-1)?.date ?? '—'}</span>
          </div>
        </section>
        <div className="analysis-side">
          <section className="allocation-instrument">
            <Section
              title="配置与目标"
              subtitle={
                v3 || long
                  ? undefined
                  : `现金目标取 ${pct(policy.cash)} 与 ${wan(policy.cap)} 万元的较小值`
              }
            >
              <Toggle
                budget={budget}
                setBudget={(v) => {
                  setBudget(v);
                  setLong(false);
                }}
                long={long}
                select={() => setLong(true)}
              />
            </Section>
            {long ? (
              <MiniPlan state={state} />
            ) : (
              <>
                {a.invalid && (
                  <div className="notice warning">
                    预留超过来源余额，预算暂显示实际持有。请调整预留。
                  </div>
                )}
                {v3 ? (
                  <div className="wv-split">
                    {orbit}
                    <div className="wv-key">
                      {(Object.keys(groups) as Group[]).map((g) => (
                        <div key={g}>
                          <i style={{ background: groups[g].color }} />
                          <span>
                            {groups[g].name}
                            {g !== 'CASH' && '收益'}
                          </span>
                          <span>{pct(a.sums[g] / Math.max(t, 1))}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  orbit
                )}
                {v3 ? (
                  <details className="wv-targets">
                    <summary>目标与差额</summary>
                    <p>
                      现金目标取 {pct(policy.cash)} 与 {wan(policy.cap)} 万元的较小值
                    </p>
                    <AllocationBars state={state} snapshot={latest} budget={budget} />
                  </details>
                ) : (
                  <AllocationBars state={state} snapshot={latest} budget={budget} />
                )}
                <div className="quiet-note">现金上限释放的目标比例分配给进取资产。</div>
              </>
            )}
          </section>
          {!v3 && observations}
        </div>
      </div>

      {v3 && (
        <>
          {stats}
          <div className="wv-notes">{observations}</div>
        </>
      )}
      <section className="holdings-section">
        <Section
          title="资产明细"
          subtitle={`${state.categories.filter((c) => latest.values[c.id] != null).length} 项`}
        >
          <button
            className="static"
            aria-expanded={allHoldings}
            onClick={() => setAllHoldings(!allHoldings)}
          >
            {allHoldings ? '收起明细' : '查看全部资产'}
          </button>
        </Section>
        <div className="table-scroll">
          <table className="holdings-table">
            <thead>
              <tr>
                <th>资产</th>
                <th>分组</th>
                <th>当前金额</th>
                <th>较上期</th>
                <th>组合占比</th>
              </tr>
            </thead>
            <tbody>
              {state.categories
                .filter((c) => latest.values[c.id] != null)
                .sort((a, b) => latest.values[b.id] - latest.values[a.id])
                .slice(0, allHoldings ? undefined : 6)
                .map((c) => {
                  const value = latest.values[c.id];
                  const previous = prev?.values[c.id];
                  const change = previous == null ? null : value - previous;
                  const weight = t ? value / t : 0;
                  return (
                    <tr key={c.id}>
                      <td>
                        <span className="asset-name">
                          <i style={{ background: assetColor(c.id) }} />
                          {c.name}
                        </span>
                      </td>
                      <td>
                        <span className="group-label">{groups[c.group].name}</span>
                      </td>
                      <td className="number">{yuan(value)}</td>
                      <td
                        className={
                          change == null || change === 0 ? '' : change > 0 ? 'positive' : 'negative'
                        }
                      >
                        {change == null ? '—' : signed(change)}
                      </td>
                      <td>
                        <DataHint
                          className="weight-hint"
                          label={c.name + ' · 组合占比'}
                          rows={[
                            ['当前金额', '¥' + yuan(value)],
                            ['组合占比', pct(weight)],
                            ['较上期', change == null ? '暂无可比记录' : signed(change)],
                          ]}
                          note={latest.date + ' 资产快照'}
                        >
                          <span className="weight-cell">
                            <span className="weight-bar">
                              <i style={{ width: `${weight * 100}%` }} />
                            </span>
                            {pct(weight)}
                          </span>
                        </DataHint>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>
      <div className="history-grid">
        <section className="chart-section">
          <Section
            title="配置历史"
            subtitle={budget ? '按各日期有效预留计算' : '按实际持有金额计算'}
          />
          <div className="legend">
            {Object.entries(groups).map(([id, g]) => (
              <span key={id}>
                <i style={{ background: g.color }} />
                {g.name}
              </span>
            ))}
          </div>
          <div className="medium-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data}>
                <defs>
                  {(Object.keys(groups) as Group[]).map((g) => (
                    <linearGradient key={g} id={`history-${g}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor={groups[g].color} stopOpacity=".55" />
                      <stop offset="1" stopColor={groups[g].color} stopOpacity=".08" />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid vertical={false} stroke="#292b30" />
                <XAxis
                  dataKey="time"
                  type="number"
                  domain={['dataMin', 'dataMax']}
                  tickFormatter={(v) => new Date(v).toISOString().slice(5, 10)}
                  tick={axisTick}
                  minTickGap={60}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={axisTick}
                  tickFormatter={(v) => Number(v).toFixed(0) + '%'}
                />
                <Tooltip
                  labelFormatter={(v) => new Date(Number(v)).toISOString().slice(0, 10)}
                  contentStyle={tipStyle}
                  formatter={(v) => Number(v).toFixed(2) + '%'}
                />
                {(Object.keys(groups) as Group[]).map((g) => (
                  <Area
                    isAnimationActive={false}
                    key={g}
                    name={groups[g].name}
                    type="linear"
                    dataKey={g}
                    stackId="a"
                    stroke={groups[g].color}
                    fill={`url(#history-${g})`}
                    strokeWidth={1.5}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="chart-section">
          <Section title="分项资产趋势">
            <button onClick={() => setUnit(!unit)}>{unit ? '切换金额' : '切换占比'}</button>
          </Section>
          <div className="chips">
            {state.categories.map((c) => (
              <button
                key={c.id}
                aria-pressed={selected.includes(c.id)}
                className={selected.includes(c.id) ? 'selected' : ''}
                onClick={() =>
                  setSelected(
                    selected.includes(c.id)
                      ? selected.filter((id) => id !== c.id)
                      : [...selected, c.id],
                  )
                }
              >
                <span
                  className="asset-swatch"
                  style={{ background: assetColor(c.id) }}
                  aria-hidden="true"
                />
                {c.name}
              </button>
            ))}
          </div>
          <div className="medium-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data}>
                <CartesianGrid stroke="#292b30" vertical={false} />
                <XAxis
                  dataKey="time"
                  type="number"
                  domain={['dataMin', 'dataMax']}
                  tick={axisTick}
                  tickFormatter={(v) => new Date(v).toISOString().slice(5, 10)}
                  minTickGap={60}
                />
                <YAxis tick={axisTick} unit={unit ? '%' : '万'} />
                <Tooltip
                  labelFormatter={(v) => new Date(Number(v)).toISOString().slice(0, 10)}
                  contentStyle={tipStyle}
                  formatter={(v) => Number(v).toFixed(2) + (unit ? '%' : '万元')}
                />
                {selected.map((id) => (
                  <Line
                    isAnimationActive={false}
                    key={id}
                    dataKey={id}
                    name={state.categories.find((c) => c.id === id)?.name}
                    stroke={assetColor(id)}
                    dot={false}
                    strokeWidth={2}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
      <div className="bottom-metrics">
        <Metric
          title="长期期望年收益"
          value={exp != null ? '¥' + yuan(exp) : '待配置'}
          note="长期期望值，不代表未来一年实际收益"
        />
        <Metric
          title="待部署资金"
          value={'¥' + yuan(a.reserved)}
          note="属于现有资产，不额外计入总额"
        />
        <Metric
          title="现金目标"
          value={'¥' + yuan(a.targets.CASH)}
          note={`当前有效目标占比 ${pct(a.targets.CASH / Math.max(t, 1))}`}
        />
      </div>
    </div>
  );
}
const tipStyle = {
  background: 'var(--glass-overlay)',
  border: '1px solid var(--glass-line)',
  borderRadius: 8,
  color: '#edf2ed',
  fontSize: 'var(--font-caption)',
};
const axisTick = { fill: 'var(--muted)', fontSize: 'var(--font-caption)' };
function Metric({ title, value, note }: { title: string; value: string; note: string }) {
  return (
    <div className="metric">
      <div className="label">{title}</div>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}
function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="section-heading">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}
function Toggle({
  budget,
  setBudget,
  long,
  select,
}: {
  long: boolean;
  select: () => void;
  budget: boolean;
  setBudget: (b: boolean) => void;
}) {
  return (
    <div className="segmented">
      <GlassLens capsule />
      <button
        aria-pressed={!long && !budget}
        className={!long && !budget ? 'selected' : ''}
        onClick={() => setBudget(false)}
      >
        当前持有
      </button>
      <button
        aria-pressed={!long && budget}
        className={!long && budget ? 'selected' : ''}
        onClick={() => setBudget(true)}
      >
        资本预算
      </button>
      <button className={long ? 'selected' : ''} aria-pressed={long} onClick={select}>
        资本蓝图
      </button>
    </div>
  );
}
function AllocationOrbit({
  sums,
  totalValue,
}: {
  sums: Record<Group, number>;
  totalValue: number;
}) {
  const id = useId().replaceAll(':', '');
  let offset = 0;
  const circumference = 2 * Math.PI * 68;
  const entries = (Object.keys(groups) as Group[]).map((g) => {
    const ratio = Math.max(0, sums[g]) / Math.max(totalValue, 1);
    const start = offset;
    offset += ratio;
    return { g, ratio, start };
  });
  return (
    <div
      className="allocation-orbit"
      role="img"
      aria-label={entries.map(({ g, ratio }) => `${groups[g].name} ${pct(ratio)}`).join('，')}
    >
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          {entries.map(({ g }) => (
            <linearGradient key={g} id={`${id}-${g}`} x1="0" y1="0" x2="1" y2="1">
              <stop stopColor={groups[g].color} />
              <stop offset="1" stopColor={groups[g].color} stopOpacity=".82" />
            </linearGradient>
          ))}
        </defs>
        <circle cx="100" cy="100" r="68" fill="none" stroke="#293039" strokeWidth="22" />
        {entries.map(({ g, ratio, start }) => (
          <g key={g} transform="rotate(-90 100 100)">
            <circle
              cx="100"
              cy="100"
              r="68"
              fill="none"
              stroke={`url(#${id}-${g})`}
              strokeWidth="22"
              strokeDasharray={`${Math.max(0, ratio * circumference - 2)} ${circumference}`}
              strokeDashoffset={-start * circumference}
            />
          </g>
        ))}
      </svg>
      <div className="orbit-center">
        <span>资产分布</span>
        <strong>
          3<small> 组</small>
        </strong>
      </div>
    </div>
  );
}
function ProgressDial({
  value,
  title,
  rows,
}: {
  value: number | null;
  title: string;
  rows: DetailRow[];
}) {
  const progress = value == null ? 0 : Math.min(1, Math.max(0, value));
  return (
    <DataHint
      className="dial-hint"
      label={title}
      rows={rows}
      note={
        value == null
          ? '补齐相关参数后可计算进度。'
          : value >= 1
            ? '当前已达到该指标的 100% 参考线。长期假设不代表实际收益。'
            : '按当前参数测算，长期假设不代表实际收益。'
      }
    >
      <div className="progress-dial">
        <svg viewBox="0 0 240 170" aria-hidden="true">
          <path className="dial-track" d="M 38.594 155 A 94 94 0 1 1 201.406 155" />
          {progress > 0 && (
            <path
              className="dial-progress"
              d="M 38.594 155 A 94 94 0 1 1 201.406 155"
              pathLength={100}
              strokeDasharray={`${progress * 100} 100`}
            />
          )}
        </svg>
        <strong>{value == null ? '—' : pct(value)}</strong>
        <div className="dial-scale">
          <span>0</span>
          <span>100%</span>
        </div>
      </div>
    </DataHint>
  );
}
function AllocationBars({
  state,
  snapshot,
  budget = false,
}: {
  state: State;
  snapshot: Snapshot;
  budget?: boolean;
}) {
  const { sums, targets } = allocation(state, snapshot, budget),
    t = total(snapshot);
  return (
    <div className="allocation-bars">
      {(Object.keys(groups) as Group[]).map((g) => (
        <div
          className="allocation-row"
          key={g}
          style={{ '--group-color': groups[g].color } as React.CSSProperties}
        >
          <div className="allocation-top">
            <span>
              <i style={{ background: groups[g].color }} />
              {groups[g].name}
              <small>{wan(sums[g])} 万</small>
            </span>
            <b>{pct(sums[g] / Math.max(t, 1))}</b>
          </div>
          <DataHint
            className="allocation-hint"
            label={groups[g].name + ' · 配置进度'}
            rows={[
              ['当前金额', '¥' + yuan(sums[g])],
              ['目标金额', '¥' + yuan(targets[g])],
              [
                '配置偏差',
                sums[g] === targets[g]
                  ? '已达目标'
                  : (sums[g] > targets[g] ? '超配 ¥' : '低配 ¥') +
                    yuan(Math.abs(sums[g] - targets[g])),
              ],
              [
                '占比 / 目标',
                pct(sums[g] / Math.max(t, 1)) + ' / ' + pct(targets[g] / Math.max(t, 1)),
              ],
            ]}
            note={
              budget ? '资本预算口径 · 白色标记为目标占比' : '实际持有口径 · 白色标记为目标占比'
            }
          >
            <span className="track">
              <span style={{ width: pct(sums[g] / Math.max(t, 1)) }} />
              <i style={{ left: pct(targets[g] / Math.max(t, 1)) }} />
            </span>
          </DataHint>
          <div className="allocation-meta">
            <span>目标 {pct(targets[g] / Math.max(t, 1))}</span>
            <span>
              {sums[g] >= targets[g] ? '超配' : '低配'} {wan(Math.abs(sums[g] - targets[g]))} 万
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
function Insight({ n, title, text }: { n: string; title: string; text: string }) {
  return (
    <div className="insight">
      <span>{n}</span>
      <div>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
    </div>
  );
}
type Action = (p: string, d: unknown, m?: string) => Promise<boolean>;
function Records({
  state,
  onEdit,
  action,
  busy,
  onFlow,
}: {
  state: State;
  onEdit: (s: Snapshot) => void;
  action: Action;
  busy: boolean;
  onFlow: () => void;
}) {
  const [query, setQuery] = useState(''),
    [flowTab, setFlowTab] = useState(false),
    [detail, setDetail] = useState<string | null>(null),
    [start, setStart] = useState(state.snapshots.at(-2)?.date ?? ''),
    [end, setEnd] = useState(state.snapshots.at(-1)?.date ?? '');
  const filteredSnapshots = [...state.snapshots]
    .reverse()
    .filter((s) => s.date.includes(query) || s.note.includes(query));
  const a = state.snapshots.find((s) => s.date === start),
    b = state.snapshots.find((s) => s.date === end);
  const att = a && b && start < end ? attribution(state, a, b) : null;
  return (
    <>
      <div className="toolbar">
        <div className="segmented">
          <button
            aria-pressed={!flowTab}
            className={!flowTab ? 'selected' : ''}
            onClick={() => setFlowTab(false)}
          >
            资产快照
          </button>
          <button
            aria-pressed={flowTab}
            className={flowTab ? 'selected' : ''}
            onClick={() => setFlowTab(true)}
          >
            现金流与归因
          </button>
        </div>
        {flowTab ? (
          <button onClick={onFlow}>
            <Plus size={15} />
            记录现金流
          </button>
        ) : (
          <label className="search">
            <Search size={15} />
            <input
              aria-label="搜索日期或备注"
              placeholder="搜索日期或备注"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        )}
      </div>
      {!flowTab && <PlanTrend state={state} />}
      {!flowTab ? (
        <div className="table-scroll records-table">
          <table>
            <thead>
              <tr>
                <th>记录日期</th>
                <th>总资产</th>
                <th>较上期变化</th>
                <th>稳健 / 进取 / 现金</th>
                <th>备注</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {filteredSnapshots.map((s) => {
                const p = state.snapshots[state.snapshots.indexOf(s) - 1],
                  t = total(s),
                  alloc = allocation(state, s);
                return (
                  <React.Fragment key={s.date}>
                    <tr>
                      <td>
                        <button
                          className="text-button"
                          onClick={() => setDetail(detail === s.date ? null : s.date)}
                        >
                          {s.date} <ChevronRight size={13} />
                        </button>
                      </td>
                      <td className="number">¥{yuan(t)}</td>
                      <td className={p && t < total(p) ? 'negative' : 'positive'}>
                        {p ? signed(t - total(p)) : '—'}
                      </td>
                      <td>
                        {Object.values(alloc.sums)
                          .map((n) => pct(n / Math.max(t, 1)))
                          .join(' / ')}
                      </td>
                      <td className="note-cell">{s.note || '—'}</td>
                      <td>
                        <div className="row-actions">
                          <button onClick={() => onEdit(s)}>编辑</button>
                          <button
                            aria-label={`删除 ${s.date}`}
                            disabled={busy}
                            onClick={() => {
                              if (
                                confirm(`删除 ${s.date} 的资产记录？历史修改仍保留在审计备份中。`)
                              )
                                action('delete-snapshot', { date: s.date }, '记录已删除');
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {detail === s.date && (
                      <tr>
                        <td colSpan={6}>
                          <div className="detail-grid">
                            {state.categories.map((c) => (
                              <div key={c.id}>
                                <span>{c.name}</span>
                                <b>
                                  {s.values[c.id] == null ? '未记录' : '¥' + yuan(s.values[c.id])}
                                </b>
                              </div>
                            ))}
                          </div>
                          <div className="snapshot-supplemental">
                            <h4>补充记录（不计入总资产）</h4>
                            <div className="detail-grid">
                              {SUPPLEMENTAL_FIELDS.map((f) => (
                                <div key={f.id}>
                                  <span>{f.label}</span>
                                  <b>
                                    {s.supplemental?.[f.id] == null
                                      ? '未填写'
                                      : f.symbol + yuan(s.supplemental[f.id]!)}
                                  </b>
                                </div>
                              ))}
                            </div>
                          </div>
                          {s.source && (
                            <a target="_blank" href={'/api/attachment/' + s.source}>
                              查看来源截图 ↗
                            </a>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
          <div role="status">
            {!filteredSnapshots.length && (
              <div className="empty">
                {state.snapshots.length ? (
                  <>
                    <p>未找到与“{query}”匹配的记录</p>
                    <button onClick={() => setQuery('')}>清空搜索</button>
                  </>
                ) : (
                  '尚无资产记录，点击右上角录入。'
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <section className="panel">
            <Section
              title="区间收益归因"
              subtitle="区间为（期初日期，期末日期]。收入与支出按资产统计范围计算。"
            />
            <div className="inline-form">
              <label>
                期初
                <select value={start} onChange={(e) => setStart(e.target.value)}>
                  <option value="">选择</option>
                  {state.snapshots.map((s) => (
                    <option key={s.date}>{s.date}</option>
                  ))}
                </select>
              </label>
              <ArrowRight size={16} />
              <label>
                期末
                <select value={end} onChange={(e) => setEnd(e.target.value)}>
                  <option value="">选择</option>
                  {state.snapshots.map((s) => (
                    <option key={s.date}>{s.date}</option>
                  ))}
                </select>
              </label>
              {att && (
                <button
                  disabled={busy || att.complete}
                  onClick={() => {
                    if (confirm('确认这个区间的全部外部收入和支出均已记录？零现金流也需要核实。'))
                      action('reconcile', { start, end });
                  }}
                >
                  {att.complete ? <Check size={15} /> : null}
                  {att.complete ? '已确认完整' : '确认现金流完整'}
                </button>
              )}
            </div>
            {att && (
              <>
                {att.complete && (
                  <Waterfall
                    start={total(a!)}
                    income={att.income}
                    expense={att.expense}
                    pnl={att.pnl!}
                    end={total(b!)}
                  />
                )}
                <div className="flow-equation">
                  {[
                    ['期初资产', total(a!)],
                    ['＋外部收入', att.income],
                    ['−外部支出', att.expense],
                    ['＋估算投资损益', att.pnl],
                    ['＝期末资产', total(b!)],
                  ].map(([title, n]) => (
                    <div key={title as string}>
                      <span>{title}</span>
                      <strong>{n == null ? '待确认' : wan(n as number) + ' 万'}</strong>
                    </div>
                  ))}
                </div>
                <div className="notice">
                  {att.complete
                    ? '这是基于现金流对账的估算损益，可能包含汇率变化等因素。'
                    : '现金流未确认完整，暂不计算投资损益。新增或修改余额、现金流后，需要重新确认。'}
                </div>
              </>
            )}
          </section>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>日期</th>
                  <th>类型</th>
                  <th>金额</th>
                  <th>分类</th>
                  <th>备注</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {[...state.flows]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((f) => (
                    <tr key={f.id}>
                      <td>{f.date}</td>
                      <td>
                        {{ INCOME: '外部收入', EXPENSE: '外部支出', TRANSFER: '内部转账' }[f.type]}
                      </td>
                      <td>{yuan(f.amount)}</td>
                      <td>{f.category}</td>
                      <td>{f.note}</td>
                      <td>
                        <button
                          aria-label="删除现金流"
                          onClick={() => {
                            if (confirm('删除这笔现金流？')) action('delete-flow', { id: f.id });
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {!state.flows.length && (
              <div className="empty">尚未记录现金流，历史资产变化不会自动认定为收益。</div>
            )}
          </div>
        </>
      )}
    </>
  );
}
function Waterfall({
  start,
  income,
  expense,
  pnl,
  end,
}: {
  start: number;
  income: number;
  expense: number;
  pnl: number;
  end: number;
}) {
  const vals = [
    { label: '期初资产', low: 0, high: start, color: '#8db9ad' },
    { label: '外部收入', low: start, high: start + income, color: '#7197ff' },
    { label: '外部支出', low: start + income - expense, high: start + income, color: '#dba99f' },
    {
      label: '估算损益',
      low: Math.min(start + income - expense, end),
      high: Math.max(start + income - expense, end),
      color: pnl >= 0 ? '#7197ff' : '#dba99f',
    },
    { label: '期末资产', low: 0, high: end, color: '#bca1e1' },
  ];
  const max = Math.max(...vals.map((v) => v.high), 1) * 1.12;
  const y = (n: number) => 200 - (n / max) * 170;
  return (
    <svg className="waterfall" viewBox="0 0 700 240" role="img" aria-label="资产变化归因瀑布图">
      <line x1="15" x2="680" y1="200" y2="200" stroke="#3a4738" />
      {vals.map((v, i) => (
        <g key={v.label}>
          <rect
            x={35 + i * 135}
            y={y(v.high)}
            width="85"
            height={Math.max(2, ((v.high - v.low) / max) * 170)}
            rx="3"
            fill={v.color}
            opacity=".75"
          />
          <text
            x={77 + i * 135}
            y="225"
            textAnchor="middle"
            fill="#94a58a"
            fontSize="var(--font-caption)"
          >
            {v.label}
          </text>
          <text
            x={77 + i * 135}
            y={y(v.high) - 9}
            textAnchor="middle"
            fill="#c3d3bb"
            fontSize="var(--font-caption)"
          >
            {wan(i === 0 ? start : i === 1 ? income : i === 2 ? -expense : i === 3 ? pnl : end)} 万
          </text>
        </g>
      ))}
    </svg>
  );
}
function AllocationPage({
  state,
  onReserve,
  action,
}: {
  state: State;
  onReserve: () => void;
  action: Action;
}) {
  const [long, setLong] = useState(false);
  const s = state.snapshots.at(-1);
  if (!s) return <div className="empty">先录入一期资产，开始观察配置。</div>;
  const actual = allocation(state, s),
    budget = allocation(state, s, true);
  const active = new Map<string, Reservation>();
  for (const r of [...state.reservations]
    .filter((r) => r.date <= s.date)
    .sort((a, b) => a.date.localeCompare(b.date)))
    active.set(r.id, r);
  return (
    <>
      <div className="segmented" role="group" aria-label="目标口径">
        {['当前配置', '远期蓝图'].map((name, i) => (
          <button
            key={name}
            aria-pressed={long === !!i}
            className={long === !!i ? 'selected' : ''}
            onClick={() => setLong(!!i)}
          >
            {name}
          </button>
        ))}
      </div>
      {long ? (
        <LongTargets state={state} />
      ) : (
        <div className="two-columns">
          <section className="panel">
            <Section title="当前持有配置" />
            <AllocationBars state={state} snapshot={s} />
          </section>
          <section className="panel">
            <Section title="资本预算配置" subtitle="含待部署资金" />
            {budget.invalid && (
              <div className="notice warning">
                预留超过余额，请更新预留；当前预算图暂按持有口径显示。
              </div>
            )}
            <AllocationBars state={state} snapshot={s} budget />
          </section>
        </div>
      )}
      <section className="panel">
        <Section title="待部署资金">
          <button onClick={onReserve}>
            <Plus size={15} />
            新增预留
          </button>
        </Section>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>生效日期</th>
                <th>来源</th>
                <th>计划投向</th>
                <th>当前预留</th>
                <th>备注</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {[...active.values()]
                .filter((r) => r.amount > 0)
                .map((r) => (
                  <tr key={r.id}>
                    <td>{r.date}</td>
                    <td>{state.categories.find((c) => c.id === r.source)?.name}</td>
                    <td>{state.categories.find((c) => c.id === r.target)?.name}</td>
                    <td>¥{yuan(r.amount)}</td>
                    <td>{r.note}</td>
                    <td>
                      <button
                        onClick={() => {
                          const date = prompt('核销生效日期（请同时更新买入后的资产余额）', s.date);
                          if (!date) return;
                          const amount = prompt(
                            '核销后剩余预留金额（元，全部执行或取消填 0）',
                            '0',
                          );
                          if (amount === null) return;
                          try {
                            action(
                              'reservation',
                              { ...r, date, amount: money(amount) },
                              '预留余额已更新，历史版本保留',
                            );
                          } catch {
                            alert('金额格式无效');
                          }
                        }}
                      >
                        更新剩余预留
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {!actual.reserved && (
          <div className="empty">尚无待部署资金。预留会同时保留来源、投向和生效日期。</div>
        )}
      </section>
      <section className="panel">
        <Section title="分项配置" subtitle="管理分组不等同于精确的底层风险暴露" />
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>资产</th>
                <th>管理分组</th>
                <th>当前金额</th>
                <th>总资产占比</th>
              </tr>
            </thead>
            <tbody>
              {state.categories.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>
                    <span className="group-label" style={{ color: groups[c.group].color }}>
                      {groups[c.group].name}
                    </span>
                  </td>
                  <td>{s.values[c.id] == null ? '未记录' : '¥' + yuan(s.values[c.id])}</td>
                  <td>{pct((s.values[c.id] ?? 0) / Math.max(total(s), 1))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
export function LivingReserve({ state }: { state: State }) {
  const latest = state.snapshots.at(-1);
  if (!latest) return null;
  const { capital, expense, years, estimated } = livingReserve(state, latest);
  return (
    <section className="panel balance-hero living-reserve" aria-label="静态生活储备">
      <div className="balance-value">
        <span>静态生活储备{estimated && ' · 估算'}</span>
        <strong>
          {years == null ? (
            '待配置'
          ) : (
            <>
              {years.toFixed(1)} <small>年</small>
            </>
          )}
        </strong>
      </div>
      <div className="reserve-basis">
        <span>可支配资产（不含公积金）¥{yuan(capital, 0)}</span>{' '}
        <span>÷ 年度生活支出 ¥{yuan(expense, 0)}</span>
        <p>
          {estimated
            ? '尚未配置年支出，暂按 12 万元估算。'
            : expense <= 0
              ? '请将年度生活支出设为大于零的金额。'
              : ''}
          未计收益和通胀，不代表安全退休年限。
        </p>
      </div>
    </section>
  );
}
function Fire({
  state,
  action,
  busy,
  v3,
}: {
  v3: boolean;
  state: State;
  action: Action;
  busy: boolean;
}) {
  const latest = state.snapshots.at(-1),
    [date, setDate] = useState(latest?.date ?? today()),
    [settings, setSettings] = useState<Settings>(settingsAt(state, date) ?? emptySettings());
  const current = latest ? settingsAt(state, latest.date) : undefined;
  const expected = latest ? expectation(state, latest) : null;
  const eligible = latest ? fireEligible(state, latest) : 0;
  const replacement = expected != null && current?.salary ? expected / 12 / current.salary : null;
  const fixed =
    expected != null &&
    current?.salary != null &&
    current?.housing != null &&
    current.salary + current.housing > 0
      ? expected / 12 / (current.salary + current.housing)
      : null;
  const coverageAssets = latest ? total(latest) : 0;
  const coverage = latest ? annualExpenseCoverage(state, latest) : null;
  const update = (key: keyof Settings, v: string) => {
    try {
      setSettings({
        ...settings,
        [key]: v === '' ? null : key === 'withdrawal' ? Number(v) / 100 : money(v),
      });
    } catch {}
  };
  return (
    <>
      <LivingReserve state={state} />
      <div className="notice">
        <Info size={16} />
        长期期望值不是现金到账预测。生活覆盖使用含公积金的总资产与情景提取率，和预期收益分开计算。
      </div>
      <div className="fire-metrics">
        {[
          ['工资替代程度', replacement, '期望月均收益 ÷ 税后月工资'],
          ['固定劳动流入替代', fixed, '期望月均收益 ÷（工资＋公积金）'],
          ['年度生活支出覆盖', coverage, '总资产（含公积金）× 提取率 ÷ 年支出'],
        ].map(([title, value, note], index) => (
          <div key={title as string}>
            <ProgressDial
              value={value as number | null}
              title={title as string}
              rows={[
                ['当前进度', value == null ? '待配置' : pct(value as number)],
                ...(index === 2
                  ? [['资产基数（含公积金）', '¥' + yuan(coverageAssets)] as DetailRow]
                  : []),
                [
                  index === 2 ? '情景年度提取额' : '期望月均收益',
                  (index === 2 ? current?.withdrawal == null : expected == null)
                    ? '待配置'
                    : '¥' +
                      yuan(
                        index === 2
                          ? Math.round(coverageAssets * current!.withdrawal!)
                          : Math.round(expected! / 12),
                      ),
                ],
                [
                  index === 0 ? '税后月工资' : index === 1 ? '工资 + 公积金 / 月' : '年度生活支出',
                  index === 0
                    ? current?.salary == null
                      ? '待配置'
                      : '¥' + yuan(current.salary)
                    : index === 1
                      ? current?.salary == null || current?.housing == null
                        ? '待配置'
                        : '¥' + yuan(current.salary + current.housing)
                      : current?.expense == null
                        ? '待配置'
                        : '¥' + yuan(current.expense),
                ],
                [
                  '距 100% 参考线',
                  value == null
                    ? '待配置'
                    : (value as number) >= 1
                      ? '已达到'
                      : ((1 - (value as number)) * 100).toFixed(2) + ' 个百分点',
                ],
              ]}
            />
            <h3>{title}</h3>
            <p>{note}</p>
          </div>
        ))}
      </div>
      <div className="bottom-metrics">
        <Metric title="可支配投资资产" value={'¥' + yuan(eligible)} note="按下方纳入范围计算" />
        <Metric
          title="长期期望年收益"
          value={expected == null ? '待配置' : '¥' + yuan(expected)}
          note="需为所有有余额资产设置收益假设"
        />
        <Metric
          title="长期期望月均值"
          value={expected == null ? '待配置' : '¥' + yuan(expected / 12)}
          note="不是每月到账收入"
        />
      </div>
      <FirePreview state={state} />
      <section className="panel">
        <Section title="FIRE 参数" subtitle="参数按生效日期保存。历史页面使用当时有效的参数。" />
        <label className="date-field">
          生效日期
          <input
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setSettings(settingsAt(state, e.target.value) ?? emptySettings());
            }}
          />
        </label>
        <div className="form-grid">
          {[
            ['salary', '税后工资 / 月（元）'],
            ['housing', '公积金 / 月（元）'],
            ['bonus', '季度奖金（元）'],
            ['expense', '年度生活支出（元）'],
            ['withdrawal', '情景年提取率（%）'],
          ].map(([key, name]) => (
            <label key={key}>
              {name}
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="待配置"
                value={
                  settings[key as keyof Settings] == null
                    ? ''
                    : Number(settings[key as keyof Settings]) * (key === 'withdrawal' ? 100 : 0.01)
                }
                onChange={(e) => update(key as keyof Settings, e.target.value)}
              />
            </label>
          ))}
        </div>
        <p className="quiet-note">
          奖金单独保存，当前固定劳动流入替代指标不包含奖金。空白表示未配置，不代表零。
        </p>
        <Section title="各类资产长期预期收益" subtitle="当前版本的基准情景；参数不是收益承诺。" />
        <div className="form-grid">
          {state.categories.map((c) => (
            <label key={c.id}>
              {c.name}（年化 %）
              <input
                type="number"
                step="0.1"
                min="-100"
                max="100"
                value={
                  settings.returns[c.id] == null
                    ? ''
                    : Number((settings.returns[c.id]! * 100).toFixed(6))
                }
                placeholder="待配置"
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    returns: {
                      ...settings.returns,
                      [c.id]: e.target.value === '' ? null : Number(e.target.value) / 100,
                    },
                  })
                }
              />
            </label>
          ))}
        </div>
        <button
          className="primary"
          disabled={busy}
          onClick={() => action('settings', { date, value: settings }, '参数版本已保存')}
        >
          保存参数版本
        </button>
      </section>
      <section className="panel">
        <Section
          title="可支配资产范围"
          subtitle="默认排除公积金；可按实际提款与变现限制调整。范围设置用于当前 FIRE 分析。"
        />
        <div className="checks">
          {state.categories.map((c) => (
            <label key={c.id}>
              <input
                type="checkbox"
                checked={c.fire}
                onChange={(e) => action('fire-category', { id: c.id, fire: e.target.checked })}
              />
              {c.name}
            </label>
          ))}
        </div>
      </section>
    </>
  );
}
function DataSettings({
  v3,
  state,
  action,
  busy,
  notify,
}: {
  state: State;
  action: Action;
  busy: boolean;
  notify: (s: string) => void;
  v3: boolean;
}) {
  const hosted = React.useContext(Environment);
  const [date, setDate] = useState(today()),
    [stable, setStable] = useState('52'),
    [cash, setCash] = useState('8'),
    [cap, setCap] = useState('150000'),
    [name, setName] = useState(''),
    [group, setGroup] = useState('GROWTH');
  const restore = useRef<HTMLInputElement>(null);
  return (
    <>
      <section className="panel">
        <Section
          title="数据与备份"
          subtitle={
            hosted
              ? '数据保存在私有云端，每次修改保留历史版本。JSON 导出包含完整记录与历史参数；来源截图保留在原设备。'
              : '数据库与原图保存在此项目的 data 目录，备份包含已保存记录的截图与历史参数。'
          }
        />
        <div className="data-actions">
          <button
            onClick={async () => {
              try {
                const b = await api('backup', {});
                download(b.payload, b.file);
                notify(
                  hosted ? '资产数据备份已开始下载' : '完整备份已保存至 data/backups，并开始下载',
                );
              } catch (e) {
                notify((e as Error).message);
              }
            }}
          >
            <Download size={18} />
            完整备份 / JSON 导出
          </button>
          <a className="button" href="/api/export.csv">
            <FileSpreadsheet size={18} />
            导出资产 CSV
          </a>
          <button onClick={() => restore.current?.click()}>
            <RefreshCw size={18} />
            恢复完整备份
          </button>
          <input
            ref={restore}
            hidden
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const payload = JSON.parse(await f.text());
                if (
                  confirm(
                    `将恢复备份中的 ${payload.state?.snapshots?.length ?? '?'} 期记录，并替换当前数据。恢复前会自动备份当前数据。继续？`,
                  )
                )
                  await action('restore', payload, '备份已恢复');
              } catch {
                notify('无法读取备份 JSON');
              }
              e.target.value = '';
            }}
          />
        </div>
        <div className="notice">
          备份下载后建议另存一份到其他磁盘。同一磁盘上的备份不能防止设备损坏导致的数据丢失。
        </div>
      </section>
      {v3 && <ShelfSettings notify={notify} />}
      <section className="panel">
        <Section
          title="配置目标版本"
          subtitle="现金目标取比例金额和上限中的较小值，剩余目标归进取。"
        />
        <div className="form-grid">
          <label>
            生效日期
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label>
            稳健目标 %
            <input type="number" value={stable} onChange={(e) => setStable(e.target.value)} />
          </label>
          <label>
            现金目标 %<input type="number" value={cash} onChange={(e) => setCash(e.target.value)} />
          </label>
          <label>
            现金上限（元）
            <input value={cap} onChange={(e) => setCap(e.target.value)} />
          </label>
        </div>
        <button
          disabled={busy}
          onClick={() => {
            try {
              action('policy', {
                date,
                stable: Number(stable) / 100,
                cash: Number(cash) / 100,
                cap: money(cap),
              });
            } catch (e) {
              notify((e as Error).message);
            }
          }}
        >
          保存目标版本
        </button>
        <div className="version-list">
          {state.policies.map((p, i) => (
            <div key={i}>
              <span>{p.date === '0001-01-01' ? '初始策略' : p.date + ' 起'}</span>
              <span>
                {`稳健 ${pct(p.stable)} · 现金 min(${pct(p.cash)}, ¥${yuan(p.cap, 0)}) · 剩余进取`}
              </span>
            </div>
          ))}
        </div>
      </section>
      <section className="panel">
        <Section
          title="资产分类"
          subtitle="新增分类后，未来录入需填写该分类；既有历史不补造余额。"
        />
        <div className="inline-form">
          <label>
            分类名称
            <input
              placeholder="例如：其他基金"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            管理分组
            <select value={group} onChange={(e) => setGroup(e.target.value)}>
              {Object.entries(groups).map(([id, g]) => (
                <option value={id} key={id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={async () => {
              if (await action('category', { name, group })) setName('');
            }}
          >
            新增分类
          </button>
        </div>
        <div className="chips">
          {state.categories.map((c) => (
            <span key={c.id}>
              {c.name} · {groups[c.group].name}
            </span>
          ))}
        </div>
      </section>
    </>
  );
}
function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const old = document.activeElement as HTMLElement;
    const focusable = () =>
      Array.from(
        ref.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"],summary',
        ) ?? [],
      ).filter((node) => !node.hidden && node.getClientRects().length > 0);
    (focusable()[0] ?? ref.current)?.focus();
    const listener = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') {
        const nodes = focusable();
        if (!nodes.length) {
          e.preventDefault();
          ref.current?.focus();
          return;
        }
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first ||
            !nodes.includes(document.activeElement as HTMLElement))
        ) {
          e.preventDefault();
          last.focus();
        } else if (
          !e.shiftKey &&
          (document.activeElement === last ||
            !nodes.includes(document.activeElement as HTMLElement))
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', listener);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', listener);
      old?.focus();
    };
  }, []);
  return (
    <div className="modal-backdrop">
      <div
        className={'modal ' + (wide ? 'wide' : '')}
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="modal-heading">
          <div>
            <span className="eyebrow">资产记录 / 核对</span>
            <h2>{title}</h2>
          </div>
          <button aria-label="关闭窗口" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
function ImportModal({
  state,
  editing,
  close,
  saved,
}: {
  state: State;
  editing: Snapshot | null;
  close: () => void;
  saved: () => Promise<void>;
}) {
  const hosted = React.useContext(Environment);
  const cats = state.categories.filter((c) => c.enabled),
    [drafts, setDrafts] = useState<Draft[]>(
      editing
        ? [
            {
              date: editing.date,
              values: Object.fromEntries(
                cats.map((c) => [
                  c.id,
                  editing.values[c.id] == null ? '' : (editing.values[c.id] / 100).toFixed(2),
                ]),
              ),
              reportedTotal:
                editing.reportedTotal == null ? '' : (editing.reportedTotal / 100).toFixed(2),
              source: editing.source,
              supplemental: supplementalDraft(editing.supplemental),
              warnings: [],
            },
          ]
        : [],
    ),
    [index, setIndex] = useState(0),
    [chosen, setChosen] = useState<number[]>([0]),
    [note, setNote] = useState(editing?.note ?? ''),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [checked, setChecked] = useState(false),
    [replace, setReplace] = useState(false),
    [mode, setMode] = useState<'image' | 'csv' | 'manual'>(editing ? 'manual' : 'image'),
    [bulk, setBulk] = useState(false),
    [text, setText] = useState(''),
    [headers, setHeaders] = useState<string[]>([]),
    [mapping, setMapping] = useState<Record<string, string>>({});
  const file = useRef<HTMLInputElement>(null),
    csv = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState('');
  const [ocrProgress, setOcrProgress] = useState('');
  const ocrTask = useRef<AbortController | null>(null);
  const reading = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      ocrTask.current?.abort();
    };
  }, []);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const current = drafts[index];
  const sourceUrl = preview || (current?.source ? '/api/attachment/' + current.source : '');
  const load = async (image: string) => {
    if (!mounted.current) return;
    setOcrProgress('');
    setLoading(true);
    setError('');
    setChecked(false);
    setReplace(false);
    const task = new AbortController();
    ocrTask.current = task;
    try {
      const d = hosted
        ? await recognizeScreenshot(image, cats, task.signal, setOcrProgress)
        : await api('ocr', { image });
      if (task.signal.aborted) return;
      setDrafts(d.drafts);
      setNote(state.snapshots.find((s) => s.date === d.drafts[0]?.date)?.note ?? '');
      setIndex(0);
      setChosen([0]);
      setChecked(false);
    } catch (e) {
      if (task.signal.aborted) return;
      setError((e instanceof Error ? e.message : String(e)) + '；可对照原图手动补齐。');
      const source = (e as Error & { source?: string }).source;
      if (source || hosted) {
        setDrafts([
          {
            date: today(),
            values: Object.fromEntries(cats.map((c) => [c.id, ''])),
            reportedTotal: '',
            warnings: [],
            source,
          },
        ]);
        setIndex(0);
        setChosen([0]);
      }
    } finally {
      reading.current = false;
      if (!task.signal.aborted) setLoading(false);
      ocrTask.current = null;
    }
  };
  const readFile = (f: File) => {
    if (reading.current || loading) return;
    if (!['image/png', 'image/jpeg'].includes(f.type)) {
      setError('请选择 PNG 或 JPEG 图片');
      return;
    }
    if (f.size > 20 * 1024 * 1024) {
      setError('截图不能超过 20 MB，请裁剪后重试');
      return;
    }
    reading.current = true;
    setLoading(true);
    setDrafts([]);
    setNote('');
    setChecked(false);
    setPreview(URL.createObjectURL(f));
    const r = new FileReader();
    r.onerror = () => {
      reading.current = false;
      if (!mounted.current) return;
      setLoading(false);
      setError('图片读取失败，请重新选择');
    };
    r.onload = () => load(r.result as string);
    r.readAsDataURL(f);
  };
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const img = Array.from(e.clipboardData?.items ?? []).find((i) => i.type.startsWith('image/'));
      if (img && !loading && mode === 'image') {
        e.preventDefault();
        const f = img.getAsFile();
        if (f) readFile(f);
      }
    };
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  }, [loading, mode]);
  const change = (patch: Partial<Draft>) => {
    setDrafts(drafts.map((d, i) => (i === index ? { ...d, ...patch } : d)));
    setChecked(false);
  };
  const supplementalFor = (d: Draft) =>
    d.supplemental ??
    supplementalDraft(state.snapshots.find((s) => s.date === d.date)?.supplemental);
  const assess = (d: Draft) => assessDraft({ ...d, supplemental: supplementalFor(d) }, cats);
  const [focusRequest, setFocusRequest] = useState<{ field: string } | null>(null);
  useEffect(() => {
    if (!focusRequest) return;
    document.getElementById(focusRequest.field)?.focus();
  }, [index, focusRequest]);
  const status = current ? assess(current) : null,
    existing = current ? state.snapshots.find((s) => s.date === current.date) : null;
  const duplicates = chosen.some((i) => state.snapshots.some((s) => s.date === drafts[i]?.date));
  const invalidSelected = chosen.find((i) => !drafts[i] || assess(drafts[i]).issues.length > 0);
  const saveHint =
    !drafts.length || !chosen.length
      ? '请先录入并选择要保存的记录'
      : invalidSelected !== undefined
        ? `待修正：${drafts[invalidSelected]?.date || '未填写日期'} · ${drafts[invalidSelected] ? assess(drafts[invalidSelected]).issues[0]?.label : '记录缺失'}`
        : duplicates && !replace
          ? '请先确认替换已有日期的记录'
          : !checked
            ? '请勾选「我已逐项核对」后保存'
            : `已核对，可保存 ${chosen.length} 期记录`;
  const parse = async (t = text, m = mapping) => {
    try {
      const r = await api('parse-csv', { text: t, mapping: m });
      setPreview('');
      setHeaders(r.headers);
      setDrafts(r.drafts);
      setNote(
        r.drafts[0]?.note ?? state.snapshots.find((s) => s.date === r.drafts[0]?.date)?.note ?? '',
      );
      setChosen([0]);
      setIndex(0);
      setChecked(false);
      if (!r.drafts.length) setError('请映射日期与资产列，再重新解析');
      else setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const save = async () => {
    setLoading(true);
    setError('');
    try {
      if (!chosen.length) throw new Error('请选择要保存的记录');
      if (invalidSelected !== undefined) {
        const draft = drafts[invalidSelected];
        setIndex(invalidSelected);
        setFocusRequest(draft ? { field: assess(draft).issues[0].field } : null);
        throw new Error(
          draft ? `${draft.date || '记录'}：${assess(draft).error}` : '记录缺失，请重新选择',
        );
      }
      if (duplicates && !replace) {
        setFocusRequest({ field: 'confirm-replace' });
        throw new Error('请先核对差异并勾选同意替换已有记录');
      }
      if (!checked) {
        setFocusRequest({ field: 'confirm-reviewed' });
        throw new Error('请勾选「我已逐项核对所选日期、金额和合计」');
      }
      const snaps = chosen.map((i) => {
        const d = drafts[i];
        const status = assess(d);
        if (status.error) throw new Error(d.date + '：' + status.error);
        return {
          date: d.date,
          values: Object.fromEntries(
            cats
              .filter((c) => !c.introducedOn || d.date >= c.introducedOn)
              .map((c) => [c.id, money(d.values[c.id])]),
          ),
          note:
            chosen.length === 1
              ? note
              : (d.note ?? state.snapshots.find((s) => s.date === d.date)?.note ?? ''),
          source: d.source,
          supplemental: status.supplemental,
          ...(status.reported !== undefined ? { reportedTotal: status.reported } : {}),
        };
      });
      await api('snapshots', { snapshots: snaps, replace: duplicates && replace });
      await saved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Modal title={editing ? '核对并编辑资产' : '录入资产快照'} close={close} wide>
      <div className="import-body">
        <div className="import-methods segmented">
          <button
            disabled={loading}
            aria-pressed={mode === 'image'}
            className={mode === 'image' ? 'selected' : ''}
            onClick={() => setMode('image')}
          >
            <ImagePlus size={15} />
            截图识别
          </button>
          <button
            disabled={loading}
            aria-pressed={mode === 'csv'}
            className={mode === 'csv' ? 'selected' : ''}
            onClick={() => setMode('csv')}
          >
            <FileSpreadsheet size={15} />
            表格 / CSV
          </button>
          <button
            disabled={loading}
            aria-pressed={mode === 'manual'}
            className={mode === 'manual' ? 'selected' : ''}
            onClick={() => {
              setMode('manual');
              if (drafts.length) return;
              setError('');
              setBulk(false);
              setReplace(false);
              setDrafts([
                {
                  date: today(),
                  values: Object.fromEntries(cats.map((c) => [c.id, ''])),
                  reportedTotal: '',
                  warnings: [],
                },
              ]);
              setChosen([0]);
              setIndex(0);
              setChecked(false);
            }}
          >
            手动填写
          </button>
        </div>
        {hosted && (
          <div className="notice">
            截图在当前浏览器内识别，不上传原图。核对后仅保存数据；原图保留到本次窗口关闭。
          </div>
        )}
        {!editing && mode === 'image' && (
          <div
            className="dropzone"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files[0];
              if (f && !loading) readFile(f);
            }}
          >
            <Upload size={24} />
            <div>
              <strong role="status" aria-live="polite">
                {loading ? ocrProgress || '正在本地识别，请稍候…' : '粘贴截图 ⌘V / Ctrl+V'}
              </strong>
              <p>也可以拖入图片，或点击选择 · PNG / JPEG · 不上传云端</p>
            </div>
            <button disabled={loading} onClick={() => file.current?.click()}>
              选择截图
            </button>
            <input
              hidden
              ref={file}
              type="file"
              accept="image/png,image/jpeg"
              onChange={(e) => {
                if (e.target.files?.[0]) readFile(e.target.files[0]);
                e.target.value = '';
              }}
            />
          </div>
        )}
        {!hosted && !editing && !drafts.length && mode === 'image' && (
          <button
            className="text-button"
            disabled={loading}
            onClick={async () => {
              setLoading(true);
              try {
                const r = await api('reference', {});
                setDrafts(r.drafts);
                setNote(
                  r.drafts[0]?.note ??
                    state.snapshots.find((s) => s.date === r.drafts[0]?.date)?.note ??
                    '',
                );
                setChosen([0]);
                setIndex(0);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setLoading(false);
              }
            }}
          >
            载入你已提供的 Numbers 截图 <ArrowRight size={14} />
          </button>
        )}
        {mode === 'csv' && (
          <div className="csv-input">
            <textarea
              rows={4}
              placeholder="粘贴含表头的 Numbers 表格，或 CSV 文本"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="row-actions">
              <button onClick={() => parse()}>解析表格</button>
              <button onClick={() => csv.current?.click()}>选择 CSV</button>
              <input
                hidden
                type="file"
                ref={csv}
                accept=".csv,.tsv"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    const t = await f.text();
                    setText(t);
                    parse(t);
                  }
                  e.target.value = '';
                }}
              />
            </div>
            {headers.length > 0 && (
              <details>
                <summary>字段映射（列名不一致时调整）</summary>
                <div className="form-grid">
                  {[
                    { id: 'date', name: '日期' },
                    ...cats,
                    { id: 'total_assets', name: '总计' },
                  ].map((c) => (
                    <label key={c.id}>
                      {c.name}
                      <select
                        value={mapping[c.id] ?? ''}
                        onChange={(e) => setMapping({ ...mapping, [c.id]: e.target.value })}
                      >
                        <option value="">自动匹配</option>
                        {headers.map((h, i) => (
                          <option key={i}>{h}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                <button onClick={() => parse()}>按映射重新解析</button>
              </details>
            )}
          </div>
        )}
        {error && (
          <div className="notice warning" role="alert">
            {error}
          </div>
        )}
        {current && (
          <>
            <div className="toolbar">
              <div>
                <strong>
                  {mode === 'manual' ? '待核对' : mode === 'csv' ? '表格包含' : '识别到'}{' '}
                  {drafts.length} 期记录
                </strong>
                <span className="subtle"> · {bulk ? '勾选需要导入的日期' : '单期录入'}</span>
              </div>
              {drafts.length > 1 && (
                <button
                  onClick={() => {
                    setBulk(!bulk);
                    setChosen([index]);
                    setChecked(false);
                  }}
                >
                  {bulk ? '返回单期录入' : '批量导入历史'}
                </button>
              )}
              {drafts.length > 1 && (
                <select
                  aria-label="核对日期"
                  value={index}
                  onChange={(e) => {
                    setIndex(Number(e.target.value));
                    setNote(
                      drafts[Number(e.target.value)]?.note ??
                        state.snapshots.find((s) => s.date === drafts[Number(e.target.value)]?.date)
                          ?.note ??
                        '',
                    );
                    if (!bulk) setChosen([Number(e.target.value)]);
                    setChecked(false);
                  }}
                >
                  {drafts.map((d, i) => (
                    <option key={i} value={i}>
                      {d.date} {assess(d).error ? '· 待修正' : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {drafts.length > 1 && bulk && (
              <div className="date-chips">
                {drafts.map((d, i) => (
                  <label key={i} className={index === i ? 'current' : ''}>
                    <input
                      type="checkbox"
                      checked={chosen.includes(i)}
                      onChange={(e) => {
                        setChosen(
                          e.target.checked ? [...chosen, i] : chosen.filter((v) => v !== i),
                        );
                        setChecked(false);
                        setIndex(i);
                      }}
                    />
                    {d.date}
                    {assess(d).error && <span className="negative"> !</span>}
                  </label>
                ))}
              </div>
            )}
            <div className="review-grid">
              <div className="source-pane">
                {sourceUrl ? (
                  <>
                    <a href={sourceUrl} target="_blank">
                      打开原图放大核对 <ArrowUpRight size={14} />
                    </a>
                    <img src={sourceUrl} alt="本次录入的 Numbers 原始截图" />
                  </>
                ) : (
                  <div className="empty">
                    <FileSpreadsheet size={32} />
                    <p>
                      手动 / 表格录入
                      <br />
                      请对照原始表格核对
                    </p>
                  </div>
                )}
                <div className="notice">
                  只有下方选中的日期会保存。截图未出现的历史记录保持不变。
                </div>
              </div>
              <div className="review-values">
                <label>
                  记录日期
                  <input
                    id="record-date"
                    type="date"
                    aria-invalid={
                      status?.issues.some((v) => v.field === 'record-date') || undefined
                    }
                    aria-describedby={
                      status?.issues.some((v) => v.field === 'record-date')
                        ? 'draft-issues'
                        : undefined
                    }
                    value={current.date}
                    disabled={!!editing}
                    onChange={(e) => change({ date: e.target.value })}
                  />
                </label>
                <div className="review-table-head">
                  <span>资产分类</span>
                  <span>金额（人民币元）</span>
                  <span>{existing ? '原记录' : '较上期'}</span>
                </div>
                {cats
                  .filter((c) => !c.introducedOn || current.date >= c.introducedOn)
                  .map((c) => {
                    const old =
                      existing ?? [...state.snapshots].reverse().find((s) => s.date < current.date);
                    const value = current.values[c.id] ?? '';
                    let delta: number | null = null;
                    try {
                      if (old?.values[c.id] != null) delta = money(value) - old.values[c.id];
                    } catch {}
                    return (
                      <div className="review-row" key={c.id}>
                        <label htmlFor={'amount-' + c.id}>
                          {c.name}
                          {current.warnings.some((w) => w.startsWith(c.name)) && (
                            <span className="warning-dot" title="此项识别不确定，请对照原图">
                              ●
                            </span>
                          )}
                        </label>
                        <input
                          id={'amount-' + c.id}
                          aria-invalid={
                            status?.issues.some((v) => v.field === 'amount-' + c.id) || undefined
                          }
                          aria-describedby={
                            status?.issues.some((v) => v.field === 'amount-' + c.id)
                              ? 'draft-issues'
                              : undefined
                          }
                          inputMode="decimal"
                          placeholder="需填写"
                          value={value}
                          onChange={(e) =>
                            change({ values: { ...current.values, [c.id]: e.target.value } })
                          }
                        />
                        <small className={delta !== null && delta < 0 ? 'negative' : ''}>
                          {existing && old?.values[c.id] != null
                            ? yuan(old.values[c.id])
                            : delta == null
                              ? '—'
                              : signed(delta)}
                        </small>
                      </div>
                    );
                  })}
                <div className="review-row total-row">
                  <span>
                    {status?.complete
                      ? '分项合计'
                      : `已填有效金额小计（${status?.validAmounts ?? 0}/${status?.amountCount ?? 0} 项）`}
                  </span>
                  <strong>{status?.sum == null ? '—' : '¥' + yuan(status.sum)}</strong>
                  <span />
                </div>
                <label>
                  截图 / 原表总计（用于校验）
                  <input
                    inputMode="decimal"
                    id="reported-total"
                    aria-invalid={
                      status?.issues.some((v) => v.field === 'reported-total') || undefined
                    }
                    aria-describedby={
                      status?.issues.some((v) => v.field === 'reported-total')
                        ? 'draft-issues'
                        : undefined
                    }
                    placeholder="可留空，核对分项合计后勾选确认"
                    value={current.reportedTotal}
                    onChange={(e) => change({ reportedTotal: e.target.value })}
                  />
                </label>
                <section className="snapshot-supplemental" aria-label="补充记录（不计入总资产）">
                  <h4>补充记录（不计入总资产）</h4>
                  <p className="sub">以下两项选填，仅作明细或原币金额记录，不重复计入总资产。</p>
                  <div className="execution-form">
                    {SUPPLEMENTAL_FIELDS.map((f) => (
                      <label key={f.id} htmlFor={'supplemental-' + f.id}>
                        {f.label}
                        {f.currency === 'CNY' ? '（人民币元，选填）' : '（选填）'}
                        <input
                          id={'supplemental-' + f.id}
                          inputMode="decimal"
                          placeholder="可留空"
                          value={supplementalFor(current)[f.id] ?? ''}
                          aria-invalid={
                            status?.issues.some((v) => v.field === 'supplemental-' + f.id) ||
                            undefined
                          }
                          aria-describedby={
                            status?.issues.some((v) => v.field === 'supplemental-' + f.id)
                              ? 'draft-issues'
                              : undefined
                          }
                          onChange={(e) =>
                            change({
                              supplemental: { ...supplementalFor(current), [f.id]: e.target.value },
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                </section>
                {status?.error ? (
                  <div id="draft-issues" className="notice warning draft-issues">
                    <strong>有 {status.issues.length} 项需要修正，点击可定位</strong>
                    {status.issues.map((issue) => (
                      <button
                        type="button"
                        className="text-button"
                        key={issue.field + issue.message}
                        onClick={() => document.getElementById(issue.field)?.focus()}
                      >
                        {issue.label}：{issue.message}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="notice success">
                    <Check size={15} />
                    {status?.reported === undefined
                      ? '请人工核对分项合计（未提供原表总计）'
                      : '分项合计与原表总计一致'}
                  </div>
                )}
                {current.warnings.length > 0 && (
                  <details className="ocr-warnings">
                    <summary>{current.warnings.length} 项识别提示，需人工核对</summary>
                    {current.warnings.map((w, i) => (
                      <p key={i}>{w}</p>
                    ))}
                  </details>
                )}
              </div>
            </div>
            {chosen.length === 1 && (
              <label>
                本期备注
                <textarea
                  rows={2}
                  placeholder="记录本期操作、观察或重要事件"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
            )}
            {duplicates && (
              <label className="confirm-check">
                <input
                  type="checkbox"
                  id="confirm-replace"
                  checked={replace}
                  onChange={(e) => setReplace(e.target.checked)}
                />
                所选日期已有记录，我已核对差异并同意替换对应日期
              </label>
            )}
            <label className="confirm-check">
              <input
                type="checkbox"
                id="confirm-reviewed"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
              />
              我已逐项核对所选 {chosen.length} 期的日期、金额和合计
            </label>
          </>
        )}
      </div>
      <p id="import-save-hint" className="import-save-hint" aria-live="polite">
        {saveHint}
      </p>
      <div className="modal-footer">
        <span>
          <ShieldCheck size={15} />
          {hosted ? '保存至私有云端' : '仅存储在本机'}
        </span>
        <div>
          <button disabled={loading} onClick={close}>
            取消
          </button>
          <button
            className="primary"
            disabled={loading || !chosen.length || !drafts.length}
            aria-describedby="import-save-hint"
            onClick={save}
          >
            {loading
              ? '处理中…'
              : `确认保存${chosen.length > 1 ? ' ' + chosen.length + ' 期' : ''}`}
            <Check size={15} />
          </button>
        </div>
      </div>
    </Modal>
  );
}
function FlowModal({ close, action }: { close: () => void; action: Action }) {
  const [date, setDate] = useState(today()),
    [type, setType] = useState('INCOME'),
    [amount, setAmount] = useState(''),
    [category, setCategory] = useState('工资'),
    [note, setNote] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <Modal title="记录现金流" close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            if (await action('flow', { date, type, amount: money(amount), category, note }))
              close();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="form-grid">
          <label>
            日期
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label>
            类型
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="INCOME">外部收入</option>
              <option value="EXPENSE">外部支出</option>
              <option value="TRANSFER">内部转账</option>
            </select>
          </label>
          <label>
            金额（元）
            <input
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              inputMode="decimal"
            />
          </label>
          <label>
            分类
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {[
                '工资',
                '奖金',
                '公积金缴存',
                'RSU 归属',
                '生活支出',
                '大额消费',
                '账户间转移',
                '其他',
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          备注
          <textarea value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="notice">
          纳入统计的账户之间转账不影响投资损益。信用卡消费和还款请避免重复记录。
        </div>
        {error && <div className="notice warning">{error}</div>}
        <div className="modal-footer">
          <span />
          <button className="primary" disabled={busy}>
            保存现金流
          </button>
        </div>
      </form>
    </Modal>
  );
}
function ReserveModal({
  state,
  close,
  action,
}: {
  state: State;
  close: () => void;
  action: Action;
}) {
  const [date, setDate] = useState(state.snapshots.at(-1)?.date ?? today()),
    [source, setSource] = useState(state.categories.find((c) => c.group === 'CASH')?.id ?? ''),
    [target, setTarget] = useState('sp500_fund'),
    [amount, setAmount] = useState(''),
    [note, setNote] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <Modal title="新增待部署资金" close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            if (await action('reservation', { date, source, target, amount: money(amount), note }))
              close();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="form-grid">
          <label>
            生效日期
            <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label>
            预留金额（元）
            <input required value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label>
            来源
            <select value={source} onChange={(e) => setSource(e.target.value)}>
              {state.categories
                .filter((c) => c.group === 'CASH')
                .map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            计划投向
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              {state.categories
                .filter((c) => c.group === 'GROWTH')
                .map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <label>
          计划备注
          <textarea value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="notice">
          预留仍属于实际现金。买入后请更新资产余额，并在配置页面更新剩余预留。
        </div>
        {error && <div className="notice warning">{error}</div>}
        <div className="modal-footer">
          <span />
          <button className="primary" disabled={busy}>
            保存预留
          </button>
        </div>
      </form>
    </Modal>
  );
}
