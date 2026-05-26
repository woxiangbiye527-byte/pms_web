const MONTH_PATTERN = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/;

/** 当前日历年月（Asia/Shanghai），格式 YYYY-MM */
export function currentMonthInShanghai(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  if (y && m) {
    return `${y}-${m}`;
  }
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** 规范为 YYYY-MM，非法则返回空串 */
export const normalizeMonthValue = (value: string | undefined | null) => {
  const trimmed = value?.trim();
  if (!trimmed) {
    return '';
  }

  const match = trimmed.match(MONTH_PATTERN);
  if (!match) {
    return '';
  }

  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    return '';
  }

  return `${match[1]}-${match[2]}`;
};

/** 从日期串或 YYYY-MM 中提取 YYYY-MM */
export const extractMonthValue = (value: string | undefined | null) => {
  const trimmed = value?.trim();
  if (!trimmed) {
    return '';
  }

  const normalized = normalizeMonthValue(trimmed);
  if (normalized) {
    return normalized;
  }

  const match = trimmed.match(/(\d{4})[^\d]?(\d{1,2})/);
  if (!match) {
    return '';
  }

  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    return '';
  }

  return `${match[1]}-${String(month).padStart(2, '0')}`;
};

/** 从 YYYY-MM 解析年、月；非法返回 null */
export function splitYearMonth(value: string | undefined | null): { year: number; month: number } | null {
  const n = normalizeMonthValue(value);
  if (!n) return null;
  const [ys, ms] = n.split('-');
  const year = Number(ys);
  const month = Number(ms);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return null;
  return { year, month };
}

/** 日历月序（用于区间比较），如 2026-03 → 24318 */
export function monthSerial(year: number, month: number): number {
  return year * 12 + month;
}

/**
 * 判断 (rowYear, rowMonth) 是否落在考核起止月之间（含起止月，按 YYYY-MM 比较）。
 * periodStart/periodEnd 可为 YYYY-MM 或含该前缀的日期串；任一端无法解析则视为不限制（返回 true）。
 */
export function isWithinAssessmentPeriod(
  rowYear: number,
  rowMonth: number,
  periodStart: string | undefined | null,
  periodEnd: string | undefined | null,
): boolean {
  const startYM = normalizeMonthValue(periodStart || '') || extractMonthValue(periodStart || '');
  const endYM = normalizeMonthValue(periodEnd || '') || extractMonthValue(periodEnd || '');
  if (!startYM || !endYM) return true;
  const sp = splitYearMonth(startYM);
  const ep = splitYearMonth(endYM);
  if (!sp || !ep) return true;
  let s = monthSerial(sp.year, sp.month);
  let e = monthSerial(ep.year, ep.month);
  if (s > e) {
    const t = s;
    s = e;
    e = t;
  }
  const r = monthSerial(rowYear, rowMonth);
  return r >= s && r <= e;
}
