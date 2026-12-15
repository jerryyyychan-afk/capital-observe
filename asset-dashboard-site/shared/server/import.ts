import {
  money,
  validDate,
  parseSupplemental,
  type SupplementalKey,
  type Category,
  type Snapshot,
} from '../src/domain.ts';
export type Box = { text: string; x: number; y: number; w: number; h: number; confidence: number };
export type Draft = {
  date: string;
  values: Record<string, string>;
  reportedTotal: string;
  warnings: string[];
  source?: string;
  note?: string;
  supplemental?: Partial<Record<SupplementalKey, string>>;
};
const aliases: Record<string, string[]> = {
  cash_management: ['现金理财'],
  pure_bond: ['纯债'],
  mixed_bond: ['混债'],
  gold: ['黄金'],
  housing_fund: ['公积金'],
  us_stocks: ['美股'],
  alibaba_rsu: ['阿里'],
  sector_funds: ['板块'],
  nasdaq_fund: ['纳斯', '纳指'],
  sp500_fund: ['标普'],
  dividend_fund: ['中证红利', '红利'],
  bank: ['活期'],
  hk_bank: ['港卡'],
  wallet: ['余额宝', '余额室', '零钱通'],
};
export function parseOCR(boxes: Box[], categories: Category[]): Draft[] {
  const dates = boxes
    .map((b) => ({ b, m: b.text.match(/(20\d{2})[\/.-](\d{1,2})[\/.-](\d{1,2})/) }))
    .filter((v) => v.m);
  if (!dates.length) throw new Error('没有识别到日期，请保留完整日期列或使用手动录入');
  const firstY = Math.min(...dates.map((d) => d.b.y));
  const headers = categories.map((c) => ({
    c,
    b: boxes.find(
      (b) =>
        b.y < firstY &&
        !(c.id === 'us_stocks' && /美元|USD|US\$/i.test(b.text)) &&
        (aliases[c.id] ?? [c.name]).some((a) =>
          b.text.replace(/\s/g, '').includes(a.replace(/\s/g, '')),
        ),
    ),
  }));
  const missing = headers.filter((h) => !h.b).map((h) => h.c.name);
  const totalHeader = boxes.find((b) => b.y < firstY && b.text.trim() === '总计');
  return dates
    .map(({ b, m }) => {
      const date = `${m![1]}-${m![2].padStart(2, '0')}-${m![3].padStart(2, '0')}`;
      const row = boxes
        .filter((v) => Math.abs(v.y - b.y) < Math.max(b.h * 0.48, 0.003))
        .sort((a, b) => a.x - b.x);
      const values: Record<string, string> = {};
      const warnings = missing.map((n) => `未识别到表头：${n}`);
      const cells: { x: number; text: string; confidence: number }[] = [];
      for (const v of row) {
        let parts = v.text.replace(/20\d{2}[\/.-]\d{1,2}[\/.-]\d{1,2}/, '').trim();
        if (/^\d{1,3}(?:[.,，]\d{3})+[.,，]\d{1,2}$/.test(parts) && parts.includes('.')) {
          const normalized = parts.replace(/[.,，](?=\d{3}(?:[.,，]|$))/g, '');
          if (normalized !== parts) {
            if (parts.split('.').length > 2)
              warnings.push(`金额标点已规范化：${parts} → ${normalized}，请核对`);
            parts = normalized;
          }
        }
        const nums = parts.match(/\d[\d,，]*(?:\.\d+)?/g) ?? [];
        if (nums.length === 1)
          cells.push({
            x: v === b ? v.x + v.w * 0.3 : v.x,
            text: nums[0],
            confidence: v.confidence,
          });
        else if (nums.length > 1) warnings.push(`一格识别出多个数字，请人工核对：${parts}`);
      }
      for (const { c, b: head } of headers) {
        if (!head) {
          values[c.id] = '';
          continue;
        }
        const ordered = [
          ...headers.filter((h) => h.b).map((h) => ({ id: h.c.id, x: h.b!.x })),
          ...(totalHeader ? [{ id: 'total', x: totalHeader.x }] : []),
        ];
        const cell = cells.filter(
          (v) =>
            ordered.reduce((a, h) => (Math.abs(h.x - v.x) < Math.abs(a.x - v.x) ? h : a)).id ===
            c.id,
        );
        if (cell.length === 1) {
          values[c.id] = cell[0].text.replace(/[,，]/g, '');
          if (cell[0].confidence < 0.8) warnings.push(`${c.name}：识别置信度较低，请核对`);
        } else {
          values[c.id] = '';
          warnings.push(`${c.name}：未能唯一识别金额`);
        }
      }
      const totalCell = totalHeader
        ? cells.find((v) => Math.abs(v.x - totalHeader.x) < 0.035)
        : undefined;
      return { date, values, reportedTotal: totalCell?.text.replace(/[,，]/g, '') ?? '', warnings };
    })
    .filter((d) => validDate(d.date))
    .sort((a, b) => b.date.localeCompare(a.date));
}
export function parseCSV(
  text: string,
  categories: Category[],
  mapping?: Record<string, string>,
): { headers: string[]; drafts: Draft[] } {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = '',
    quoted = false;
  const delim = text.split('\n')[0].includes('\t') ? '\t' : ',';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === delim && !quoted) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' && !quoted) {
      row.push(cell.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (quoted) throw new Error('CSV 引号未闭合');
  if (cell || row.length) {
    row.push(cell.replace(/\r$/, ''));
    rows.push(row);
  }
  const headers = (rows.shift() ?? []).map((h) => h.replace(/^\uFEFF/, '').trim());
  const index = (id: string, names: string[]) =>
    headers.findIndex(
      (h) =>
        !(id === 'us_stocks' && /美元|USD|US\$/i.test(h)) &&
        (mapping?.[id] ? h === mapping[id] : [id, ...names].includes(h)),
    );
  const di = index('date', ['日期']);
  if (di < 0) return { headers, drafts: [] };
  const drafts = rows
    .filter((r) => r.some(Boolean))
    .map((r) => {
      const parts = r[di]?.trim().split(/[\/.-]/);
      const date =
        parts?.length === 3
          ? `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`
          : '';
      const values: Record<string, string> = {};
      for (const c of categories)
        values[c.id] =
          r[index(c.id, [c.name, ...(c.id === 'us_stocks' ? ['美股', '美股（人民币）'] : [])])] ??
          '';
      return {
        date,
        values,
        note: r[index('note', ['备注'])] ?? '',
        reportedTotal: r[index('total_assets', ['总计', '总资产'])] ?? '',
        warnings: validDate(date) ? [] : ['日期无效'],
      };
    });
  return { headers, drafts };
}
export function draftSnapshot(d: Draft): Snapshot {
  return {
    date: d.date,
    values: Object.fromEntries(Object.entries(d.values).map(([k, v]) => [k, money(v)])),
    note: '',
    source: d.source,
    ...(d.supplemental === undefined ? {} : { supplemental: parseSupplemental(d.supplemental) }),
    ...(d.reportedTotal ? { reportedTotal: money(d.reportedTotal) } : {}),
  };
}
