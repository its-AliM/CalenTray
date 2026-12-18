import type { EventItem } from './types';

export const FA_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export const FA_WEEK_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

// JS/AHK weekday index: 1 = Sunday ... 7 = Saturday
export const FA_WEEKDAYS = [
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنج‌شنبه',
  'جمعه',
  'شنبه',
];

export const G_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const H_MONTHS = [
  'محرم',
  'صفر',
  'ربیع‌الاول',
  'ربیع‌الثانی',
  'جمادی‌الاول',
  'جمادی‌الثانی',
  'رجب',
  'شعبان',
  'رمضان',
  'شوال',
  'ذی‌قعده',
  'ذی‌حجه',
];

export const G_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export interface JalaliDate {
  year: number;
  month: number;
  day: number;
}

export interface HijriDate {
  year: number;
  month: number;
  day: number;
}

export interface GregorianDate {
  year: number;
  month: number;
  day: number;
}

const div = (a: number, b: number) => Math.trunc(a / b);

export function gregorianToJalali(gy: number, gm: number, gd: number): JalaliDate {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    div(gy2 + 3, 4) -
    div(gy2 + 99, 100) +
    div(gy2 + 399, 400) +
    gd +
    gdm[gm - 1];
  let jy = -1595 + 33 * div(days, 12053);
  days %= 12053;
  jy += 4 * div(days, 1461);
  days %= 1461;
  if (days > 365) {
    jy += div(days - 1, 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + div(days, 31) : 7 + div(days - 186, 30);
  const jd = days < 186 ? 1 + (days % 31) : 1 + ((days - 186) % 30);
  return { year: jy, month: jm, day: jd };
}

export function jalaliToGregorian(jy: number, jm: number, jd: number): GregorianDate {
  jy += 1595;
  let days =
    -355668 +
    365 * jy +
    div(jy, 33) * 8 +
    div((jy % 33) + 3, 4) +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * div(days, 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * div(--days, 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * div(days, 1461);
  days %= 1461;
  if (days > 365) {
    gy += div(days - 1, 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const salA = [
    0,
    31,
    (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  let gm = 1;
  while (gm <= 12 && gd > salA[gm]) {
    gd -= salA[gm];
    gm++;
  }
  return { year: gy, month: gm, day: gd };
}

export function gregorianToJDN(gy: number, gm: number, gd: number): number {
  const a = div(14 - gm, 12);
  const y = gy + 4800 - a;
  const m = gm + 12 * a - 3;
  return (
    gd +
    div(153 * m + 2, 5) +
    365 * y +
    div(y, 4) -
    div(y, 100) +
    div(y, 400) -
    32045
  );
}

export function gregorianToHijri(
  gy: number,
  gm: number,
  gd: number,
  offset = 0,
): HijriDate {
  const jd = gregorianToJDN(gy, gm, gd) + offset;
  let l = jd - 1948440 + 10632;
  const n = div(l - 1, 10631);
  l = l - 10631 * n + 354;
  const j =
    div(10985 - l, 5316) * div(50 * l, 17719) +
    div(l, 5670) * div(43 * l, 15238);
  l =
    l -
    div(30 - j, 15) * div(17719 * j, 50) -
    div(j, 16) * div(15238 * j, 43) +
    29;
  const hm = div(24 * l, 709);
  const hd = l - div(709 * hm, 24);
  const hy = 30 * n + j - 30;
  return { year: hy, month: hm, day: hd };
}

/** 1 = Sunday ... 7 = Saturday (matching AHK A_WDay) */
export function getAhkWeekday(gy: number, gm: number, gd: number): number {
  return new Date(gy, gm - 1, gd).getDay() + 1;
}

/** 0 = Saturday ... 6 = Friday (Persian calendar grid column) */
export function getPersianWeekdayCol(gy: number, gm: number, gd: number): number {
  const jsDay = new Date(gy, gm - 1, gd).getDay(); // 0=Sun ... 6=Sat
  return (jsDay + 1) % 7;
}

export function getJalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  // Esfand: check if day 30 round-trips back to Esfand
  const g = jalaliToGregorian(jy, 12, 30);
  const back = gregorianToJalali(g.year, g.month, g.day);
  return back.year === jy && back.month === 12 && back.day === 30 ? 30 : 29;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getEventsForDateFromCatalog(
  shamsi: JalaliDate,
  hijri: HijriDate,
  greg: GregorianDate,
  catalog?: {
    builtin: Record<string, EventItem[]>;
    custom: Record<string, EventItem[]>;
  },
): EventItem[] {
  if (!catalog) return [];
  const keys = [
    `S:${pad2(shamsi.month)}/${pad2(shamsi.day)}`,
    `Q:${pad2(hijri.month)}/${pad2(hijri.day)}`,
    `G:${pad2(greg.month)}/${pad2(greg.day)}`,
  ];
  const seen = new Set<string>();
  const out: EventItem[] = [];

  for (const map of [catalog.builtin, catalog.custom]) {
    if (!map) continue;
    for (const k of keys) {
      const arr = map[k];
      if (!arr) continue;
      for (const item of arr) {
        if (!seen.has(item.text)) {
          seen.add(item.text);
          out.push(item);
        }
      }
    }
  }
  return out;
}

export interface MonthDayCell {
  isEmpty: boolean;
  key: string;
  shamsi?: JalaliDate;
  hijri?: HijriDate;
  greg?: GregorianDate;
  wd?: number; // 1=Sun ... 7=Sat
  isFriday?: boolean;
  isHoliday?: boolean;
  hasEvent?: boolean;
  events?: EventItem[];
}

export function buildJalaliMonthCells(
  jy: number,
  jm: number,
  hijriOffset: number,
  catalog?: {
    builtin: Record<string, EventItem[]>;
    custom: Record<string, EventItem[]>;
  },
): MonthDayCell[] {
  const firstG = jalaliToGregorian(jy, jm, 1);
  const startCol = getPersianWeekdayCol(firstG.year, firstG.month, firstG.day);
  const daysInMonth = getJalaliMonthLength(jy, jm);

  const cells: MonthDayCell[] = [];
  for (let i = 0; i < startCol; i++) {
    cells.push({ isEmpty: true, key: `e-${jy}-${jm}-${i}` });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const shamsi: JalaliDate = { year: jy, month: jm, day: d };
    const greg = jalaliToGregorian(jy, jm, d);
    const hijri = gregorianToHijri(greg.year, greg.month, greg.day, hijriOffset);
    const wd = getAhkWeekday(greg.year, greg.month, greg.day);
    const isFriday = wd === 6;
    const events = getEventsForDateFromCatalog(shamsi, hijri, greg, catalog);
    const isHoliday = isFriday || events.some((ev) => ev.isHoliday);

    cells.push({
      isEmpty: false,
      key: `${jy}-${jm}-${d}`,
      shamsi,
      hijri,
      greg,
      wd,
      isFriday,
      isHoliday,
      hasEvent: events.length > 0,
      events,
    });
  }

  // Pad trailing empty cells to complete the last week row cleanly
  const rem = cells.length % 7;
  if (rem !== 0) {
    for (let i = 0; i < 7 - rem; i++) {
      cells.push({ isEmpty: true, key: `t-${jy}-${jm}-${i}` });
    }
  }

  return cells;
}

export function sameJalali(a: JalaliDate, b: JalaliDate): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}
