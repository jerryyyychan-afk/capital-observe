import {
  money,
  validDate,
  SUPPLEMENTAL_FIELDS,
  parseSupplemental,
  type Category,
} from './domain.ts';
import type { Draft } from '../server/import.ts';
export type DraftIssue = { field: string; label: string; message: string };
/** Validate each field independently; an invalid field must never zero valid balances. */
export function assessDraft(d: Draft, categories: Category[]) {
  const issues: DraftIssue[] = [];
  const dateValid = validDate(d.date);
  if (!dateValid)
    issues.push({
      field: 'record-date',
      label: '记录日期',
      message: d.date ? '请选择有效日期' : '请选择记录日期',
    });
  let sum = 0,
    validAmounts = 0;
  const active = categories.filter(
    (c) => c.enabled && (!dateValid || !c.introducedOn || d.date >= c.introducedOn),
  );
  for (const c of active) {
    const value = d.values[c.id];
    try {
      sum += money(value);
      validAmounts++;
    } catch (e) {
      issues.push({
        field: 'amount-' + c.id,
        label: c.name,
        message: String(value ?? '').trim() ? (e as Error).message : '请填写余额；没有持仓请填 0',
      });
    }
  }
  const complete = validAmounts === active.length && Number.isSafeInteger(sum);
  if (!Number.isSafeInteger(sum))
    issues.push({ field: 'record-date', label: '分项合计', message: '合计金额超出可保存范围' });
  let reported: number | undefined;
  for (const field of SUPPLEMENTAL_FIELDS) {
    const value = d.supplemental?.[field.id];
    if (!String(value ?? '').trim()) continue;
    try {
      money(value);
    } catch (e) {
      issues.push({
        field: 'supplemental-' + field.id,
        label: field.label,
        message: (e as Error).message,
      });
    }
  }
  if (String(d.reportedTotal ?? '').trim()) {
    try {
      reported = money(d.reportedTotal);
    } catch (e) {
      issues.push({ field: 'reported-total', label: '原表总计', message: (e as Error).message });
    }
  }
  if (complete && reported !== undefined && sum !== reported)
    issues.push({
      field: 'reported-total',
      label: '原表总计',
      message: `与分项合计相差 ¥${((sum - reported) / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}，请核对分项或总计`,
    });
  return {
    sum: Number.isSafeInteger(sum) ? sum : null,
    reported,
    complete,
    validAmounts,
    amountCount: active.length,
    issues,
    error: issues.map((v) => `${v.label}：${v.message}`).join('；'),
    supplemental: issues.some((i) => i.field.startsWith('supplemental-'))
      ? undefined
      : parseSupplemental(d.supplemental),
  };
}
