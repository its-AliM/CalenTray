import type { PrayerData } from './types';

const EN_DIGITS = '0123456789';
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function toPersianDigits(input: string | number): string {
  const s = String(input);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const idx = EN_DIGITS.indexOf(s[i]);
    out += idx >= 0 ? FA_DIGITS[idx] : s[i];
  }
  return out;
}

export function formatTimePersian(hhmm: string): string {
  return toPersianDigits(hhmm);
}

export function formatNumericDate(
  year: number,
  month: number,
  day: number,
  persian = true,
): string {
  const raw = `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`;
  return persian ? toPersianDigits(raw) : raw;
}

export function parseHHMM(hhmm: string): number {
  const m = /(\d{1,2}):(\d{1,2})/.exec(hhmm);
  if (!m) return -1;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

export type PrayerKey =
  | 'fajr'
  | 'sunrise'
  | 'dhuhr'
  | 'sunset'
  | 'maghrib'
  | 'midnight';

export interface PrayerRowInfo {
  key: PrayerKey;
  label: string;
  time: string;
  minutes: number;
}

export function getPrayerRows(prayer: PrayerData): PrayerRowInfo[] {
  return [
    { key: 'fajr', label: 'اذان صبح', time: prayer.fajr, minutes: parseHHMM(prayer.fajr) },
    { key: 'sunrise', label: 'طلوع آفتاب', time: prayer.sunrise, minutes: parseHHMM(prayer.sunrise) },
    { key: 'dhuhr', label: 'اذان ظهر', time: prayer.dhuhr, minutes: parseHHMM(prayer.dhuhr) },
    { key: 'sunset', label: 'غروب آفتاب', time: prayer.sunset, minutes: parseHHMM(prayer.sunset) },
    { key: 'maghrib', label: 'اذان مغرب', time: prayer.maghrib, minutes: parseHHMM(prayer.maghrib) },
    { key: 'midnight', label: 'نیمه‌شب شرعی', time: prayer.midnight, minutes: parseHHMM(prayer.midnight) },
  ];
}

export interface NextPrayerInfo {
  key: PrayerKey;
  label: string;
  diffMinutes: number;
  countdownText: string;
}

export function getNextPrayer(
  prayer: PrayerData,
  nowMinutes: number,
): NextPrayerInfo | null {
  const rows = getPrayerRows(prayer).filter((r) => r.minutes >= 0);
  if (rows.length === 0) return null;

  // Midnight wraps after midnight if its computed minute value is small (e.g. 00:05)
  const ordered = rows
    .map((r) => {
      let mins = r.minutes;
      if (r.key === 'midnight' && mins < 360) mins += 1440;
      return { ...r, sortMins: mins };
    })
    .sort((a, b) => a.sortMins - b.sortMins);

  let target = ordered.find((r) => r.sortMins > nowMinutes);
  let diff: number;

  if (target) {
    diff = target.sortMins - nowMinutes;
  } else {
    target = ordered[0];
    diff = 1440 - nowMinutes + target.sortMins;
  }

  const h = Math.floor(diff / 60);
  const m = diff % 60;
  let countdownText = '';
  if (h > 0 && m > 0) {
    countdownText = `${toPersianDigits(h)} ساعت و ${toPersianDigits(m)} دقیقه`;
  } else if (h > 0) {
    countdownText = `${toPersianDigits(h)} ساعت`;
  } else if (m > 0) {
    countdownText = `${toPersianDigits(m)} دقیقه`;
  } else {
    countdownText = 'هم‌اکنون';
  }

  return {
    key: target.key,
    label: target.label,
    diffMinutes: diff,
    countdownText,
  };
}

export function getLocalNowMinutes(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}
