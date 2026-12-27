import { revise } from '../src/capitalPlan.ts';
import { validatePlan } from '../src/wealth.ts';
import { allocation, validateSnapshot, validDate, type State } from '../src/domain.ts';
import {
  validateFlow,
  validatePolicy,
  validateReservation,
  validateSettings,
} from './validation.ts';

/** Pure state transitions for the hosted persistence adapter; no filesystem or credentials. */
export function mutate(
  current: State,
  operation: string,
  b: any,
  project?: (s: State, snap: State['snapshots'][number]) => void,
): State {
  const state = structuredClone(current);
  switch (operation) {
    case 'blueprint':
      if (b.kind) {
        state.blueprints = revise(state, b);
        break;
      }
      if (state.blueprints) throw Error('请刷新后在资本蓝图编辑');
      validatePlan(b);
      state.blueprint = { ...b };
      break;
    case 'snapshots': {
      if (!Array.isArray(b.snapshots) || !b.snapshots.length) throw Error('缺少资产记录');
      const dates = new Set<string>();
      for (const s of b.snapshots) {
        validateSnapshot(s, state.categories);
        if (dates.has(s.date)) throw Error('本次导入包含重复日期');
        dates.add(s.date);
        if (state.snapshots.some((v) => v.date === s.date) && b.replace !== true)
          throw Error('日期已存在，请确认覆盖差异');
      }
      const snapshots = b.snapshots.map((s: State['snapshots'][number]) => {
        const previous = state.snapshots.find((v) => v.date === s.date);
        return s.supplemental === undefined && previous?.supplemental !== undefined
          ? { ...s, supplemental: previous.supplemental }
          : s;
      });
      state.snapshots = [...state.snapshots.filter((s) => !dates.has(s.date)), ...snapshots].sort(
        (a, b) => a.date.localeCompare(b.date),
      );
      state.reconciliations = [];
      break;
    }
    case 'delete-snapshot':
      if (!validDate(b.date)) throw Error('日期无效');
      state.snapshots = state.snapshots.filter((s) => s.date !== b.date);
      state.reconciliations = [];
      break;
    case 'flow': {
      const f = { ...b, id: crypto.randomUUID() };
      validateFlow(f);
      state.flows.push(f);
      state.reconciliations = [];
      break;
    }
    case 'delete-flow':
      state.flows = state.flows.filter((f) => f.id !== b.id);
      state.reconciliations = [];
      break;
    case 'reconcile':
      if (
        !state.snapshots.some((s) => s.date === b.start) ||
        !state.snapshots.some((s) => s.date === b.end) ||
        b.start >= b.end
      )
        throw Error('区间无效');
      state.reconciliations = [
        ...state.reconciliations.filter((r) => r.start !== b.start || r.end !== b.end),
        { start: b.start, end: b.end },
      ];
      break;
    case 'reservation': {
      const r = {
        date: b.date,
        source: b.source,
        target: b.target,
        amount: b.amount,
        note: String(b.note ?? ''),
        expires: b.expires || undefined,
        id: b.id || crypto.randomUUID(),
        recordedAt: new Date().toISOString(),
        sequence: state.reservations.length,
      };
      const old = state.reservations.find((x) => x.id === r.id);
      if (old && (old.source !== r.source || old.target !== r.target))
        throw Error('已有预留不能更换来源或标的');
      validateReservation(r, state);
      state.reservations = [...state.reservations, r].sort((a, b) => a.date.localeCompare(b.date));
      const latest = state.snapshots.filter((s) => s.date <= r.date).at(-1);
      if (!latest) throw Error('请先保存该日期或之前的资产记录');
      if (
        [...state.snapshots.filter((s) => s.date >= r.date), latest].some((s) => {
          project?.(state, s);
          return allocation(state, project ? s : { ...s, date: s === latest ? r.date : s.date })
            .invalid;
        })
      )
        throw Error('预留金额超过对应日期的来源余额');
      break;
    }
    case 'settings':
      validateSettings(b, state);
      state.settings = [...state.settings.filter((v) => v.date !== b.date), b].sort((a, b) =>
        a.date.localeCompare(b.date),
      );
      break;
    case 'policy':
      validatePolicy(b);
      state.policies = [...state.policies.filter((v) => v.date !== b.date), b].sort((a, b) =>
        a.date.localeCompare(b.date),
      );
      break;
    case 'category': {
      const name = String(b.name ?? '').trim();
      if (!name || name.length > 50 || !['STABLE', 'GROWTH', 'CASH'].includes(b.group))
        throw Error('分类无效');
      state.categories.push({
        id: `asset_${crypto.randomUUID().slice(0, 8)}`,
        name,
        group: b.group,
        enabled: true,
        fire: true,
        introducedOn: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' }),
      });
      break;
    }
    case 'fire-category': {
      const c = state.categories.find((c) => c.id === b.id);
      if (!c) throw Error('分类不存在');
      c.fire = !!b.fire;
      break;
    }
    default:
      throw Error('接口不存在');
  }
  return state;
}
