import { validDate } from './domain.ts';

// Official State Council annual notices. Keep ranges inclusive and never infer
// an unpublished year's holidays from weekdays or a lunar-date calculation.
export const CHINA_CALENDARS: Record<
  number,
  {
    source: string;
    holidays: readonly (readonly [string, string])[];
    workdays: readonly string[];
  }
> = {
  2025: {
    source: 'https://www.forestry.gov.cn/c/www/szxx/594663.jhtml',
    holidays: [
      ['01-01', '01-01'],
      ['01-28', '02-04'],
      ['04-04', '04-06'],
      ['05-01', '05-05'],
      ['05-31', '06-02'],
      ['10-01', '10-08'],
    ],
    workdays: ['01-26', '02-08', '04-27', '09-28', '10-11'],
  },
  2026: {
    source: 'https://www.xinhuanet.com/politics/20251104/88bcffd88ae249e58c699b8772548e3d/c.html',
    holidays: [
      ['01-01', '01-03'],
      ['02-15', '02-23'],
      ['04-04', '04-06'],
      ['05-01', '05-05'],
      ['06-19', '06-21'],
      ['09-25', '09-27'],
      ['10-01', '10-07'],
    ],
    workdays: ['01-04', '02-14', '02-28', '05-09', '09-20', '10-10'],
  },
  2027: {
    source: 'https://chinajob.mohrss.gov.cn/h5/c/2026-11-09/635850.shtml',
    holidays: [
      ['01-01', '01-03'],
      ['02-05', '02-13'],
      ['04-03', '04-05'],
      ['05-01', '05-05'],
      ['06-09', '06-09'],
      ['09-15', '09-15'],
      ['10-01', '10-07'],
    ],
    workdays: ['01-31', '02-14', '05-08', '09-26', '10-09'],
  },
};

export const CHINA_CALENDAR_YEARS = Object.keys(CHINA_CALENDARS).map(Number).sort();
export const CHINA_CALENDAR_THROUGH = `${CHINA_CALENDAR_YEARS.at(-1)}-12-31`;
export type ChinaDay = 'workday' | 'makeup' | 'holiday' | 'weekend' | 'unknown';

export function chinaDay(day: string): ChinaDay {
  if (!validDate(day)) return 'unknown';
  const year = CHINA_CALENDARS[Number(day.slice(0, 4))];
  if (!year) return 'unknown';
  const md = day.slice(5);
  if (year.holidays.some(([from, to]) => md >= from && md <= to)) return 'holiday';
  if (year.workdays.includes(md)) return 'makeup';
  return [0, 6].includes(new Date(day + 'T12:00:00Z').getUTCDay()) ? 'weekend' : 'workday';
}

export function chinaWorkday(day: string, includeMakeup = true) {
  const kind = chinaDay(day);
  return kind === 'workday' || (includeMakeup && kind === 'makeup');
}

export const PLAN_FREQUENCIES: Record<string, string> = {
  weekdays: '国内工作日（含调休）',
  trading: '周一至周五（节假日跳过）',
  daily: '每天（含节假日）',
  weekly: '每周（休息日跳过）',
  monthly: '每月（休息日跳过）',
};

export function planFrequencyHint(frequency: string) {
  if (frequency === 'daily') return '每天记账，包括周末和节假日。';
  if (frequency === 'trading')
    return '跳过国内节假日和所有周末，调休上班的周末也不记账；不代表境外市场或具体产品交易日。';
  if (frequency === 'weekly')
    return '每周按开始日期的星期安排，遇国内休息日跳过，不顺延、不累计补扣。';
  if (frequency === 'monthly')
    return '每月按开始日期的日号安排；没有该日或遇国内休息日跳过，不顺延、不累计补扣。';
  return '按国内放假调休安排，假期跳过、调休上班日照常记账；不顺延、不累计补扣。';
}
