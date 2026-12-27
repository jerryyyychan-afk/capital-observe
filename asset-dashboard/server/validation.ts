import { validDate, type State } from '../src/domain.ts';
const cents = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
export function validateFlow(f: any) {
  if (
    !validDate(f.date) ||
    !cents(f.amount) ||
    !['INCOME', 'EXPENSE', 'TRANSFER'].includes(f.type) ||
    typeof f.category !== 'string'
  )
    throw new Error('现金流记录无效');
}
export function validatePolicy(p: any) {
  if (
    !validDate(p.date) ||
    !Number.isFinite(p.stable) ||
    !Number.isFinite(p.cash) ||
    p.stable < 0 ||
    p.cash < 0 ||
    p.stable + p.cash > 1 ||
    !cents(p.cap)
  )
    throw new Error('目标比例或现金上限无效');
}
export function validateReservation(r: any, s: State) {
  if (
    !validDate(r.date) ||
    !cents(r.amount) ||
    !s.categories.some((c) => c.id === r.source && c.group === 'CASH') ||
    (r.expires != null && (!validDate(r.expires) || r.expires < r.date)) ||
    (!['us_broad', 'csi300_cny', 'gold'].includes(r.target) &&
      !s.categories.some((c) => c.id === r.target && c.group === 'GROWTH'))
  )
    throw new Error('预留记录无效：来源需为现金，请检查目标及到期日');
}
export function validateSettings(v: any, s: State) {
  if (!validDate(v.date) || !v.value?.returns) throw new Error('设置无效');
  for (const k of ['salary', 'housing', 'bonus', 'expense'])
    if (v.value[k] != null && !cents(v.value[k])) throw new Error('设置金额无效');
  if (
    v.value.withdrawal != null &&
    (!Number.isFinite(v.value.withdrawal) || v.value.withdrawal <= 0 || v.value.withdrawal > 1)
  )
    throw new Error('提取率需大于 0 且不超过 100%');
  for (const [id, n] of Object.entries(v.value.returns))
    if (
      !s.categories.some((c) => c.id === id) ||
      (n != null && (typeof n !== 'number' || !Number.isFinite(n) || n < -1 || n > 1))
    )
      throw new Error('预期收益率无效');
}
