const EN_DIGITS = '0123456789';
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function toPersianDigits(input: string | number): string {
  const s = String(input);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const idx = EN_DIGITS.indexOf(s[i]);
    out += idx >= 0 ? FA_DIGITS[idx] : s[i];
  }
  return out;
}

export function toArabicDigits(input: string | number): string {
  const s = String(input);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const idx = EN_DIGITS.indexOf(s[i]);
    out += idx >= 0 ? AR_DIGITS[idx] : s[i];
  }
  return out;
}

export function formatDigits(
  input: string | number,
  mode: 'fa' | 'en' | 'ar',
): string {
  if (mode === 'en') return String(input);
  if (mode === 'ar') return toArabicDigits(input);
  return toPersianDigits(input);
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

export function getLocalNowMinutes(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}
