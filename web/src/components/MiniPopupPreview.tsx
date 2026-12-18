import React, { useMemo } from 'react';
import { Clock, Moon, Sparkles } from 'lucide-react';
import type { AppConfig, CalendarData, City } from '../types';
import type { ResolvedTheme } from '../themes';
import { formatNumericDate, toPersianDigits } from '../utils';
import { buildPrayerRows, computePrayerTimes } from '../prayer';

interface MiniPopupPreviewProps {
  theme: ResolvedTheme;
  calendar: CalendarData;
  city: City;
  config: AppConfig;
}

export const MiniPopupPreview: React.FC<MiniPopupPreviewProps> = ({
  theme,
  calendar,
  city,
  config,
}) => {
  const isHeaderFilled = theme.preset.surface[theme.scheme].headerUseAccent;
  const previewRows = useMemo(() => {
    const times = computePrayerTimes(
      { year: calendar.gy, month: calendar.gm, day: calendar.gd },
      city,
      config,
    );
    return buildPrayerRows(times, config.PrayerFormat);
  }, [calendar.gy, calendar.gm, calendar.gd, city, config]);
  const pick = (k: string) => previewRows.find((r) => r.key === k)?.displayTime ?? '';
  const shamsiNumeric = formatNumericDate(
    calendar.shamsi.year,
    calendar.shamsi.month,
    calendar.shamsi.day,
    true,
  );
  const hijriNumeric = formatNumericDate(
    calendar.hijri.year,
    calendar.hijri.month,
    calendar.hijri.day,
    true,
  );
  const gregNumeric = formatNumericDate(
    calendar.gregorian.year,
    calendar.gregorian.month,
    calendar.gregorian.day,
    false,
  );

  return (
    <div
      className="rounded-[14px] overflow-hidden w-full select-none transition-all duration-200"
      style={{
        ...(theme.cssVars as React.CSSProperties),
        background: 'var(--bg)',
        color: 'var(--text)',
        border: '1px solid var(--border)',
        boxShadow: 'var(--shadow)',
      }}
    >
      {/* Header */}
      <div
        className="px-3 py-2.5 flex items-center gap-2.5 relative overflow-hidden"
        style={{
          background: 'var(--bg-header)',
          borderBottom: '1px solid var(--border-subtle)',
          color: 'var(--header-text)',
        }}
      >
        <div
          className="w-9 h-9 rounded-[10px] flex items-center justify-center text-[16px] font-bold shrink-0"
          style={{
            background: isHeaderFilled
              ? 'rgba(255,255,255,0.20)'
              : 'var(--accent-soft)',
            border: isHeaderFilled
              ? '1px solid rgba(255,255,255,0.28)'
              : '1px solid var(--accent-ring)',
            color: isHeaderFilled ? 'var(--accent-fg)' : 'var(--accent-text)',
          }}
        >
          {toPersianDigits(calendar.shamsi.day)}
        </div>
        <div className="min-w-0">
          <div className="text-[12px] font-bold truncate">
            {calendar.shamsi.monthName} {toPersianDigits(calendar.shamsi.year)}
          </div>
          <div
            className="text-[10px] truncate flex items-center gap-1"
            style={{ color: 'var(--header-muted)' }}
          >
            <span>{calendar.shamsi.weekdayName}</span>
            <span className="opacity-50">•</span>
            <span className="ltr-num">{shamsiNumeric}</span>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="p-2.5 space-y-2">
        <div className="grid grid-cols-2 gap-1.5">
          <div
            className="px-2 py-1.5 rounded-[8px] text-[9.5px]"
            style={{
              background: 'var(--tile-bg)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-1 opacity-70 mb-0.5 text-[8.5px]">
              <span className="flex items-center gap-0.5">
                <Moon className="w-2.5 h-2.5" />
                قمری
              </span>
              <span className="ltr-num">{hijriNumeric}</span>
            </div>
            <span className="font-semibold">
              {toPersianDigits(calendar.hijri.day)} {calendar.hijri.monthName}
            </span>
          </div>
          <div
            className="px-2 py-1.5 rounded-[8px] text-[9.5px]"
            style={{
              background: 'var(--tile-bg)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-1 opacity-70 mb-0.5 text-[8.5px]">
              <span>میلادی</span>
              <span className="ltr-num">{gregNumeric}</span>
            </div>
            <span className="font-semibold ltr-num block text-right">
              {calendar.gregorian.day} {calendar.gregorian.monthName.slice(0, 3)}
            </span>
          </div>
        </div>

        <div
          className="flex items-center gap-1.5 px-2 py-1.5 rounded-[8px] text-[10px]"
          style={{
            background: 'var(--accent-soft)',
            border: '1px solid var(--accent-ring)',
            color: 'var(--accent-text)',
          }}
        >
          <Sparkles className="w-3 h-3 shrink-0" />
          <span className="truncate font-medium">پیش‌نمایش زنده تم پاپ‌آپ</span>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {[
            { label: 'صبح', time: pick('fajr'), active: false },
            { label: 'ظهر', time: pick('dhuhr'), active: false },
            { label: 'مغرب', time: pick('maghrib'), active: true },
            { label: 'عشا', time: pick('isha'), active: false },
          ].map((it) => (
            <div
              key={it.label}
              className="py-1 px-1 rounded-[7px] text-center"
              style={{
                background: it.active ? 'var(--accent-soft)' : 'var(--tile-bg)',
                border: it.active
                  ? '1px solid var(--accent-ring)'
                  : '1px solid var(--border-subtle)',
                color: it.active ? 'var(--accent-text)' : 'var(--text)',
              }}
            >
              <div className="text-[8.5px] opacity-75 flex items-center justify-center gap-0.5">
                {it.active && <Clock className="w-2 h-2" />}
                {it.label}
              </div>
              <div className="text-[9px] font-bold ltr-num whitespace-nowrap">
                {it.time}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
