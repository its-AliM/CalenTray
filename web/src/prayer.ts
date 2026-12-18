import {
  PrayTime,
  type PrayTimeAsrMethod,
  type PrayTimeHighLatsMethod,
  type PrayTimeMethod,
  type PrayTimeMidnightMethod,
  type PrayTimeRounding,
} from 'praytime';
import type { AppConfig, City } from './types';
import { toPersianDigits } from './utils';

export type PrayerKey =
  | 'fajr'
  | 'sunrise'
  | 'dhuhr'
  | 'asr'
  | 'sunset'
  | 'maghrib'
  | 'isha'
  | 'midnight';

export interface PrayerTimesResult {
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  sunset: string;
  maghrib: string;
  isha: string;
  midnight: string;
}

export interface PrayerRowInfo {
  key: PrayerKey;
  label: string;
  time24: string;
  displayTime: string;
  minutes: number;
}

export interface NextPrayerInfo {
  key: PrayerKey;
  label: string;
  diffMinutes: number;
  countdownText: string;
}

export const PRAYER_METHODS: Array<{
  id: PrayTimeMethod;
  label: string;
  shortLabel: string;
}> = [
  { id: 'Tehran', label: 'مؤسسه ژئوفیزیک دانشگاه تهران', shortLabel: 'تهران' },
  { id: 'Jafari', label: 'انجمن جعفری (لوا، قم)', shortLabel: 'جعفری' },
  { id: 'MWL', label: 'رابطه عالم اسلامی (MWL)', shortLabel: 'MWL' },
  { id: 'ISNA', label: 'انجمن اسلامی آمریکای شمالی (ISNA)', shortLabel: 'ISNA' },
  { id: 'Egypt', label: 'اداره کل مساحی مصر', shortLabel: 'مصر' },
  { id: 'Makkah', label: 'ام‌القری مکه', shortLabel: 'مکه' },
  { id: 'Karachi', label: 'دانشگاه علوم اسلامی کراچی', shortLabel: 'کراچی' },
  { id: 'France', label: 'مسلمانان فرانسه', shortLabel: 'فرانسه' },
  { id: 'Russia', label: 'اداره روحانیت مسلمانان روسیه', shortLabel: 'روسیه' },
  { id: 'Singapore', label: 'شورای اسلامی سنگاپور', shortLabel: 'سنگاپور' },
];

export const ASR_METHODS: Array<{ id: PrayTimeAsrMethod; label: string }> = [
  { id: 'Standard', label: 'استاندارد (شفعی/جعفری)' },
  { id: 'Hanafi', label: 'حنفی' },
];

export const MIDNIGHT_METHODS: Array<{ id: PrayTimeMidnightMethod; label: string }> = [
  { id: 'Jafari', label: 'غروب تا اذان صبح (جعفری)' },
  { id: 'Standard', label: 'غروب تا طلوع آفتاب (استاندارد)' },
];

export const HIGH_LATS_METHODS: Array<{ id: PrayTimeHighLatsMethod; label: string }> = [
  { id: 'NightMiddle', label: 'نیمه شب (NightMiddle)' },
  { id: 'OneSeventh', label: 'یک‌هفتم شب (OneSeventh)' },
  { id: 'AngleBased', label: 'بر مبنای زاویه (AngleBased)' },
  { id: 'None', label: 'بدون تنظیم (None)' },
];

export const ROUNDING_METHODS: Array<{ id: PrayTimeRounding; label: string }> = [
  { id: 'nearest', label: 'نزدیک‌ترین دقیقه' },
  { id: 'up', label: 'رو به بالا' },
  { id: 'down', label: 'رو به پایین' },
];

const PRAYER_LABELS: Record<PrayerKey, string> = {
  fajr: 'اذان صبح',
  sunrise: 'طلوع آفتاب',
  dhuhr: 'اذان ظهر',
  asr: 'اذان عصر',
  sunset: 'غروب آفتاب',
  maghrib: 'اذان مغرب',
  isha: 'اذان عشا',
  midnight: 'نیمه‌شب شرعی',
};

const PRAYER_ORDER: PrayerKey[] = [
  'fajr',
  'sunrise',
  'dhuhr',
  'asr',
  'sunset',
  'maghrib',
  'isha',
  'midnight',
];

export function getMethodShortLabel(id: string): string {
  return PRAYER_METHODS.find((m) => m.id === id)?.shortLabel ?? id;
}

export function parseHHMM(hhmm: string): number {
  const m = /(\d{1,2}):(\d{1,2})/.exec(hhmm);
  if (!m) return -1;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function format12hPersian(hhmm24: string): string {
  const mins = parseHHMM(hhmm24);
  if (mins < 0) return hhmm24;
  const h24 = Math.floor(mins / 60) % 24;
  const mm = String(mins % 60).padStart(2, '0');
  const suffix = h24 >= 12 ? 'ب.ظ' : 'ق.ظ';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${toPersianDigits(`${h12}:${mm}`)} ${suffix}`;
}

export function computePrayerTimes(
  gregDate: { year: number; month: number; day: number },
  city: Pick<City, 'lat' | 'lon' | 'tz'>,
  config: Pick<
    AppConfig,
    | 'PrayerMethod'
    | 'PrayerAsr'
    | 'PrayerMidnight'
    | 'PrayerHighLats'
    | 'PrayerFormat'
    | 'PrayerRounding'
  >,
): PrayerTimesResult {
  const method = (config.PrayerMethod || 'Tehran') as PrayTimeMethod;
  const pt = new PrayTime(method)
    .location([city.lat, city.lon])
    .utcOffset(city.tz)
    .adjust({
      asr: (config.PrayerAsr || 'Standard') as PrayTimeAsrMethod,
      midnight: (config.PrayerMidnight || 'Jafari') as PrayTimeMidnightMethod,
      highLats: (config.PrayerHighLats || 'NightMiddle') as PrayTimeHighLatsMethod,
    })
    .round((config.PrayerRounding || 'down') as PrayTimeRounding)
    .format('24h');

  const raw = pt.times([gregDate.year, gregDate.month, gregDate.day]);
  return {
    fajr: normalize24(raw.fajr),
    sunrise: normalize24(raw.sunrise),
    dhuhr: normalize24(raw.dhuhr),
    asr: normalize24(raw.asr),
    sunset: normalize24(raw.sunset),
    maghrib: normalize24(raw.maghrib),
    isha: normalize24(raw.isha),
    midnight: normalize24(raw.midnight),
  };
}

function normalize24(val: string): string {
  const m = /(\d{1,2}):(\d{2})/.exec(val);
  if (!m) return val;
  const h = parseInt(m[1], 10) % 24;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

export function buildPrayerRows(
  times: PrayerTimesResult,
  timeFormat: '24h' | '12h',
): PrayerRowInfo[] {
  return PRAYER_ORDER.map((key) => {
    const time24 = times[key];
    return {
      key,
      label: PRAYER_LABELS[key],
      time24,
      displayTime:
        timeFormat === '12h'
          ? format12hPersian(time24)
          : toPersianDigits(time24),
      minutes: parseHHMM(time24),
    };
  });
}

export function getNextPrayerFromRows(
  rows: PrayerRowInfo[],
  nowMinutes: number,
): NextPrayerInfo | null {
  const valid = rows.filter((r) => r.minutes >= 0);
  if (valid.length === 0) return null;

  const ordered = valid
    .map((r) => {
      let sortMins = r.minutes;
      if (r.key === 'midnight' && sortMins < 360) sortMins += 1440;
      return { ...r, sortMins };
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
