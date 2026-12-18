import bundledData from './data/events.json';
import type { EventDataset, EventItem, AppConfig } from './types';
import {
  getAhkWeekday,
  gregorianToHijri,
  gregorianToJalali,
  gregorianToJDN,
  type GregorianDate,
  type HijriDate,
  type JalaliDate,
} from './calendar';

export const BUNDLED_EVENTS: EventDataset = bundledData as EventDataset;

export type EventCategoryFlags = Pick<
  AppConfig,
  | 'ShowIranEvents'
  | 'ShowAncientEvents'
  | 'ShowInternationalEvents'
  | 'ShowAfghanistanEvents'
>;

export interface CompactEventEntry {
  c: 'Persian' | 'Hijri' | 'Gregorian';
  t: 'Iran' | 'AncientIran' | 'International' | 'Afghanistan' | 'IranFormer' | string;
  r:
    | 'simple'
    | 'end of month'
    | 'nth weekday of month'
    | 'last weekday of month'
    | 'nth day from'
    | 'single event'
    | string;
  m: number;
  d?: number;
  y?: number;
  n?: number;
  w?: number;
  o?: number;
  title: string;
  h: boolean;
}

function addDaysGreg(g: GregorianDate, delta: number): GregorianDate {
  const dt = new Date(g.year, g.month - 1, g.day + delta);
  return { year: dt.getFullYear(), month: dt.getMonth() + 1, day: dt.getDate() };
}

function getDateForCalendar(
  cal: 'Persian' | 'Hijri' | 'Gregorian',
  greg: GregorianDate,
  hijriOffset: number,
): { year: number; month: number; day: number } {
  if (cal === 'Persian') return gregorianToJalali(greg.year, greg.month, greg.day);
  if (cal === 'Hijri') return gregorianToHijri(greg.year, greg.month, greg.day, hijriOffset);
  return greg;
}

function isCategoryEnabled(type: string, flags: EventCategoryFlags): boolean {
  switch (type) {
    case 'Iran':
      return flags.ShowIranEvents === 1;
    case 'AncientIran':
      return flags.ShowAncientEvents === 1;
    case 'International':
      return flags.ShowInternationalEvents === 1;
    case 'Afghanistan':
      return flags.ShowAfghanistanEvents === 1;
    case 'IranFormer':
      return false;
    default:
      return flags.ShowIranEvents === 1;
  }
}

export function getActiveDataset(remote?: EventDataset | null): EventDataset {
  if (remote && Array.isArray(remote.data) && remote.data.length > 0) {
    return remote;
  }
  return BUNDLED_EVENTS;
}

function matchesRule(
  entry: CompactEventEntry,
  greg: GregorianDate,
  hijriOffset: number,
): boolean {
  const offset = entry.o ?? 0;
  // If offset is -1, this event falls 1 day BEFORE the target rule date,
  // so shift the reference date forward by +1 day before testing the rule.
  const refGreg = offset !== 0 ? addDaysGreg(greg, -offset) : greg;
  const cal = getDateForCalendar(entry.c, refGreg, hijriOffset);

  switch (entry.r) {
    case 'simple':
      return cal.month === entry.m && cal.day === entry.d;

    case 'single event':
      return cal.year === entry.y && cal.month === entry.m && cal.day === entry.d;

    case 'end of month': {
      if (cal.month !== entry.m) return false;
      const next = getDateForCalendar(entry.c, addDaysGreg(refGreg, 1), hijriOffset);
      return next.month !== cal.month;
    }

    case 'nth weekday of month': {
      if (cal.month !== entry.m || !entry.w || !entry.n) return false;
      const wd = getAhkWeekday(refGreg.year, refGreg.month, refGreg.day);
      return wd === entry.w && Math.ceil(cal.day / 7) === entry.n;
    }

    case 'last weekday of month': {
      if (cal.month !== entry.m || !entry.w) return false;
      const wd = getAhkWeekday(refGreg.year, refGreg.month, refGreg.day);
      if (wd !== entry.w) return false;
      const plus7 = getDateForCalendar(entry.c, addDaysGreg(refGreg, 7), hijriOffset);
      return plus7.month !== cal.month;
    }

    case 'nth day from': {
      if (entry.c !== 'Gregorian' || !entry.n || !entry.m || !entry.d) return false;
      const baseJdn = gregorianToJDN(refGreg.year, entry.m, entry.d);
      const curJdn = gregorianToJDN(refGreg.year, refGreg.month, refGreg.day);
      return curJdn === baseJdn + (entry.n - 1);
    }

    default:
      return false;
  }
}

export function resolveEventsForDate(
  shamsi: JalaliDate,
  hijri: HijriDate,
  greg: GregorianDate,
  hijriOffset: number,
  dataset: EventDataset,
  flags: EventCategoryFlags,
  customMap?: Record<string, string[]>,
): EventItem[] {
  const seen = new Set<string>();
  const out: EventItem[] = [];

  for (const entry of dataset.data) {
    if (!isCategoryEnabled(entry.t, flags)) continue;
    if (matchesRule(entry, greg, hijriOffset)) {
      const title = entry.title.trim();
      if (title && !seen.has(title)) {
        seen.add(title);
        out.push({
          text: title,
          isHoliday: Boolean(entry.h),
          category: entry.t,
        });
      }
    }
  }

  // Merge user custom events from events.txt
  if (customMap) {
    const pad = (n: number) => String(n).padStart(2, '0');
    const keys = [
      `S:${pad(shamsi.month)}/${pad(shamsi.day)}`,
      `Q:${pad(hijri.month)}/${pad(hijri.day)}`,
      `G:${pad(greg.month)}/${pad(greg.day)}`,
    ];
    for (const k of keys) {
      const list = customMap[k];
      if (!list) continue;
      for (const raw of list) {
        const text = raw.trim();
        if (text && !seen.has(text)) {
          seen.add(text);
          out.push({
            text,
            isHoliday: text.includes('تعطیل'),
            isCustom: true,
          });
        }
      }
    }
  }

  return out;
}
