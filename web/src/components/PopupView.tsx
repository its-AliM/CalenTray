import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  MapPin,
  Monitor,
  Moon,
  MoonStar,
  Palette,
  RefreshCw,
  Settings,
  Sparkles,
  Stars,
  Sun,
  SunMedium,
  Sunrise,
  Sunset,
} from 'lucide-react';
import type { AppConfig, AppState, EventItem, PopupThemeId } from '../types';
import { THEME_PRESETS, type ResolvedTheme } from '../themes';
import { formatNumericDate, toPersianDigits } from '../utils';
import {
  buildPrayerRows,
  computePrayerTimes,
  getMethodShortLabel,
  getNextPrayerFromRows,
  type PrayerKey,
} from '../prayer';
import {
  FA_MONTHS,
  FA_WEEKDAYS,
  FA_WEEK_SHORT,
  G_MONTHS,
  G_WEEKDAYS,
  H_MONTHS,
  buildJalaliMonthCells,
  getAhkWeekday,
  gregorianToHijri,
  jalaliToGregorian,
  sameJalali,
  type JalaliDate,
} from '../calendar';
import { getActiveDataset, resolveEventsForDate } from '../events';
import { isWebView2, postToHost } from '../bridge';
import { OpticalNum } from './OpticalNum';

interface PopupViewProps {
  state: AppState;
  theme: ResolvedTheme;
  nowMinutes: number;
  showToken: number;
  toastText: string | null;
  onQuickThemePatch: (
    patch: Partial<
      Pick<AppConfig, 'PopupTheme' | 'SyncWinScheme' | 'SyncWinAccent' | 'ColorScheme'>
    >,
  ) => void;
}

const PRAYER_ICONS: Record<PrayerKey, React.FC<{ className?: string }>> = {
  fajr: Stars,
  sunrise: Sunrise,
  dhuhr: Sun,
  asr: SunMedium,
  sunset: Sunset,
  maghrib: MoonStar,
  isha: Moon,
  midnight: Moon,
};

export const PopupView: React.FC<PopupViewProps> = ({
  state,
  theme,
  nowMinutes,
  showToken,
  toastText,
  onQuickThemePatch,
}) => {
  const { calendar, config, customEvents, remoteEvents, eventsMeta, cities, windowsTheme } = state;

  const activeDataset = useMemo(
    () => getActiveDataset(remoteEvents),
    [remoteEvents],
  );

  const eventFlags = useMemo(
    () => ({
      ShowIranEvents: config.ShowIranEvents,
      ShowAncientEvents: config.ShowAncientEvents,
      ShowInternationalEvents: config.ShowInternationalEvents,
      ShowAfghanistanEvents: config.ShowAfghanistanEvents,
    }),
    [
      config.ShowIranEvents,
      config.ShowAncientEvents,
      config.ShowInternationalEvents,
      config.ShowAfghanistanEvents,
    ],
  );

  const todayShamsi: JalaliDate = useMemo(
    () => ({
      year: calendar.shamsi.year,
      month: calendar.shamsi.month,
      day: calendar.shamsi.day,
    }),
    [calendar.shamsi.year, calendar.shamsi.month, calendar.shamsi.day],
  );

  const [viewYear, setViewYear] = useState(todayShamsi.year);
  const [viewMonth, setViewMonth] = useState(todayShamsi.month);
  const [selected, setSelected] = useState<JalaliDate>(todayShamsi);
  const [eventsOpen, setEventsOpen] = useState(false); // collapsed by default
  const [copied, setCopied] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  // Reset view, selection, palette & collapsible events every time popup reopens
  useEffect(() => {
    setViewYear(todayShamsi.year);
    setViewMonth(todayShamsi.month);
    setSelected(todayShamsi);
    setEventsOpen(false);
    setPaletteOpen(false);
    setExpandedIdx(null);
  }, [showToken, todayShamsi.year, todayShamsi.month, todayShamsi.day]);

  useEffect(() => {
    postToHost({ type: 'popupInteraction', active: paletteOpen });
  }, [paletteOpen]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const isSelectedToday = sameJalali(selected, todayShamsi);
  const isViewingCurrentMonth =
    viewYear === todayShamsi.year && viewMonth === todayShamsi.month;

  // Build month grid cells
  const monthCells = useMemo(
    () =>
      buildJalaliMonthCells(viewYear, viewMonth, config.HijriOffset, (s, h, g) =>
        resolveEventsForDate(s, h, g, config.HijriOffset, activeDataset, eventFlags, customEvents),
      ),
    [viewYear, viewMonth, config.HijriOffset, activeDataset, eventFlags, customEvents],
  );

  // Selected day full dates (Solar, Lunar, Gregorian)
  const selectedInfo = useMemo(() => {
    if (isSelectedToday) {
      return {
        shamsi: todayShamsi,
        shamsiMonthName: calendar.shamsi.monthName,
        shamsiWeekday: calendar.shamsi.weekdayName,
        hijri: {
          year: calendar.hijri.year,
          month: calendar.hijri.month,
          day: calendar.hijri.day,
        },
        hijriMonthName: calendar.hijri.monthName,
        greg: {
          year: calendar.gregorian.year,
          month: calendar.gregorian.month,
          day: calendar.gregorian.day,
        },
        gregMonthName: calendar.gregorian.monthName,
        gregWeekday: calendar.gregorian.weekdayName,
        isFriday: calendar.isFriday,
      };
    }

    const greg = jalaliToGregorian(selected.year, selected.month, selected.day);
    const hijri = gregorianToHijri(
      greg.year,
      greg.month,
      greg.day,
      config.HijriOffset,
    );
    const wd = getAhkWeekday(greg.year, greg.month, greg.day);

    return {
      shamsi: selected,
      shamsiMonthName: FA_MONTHS[selected.month - 1],
      shamsiWeekday: FA_WEEKDAYS[wd - 1],
      hijri,
      hijriMonthName: H_MONTHS[hijri.month - 1],
      greg,
      gregMonthName: G_MONTHS[greg.month - 1],
      gregWeekday: G_WEEKDAYS[wd - 1],
      isFriday: wd === 6,
    };
  }, [isSelectedToday, selected, todayShamsi, calendar, config.HijriOffset]);

  // Events for the selected day (persian-calendar/events + custom events.txt)
  const selectedEvents: EventItem[] = useMemo(
    () =>
      resolveEventsForDate(
        selectedInfo.shamsi,
        selectedInfo.hijri,
        selectedInfo.greg,
        config.HijriOffset,
        activeDataset,
        eventFlags,
        customEvents,
      ),
    [selectedInfo, config.HijriOffset, activeDataset, eventFlags, customEvents],
  );

  const hasHoliday =
    selectedInfo.isFriday || selectedEvents.some((ev) => ev.isHoliday);

  const selectedCity = useMemo(
    () => cities.find((c) => c.index === config.CityIndex) ?? cities[0] ?? { index: 1, name: 'تهران', lat: 35.6892, lon: 51.389, tz: 3.5 },
    [cities, config.CityIndex],
  );

  const prayerTimes = useMemo(
    () => computePrayerTimes(selectedInfo.greg, selectedCity, config),
    [selectedInfo.greg, selectedCity, config],
  );

  const prayerRows = useMemo(
    () => buildPrayerRows(prayerTimes, config.PrayerFormat),
    [prayerTimes, config.PrayerFormat],
  );

  const nextPrayer = useMemo(
    () => (isSelectedToday ? getNextPrayerFromRows(prayerRows, nowMinutes) : null),
    [isSelectedToday, prayerRows, nowMinutes],
  );

  const shamsiNumeric = formatNumericDate(
    selectedInfo.shamsi.year,
    selectedInfo.shamsi.month,
    selectedInfo.shamsi.day,
    true,
  );
  const hijriNumeric = formatNumericDate(
    selectedInfo.hijri.year,
    selectedInfo.hijri.month,
    selectedInfo.hijri.day,
    true,
  );
  const gregNumeric = formatNumericDate(
    selectedInfo.greg.year,
    selectedInfo.greg.month,
    selectedInfo.greg.day,
    false,
  );

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleGoToday = () => {
    setViewYear(todayShamsi.year);
    setViewMonth(todayShamsi.month);
    setSelected(todayShamsi);
    setExpandedIdx(null);
  };

  const handleCopy = () => {
    const shamsiLine = `${selectedInfo.shamsiWeekday}، ${toPersianDigits(
      selectedInfo.shamsi.day,
    )} ${selectedInfo.shamsiMonthName} ${toPersianDigits(
      selectedInfo.shamsi.year,
    )} (${shamsiNumeric})`;
    const parts = [shamsiLine];
    if (config.ShowHijri === 1) {
      parts.push(
        `${toPersianDigits(selectedInfo.hijri.day)} ${selectedInfo.hijriMonthName} ${toPersianDigits(
          selectedInfo.hijri.year,
        )} (${hijriNumeric})`,
      );
    }
    if (config.ShowGregorian === 1) {
      parts.push(
        `${selectedInfo.gregWeekday}, ${selectedInfo.greg.day} ${selectedInfo.gregMonthName} ${selectedInfo.greg.year} (${gregNumeric})`,
      );
    }
    postToHost({ type: 'copyText', text: parts.join(' | ') });
    navigator.clipboard?.writeText(parts.join(' | ')).catch(() => {});
    setCopied(true);
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 1600);
  };

  const handleSelectTheme = (id: PopupThemeId) => {
    onQuickThemePatch({ PopupTheme: id });
  };

  const isHeaderFilled = theme.preset.surface[theme.scheme].headerUseAccent;
  const hasSecondary = config.ShowHijri === 1 || config.ShowGregorian === 1;
  const hasEvents = config.ShowEvents === 1;
  const hasPrayer = config.ShowPrayer === 1;

  return (
    <div
      key={showToken}
      className={
        isWebView2
          ? 'w-[356px] animate-popup-in box-border'
          : 'p-2 w-[372px] animate-popup-in box-border'
      }
      style={{ color: 'var(--text)' }}
    >
      <div
        className={`calentray-surface calentray-ambient overflow-hidden rounded-[16px] ${
          isWebView2 ? '' : 'backdrop-blur-xl'
        }`}
        style={isWebView2 ? { boxShadow: 'none' } : undefined}
      >
        {/* Top Header: Month navigation + actions */}
        <header
          className="relative z-10 px-3.5 pt-3 pb-2.5"
          style={{
            background: 'var(--bg-header)',
            borderBottom: '1px solid var(--border-subtle)',
            color: 'var(--header-text)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            {/* Month/Year Navigation */}
            <div className="flex items-center gap-1 min-w-0">
              <HeaderIconBtn
                title="ماه قبل"
                onClick={handlePrevMonth}
                filled={isHeaderFilled}
                compact
              >
                <ChevronRight className="w-[15px] h-[15px]" />
              </HeaderIconBtn>

              <div className="px-1.5 text-[14px] font-bold whitespace-nowrap">
                {FA_MONTHS[viewMonth - 1]} {toPersianDigits(viewYear)}
              </div>

              <HeaderIconBtn
                title="ماه بعد"
                onClick={handleNextMonth}
                filled={isHeaderFilled}
                compact
              >
                <ChevronLeft className="w-[15px] h-[15px]" />
              </HeaderIconBtn>

              {(!isViewingCurrentMonth || !isSelectedToday) && (
                <button
                  type="button"
                  onClick={handleGoToday}
                  className="mr-1 px-2 py-[3px] rounded-full text-[10px] font-semibold transition-opacity hover:opacity-90 cursor-pointer"
                  style={{
                    background: isHeaderFilled
                      ? 'rgba(255,255,255,0.22)'
                      : 'var(--accent-soft)',
                    color: isHeaderFilled ? '#FFFFFF' : 'var(--accent-text)',
                    border: isHeaderFilled
                      ? '1px solid rgba(255,255,255,0.32)'
                      : '1px solid var(--accent-ring)',
                  }}
                >
                  امروز
                </button>
              )}
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-1 shrink-0">
              <HeaderIconBtn
                title="کپی تاریخ انتخاب‌شده"
                onClick={handleCopy}
                filled={isHeaderFilled}
                active={copied}
              >
                {copied ? (
                  <Check className="w-[13.5px] h-[13.5px]" />
                ) : (
                  <Copy className="w-[13.5px] h-[13.5px]" />
                )}
              </HeaderIconBtn>

              <HeaderIconBtn
                title="تغییر سریع تم پاپ‌آپ"
                onClick={() => setPaletteOpen((v) => !v)}
                filled={isHeaderFilled}
                active={paletteOpen}
              >
                <Palette className="w-[13.5px] h-[13.5px]" />
              </HeaderIconBtn>

              <HeaderIconBtn
                title="تنظیمات"
                onClick={() => postToHost({ type: 'openSettings', tab: 'theme' })}
                filled={isHeaderFilled}
              >
                <Settings className="w-[13.5px] h-[13.5px]" />
              </HeaderIconBtn>
            </div>
          </div>

          {/* Quick Inline Theme Strip */}
          {paletteOpen && (
            <div
              className="mt-2.5 p-2.5 rounded-[12px] animate-fade-slide"
              style={{
                background: isHeaderFilled
                  ? 'rgba(0, 0, 0, 0.24)'
                  : 'var(--bg-elevated)',
                border: isHeaderFilled
                  ? '1px solid rgba(255,255,255,0.22)'
                  : '1px solid var(--border)',
                color: isHeaderFilled ? '#FFFFFF' : 'var(--text)',
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold opacity-85">
                  انتخاب سریع تم پاپ‌آپ
                </span>
                <button
                  type="button"
                  onClick={() =>
                    postToHost({ type: 'openSettings', tab: 'theme' })
                  }
                  className="text-[10.5px] font-medium opacity-80 hover:opacity-100 underline-offset-2 hover:underline cursor-pointer"
                >
                  همه تنظیمات تم
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1.5 mb-1.5">
                {THEME_PRESETS.map((preset) => {
                  const locked = config.SyncWinAccent === 1;
                  const selectedPreset = !locked && preset.id === config.PopupTheme;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={locked}
                      title={
                        locked
                          ? 'برای تغییر تم پاپ‌آپ، «رنگ سیستم» را خاموش کنید'
                          : preset.name
                      }
                      onClick={() => handleSelectTheme(preset.id)}
                      className={`h-6 rounded-[7px] transition-transform duration-150 flex items-center justify-center ${
                        locked
                          ? 'opacity-40 cursor-not-allowed'
                          : 'hover:scale-105 cursor-pointer'
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${preset.swatchGradient[0]}, ${preset.swatchGradient[1]})`,
                        boxShadow: selectedPreset
                          ? '0 0 0 2px var(--bg), 0 0 0 3.5px var(--accent-text)'
                          : 'inset 0 0 0 1px rgba(255,255,255,0.22)',
                      }}
                    >
                      {selectedPreset && (
                        <Check className="w-3 h-3 text-white drop-shadow" />
                      )}
                    </button>
                  );
                })}
              </div>

              {config.SyncWinAccent === 1 && (
                <div className="text-[9.5px] opacity-75 mb-2 text-center">
                  تم پاپ‌آپ هنگام فعال بودن «رنگ سیستم» قفل است.
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onQuickThemePatch({
                      SyncWinScheme: config.SyncWinScheme === 1 ? 0 : 1,
                    })
                  }
                  className="flex-1 flex items-center justify-center gap-1 text-[10.5px] font-medium py-1.5 px-2 rounded-[8px] transition-colors cursor-pointer"
                  style={{
                    background:
                      config.SyncWinScheme === 1
                        ? isHeaderFilled
                          ? 'rgba(255,255,255,0.26)'
                          : 'var(--accent-soft)'
                        : isHeaderFilled
                          ? 'rgba(255,255,255,0.10)'
                          : 'var(--tile-bg)',
                    border:
                      config.SyncWinScheme === 1
                        ? isHeaderFilled
                          ? '1px solid rgba(255,255,255,0.45)'
                          : '1px solid var(--accent-ring)'
                        : '1px solid var(--border-subtle)',
                    color:
                      config.SyncWinScheme === 1
                        ? isHeaderFilled
                          ? '#FFFFFF'
                          : 'var(--accent-text)'
                        : 'inherit',
                  }}
                >
                  <Monitor className="w-3 h-3" />
                  <span>حالت سیستم</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onQuickThemePatch({
                      SyncWinAccent: config.SyncWinAccent === 1 ? 0 : 1,
                    })
                  }
                  className="flex-1 flex items-center justify-center gap-1 text-[10.5px] font-medium py-1.5 px-2 rounded-[8px] transition-colors cursor-pointer"
                  style={{
                    background:
                      config.SyncWinAccent === 1
                        ? isHeaderFilled
                          ? 'rgba(255,255,255,0.26)'
                          : 'var(--accent-soft)'
                        : isHeaderFilled
                          ? 'rgba(255,255,255,0.10)'
                          : 'var(--tile-bg)',
                    border:
                      config.SyncWinAccent === 1
                        ? isHeaderFilled
                          ? '1px solid rgba(255,255,255,0.45)'
                          : '1px solid var(--accent-ring)'
                        : '1px solid var(--border-subtle)',
                    color:
                      config.SyncWinAccent === 1
                        ? isHeaderFilled
                          ? '#FFFFFF'
                          : 'var(--accent-text)'
                        : 'inherit',
                  }}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/50"
                    style={{ background: windowsTheme.accentColor }}
                  />
                  <span>رنگ سیستم</span>
                </button>

                {config.SyncWinScheme === 0 && (
                  <button
                    type="button"
                    title="تغییر حالت روشن/تیره"
                    onClick={() =>
                      onQuickThemePatch({
                        ColorScheme:
                          theme.scheme === 'dark' ? 'light' : 'dark',
                      })
                    }
                    className="flex items-center justify-center w-8 h-[28px] rounded-[8px] transition-colors cursor-pointer"
                    style={{
                      background: isHeaderFilled
                        ? 'rgba(255,255,255,0.15)'
                        : 'var(--tile-bg)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {theme.scheme === 'dark' ? (
                      <Sun className="w-3.5 h-3.5" />
                    ) : (
                      <Moon className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Monthly Calendar Weekday Row */}
          <div className="grid grid-cols-7 gap-1 mt-2.5 mb-1">
            {FA_WEEK_SHORT.map((label, idx) => (
              <div
                key={label}
                className="text-center text-[10.5px] font-semibold py-0.5"
                style={{
                  color:
                    idx === 6
                      ? isHeaderFilled
                        ? '#FFE4E6'
                        : 'var(--holiday)'
                      : 'var(--header-muted)',
                }}
              >
                {label}
              </div>
            ))}
          </div>

          {/* Monthly Calendar Days Grid */}
          <div className="grid grid-cols-7 gap-1">
            {monthCells.map((cell) => {
              if (cell.isEmpty || !cell.shamsi) {
                return <div key={cell.key} className="h-[31px]" />;
              }

              const isToday = sameJalali(cell.shamsi, todayShamsi);
              const isSel = sameJalali(cell.shamsi, selected);
              const isHol = Boolean(cell.isHoliday);

              let bg = 'transparent';
              let fg = isHeaderFilled ? 'var(--header-text)' : 'var(--text)';
              let border = '1px solid transparent';

              if (isSel) {
                bg = isHeaderFilled ? '#FFFFFF' : 'var(--accent)';
                fg = isHeaderFilled ? 'var(--accent)' : 'var(--accent-fg)';
              } else if (isToday) {
                bg = isHeaderFilled
                  ? 'rgba(255,255,255,0.18)'
                  : 'var(--accent-soft)';
                fg = isHeaderFilled ? '#FFFFFF' : 'var(--accent-text)';
                border = isHeaderFilled
                  ? '1px solid rgba(255,255,255,0.45)'
                  : '1px solid var(--accent-ring)';
              } else if (isHol) {
                fg = isHeaderFilled ? '#FECDD3' : 'var(--holiday)';
              }

              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => {
                    setSelected(cell.shamsi!);
                    setExpandedIdx(null);
                  }}
                  className="relative h-[31px] rounded-[9px] flex flex-col items-center justify-center text-[12px] font-semibold transition-all duration-120 cursor-pointer hover:brightness-110 active:scale-95 tabular-nums"
                  style={{
                    background: bg,
                    color: fg,
                    border,
                  }}
                >
                  <OpticalNum>{toPersianDigits(cell.shamsi.day)}</OpticalNum>
                  {cell.hasEvent && (
                    <span
                      className="w-1 h-1 rounded-full mt-[2px]"
                      style={{
                        background: isSel
                          ? isHeaderFilled
                            ? 'var(--accent)'
                            : 'var(--accent-fg)'
                          : isHol
                            ? isHeaderFilled
                              ? '#FECDD3'
                              : 'var(--holiday)'
                            : isHeaderFilled
                              ? 'rgba(255,255,255,0.8)'
                              : 'var(--accent-text)',
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </header>

        {/* Body */}
        <div className="relative z-10 px-3.5 py-3 space-y-2.5">
          {/* Toast feedback */}
          {toastText && (
            <div
              className="text-[11px] font-medium px-2.5 py-1.5 rounded-[10px] text-center animate-fade-slide"
              style={{
                background: 'var(--accent-soft)',
                color: 'var(--accent-text)',
                border: '1px solid var(--accent-ring)',
              }}
            >
              {toastText}
            </div>
          )}

          {/* Selected Day Summary */}
          <section
            className="px-3 py-2.5 rounded-[12px]"
            style={{
              background: 'var(--tile-bg)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-8 h-8 rounded-[9px] flex items-center justify-center text-[15px] font-bold shrink-0 tabular-nums"
                  style={{
                    background: 'var(--accent-soft)',
                    border: '1px solid var(--accent-ring)',
                    color: 'var(--accent-text)',
                  }}
                >
                  <OpticalNum>
                    {toPersianDigits(selectedInfo.shamsi.day)}
                  </OpticalNum>
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[12.5px] font-bold leading-snug">
                      {selectedInfo.shamsiWeekday}،{' '}
                      {toPersianDigits(selectedInfo.shamsi.day)}{' '}
                      {selectedInfo.shamsiMonthName}{' '}
                      {toPersianDigits(selectedInfo.shamsi.year)}
                    </span>
                    {hasHoliday && (
                      <span
                        className="text-[9.5px] font-semibold px-1.5 py-[1px] rounded-full leading-tight"
                        style={{
                          background: 'var(--holiday-soft)',
                          color: 'var(--holiday)',
                          border: '1px solid var(--holiday-border)',
                        }}
                      >
                        تعطیل
                      </span>
                    )}
                  </div>
                  <div
                    className="text-[10.5px] flex items-center gap-1.5 mt-0.5"
                    style={{ color: 'var(--text-subtle)' }}
                  >
                    <span className="ltr-num font-semibold">{shamsiNumeric}</span>
                    {!isSelectedToday && (
                      <>
                        <span className="opacity-50">•</span>
                        <span>روز انتخاب‌شده</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Lunar (Hijri) & Gregorian for selected day */}
            {hasSecondary && (
              <div
                className={`grid gap-2 mt-2 pt-2 ${
                  config.ShowHijri === 1 && config.ShowGregorian === 1
                    ? 'grid-cols-2'
                    : 'grid-cols-1'
                }`}
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                {config.ShowHijri === 1 && (
                  <div className="min-w-0">
                    <div
                      className="text-[9.5px] font-medium flex items-center justify-between gap-1 mb-0.5"
                      style={{ color: 'var(--text-subtle)' }}
                    >
                      <span className="flex items-center gap-1">
                        <Moon className="w-2.5 h-2.5" />
                        <span>قمری</span>
                      </span>
                      <span className="ltr-num text-[10px] opacity-85">
                        {hijriNumeric}
                      </span>
                    </div>
                    <div className="text-[11.5px] font-semibold truncate">
                      {toPersianDigits(selectedInfo.hijri.day)}{' '}
                      {selectedInfo.hijriMonthName}{' '}
                      {toPersianDigits(selectedInfo.hijri.year)}
                    </div>
                  </div>
                )}

                {config.ShowGregorian === 1 && (
                  <div
                    className="min-w-0"
                    style={
                      config.ShowHijri === 1
                        ? {
                            borderRight: '1px solid var(--border-subtle)',
                            paddingRight: '8px',
                          }
                        : undefined
                    }
                  >
                    <div
                      className="text-[9.5px] font-medium flex items-center justify-between gap-1 mb-0.5"
                      style={{ color: 'var(--text-subtle)' }}
                    >
                      <span className="flex items-center gap-1">
                        <CalendarDays className="w-2.5 h-2.5" />
                        <span>میلادی</span>
                      </span>
                      <span className="ltr-num text-[10px] opacity-85">
                        {gregNumeric}
                      </span>
                    </div>
                    <div
                      className="text-[11.5px] font-semibold truncate ltr-num text-right"
                      style={{ direction: 'ltr', textAlign: 'right' }}
                    >
                      {selectedInfo.greg.day}{' '}
                      {selectedInfo.gregMonthName.slice(0, 3)}{' '}
                      {selectedInfo.greg.year}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Collapsible Daily Events (collapsed by default) */}
          {hasEvents && (
            <section
              className="rounded-[12px] overflow-hidden"
              style={{
                background: 'var(--tile-bg)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div
                role="button"
                tabIndex={0}
                onClick={() => setEventsOpen((v) => !v)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setEventsOpen((v) => !v);
                  }
                }}
                className="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer transition-colors hover:brightness-105"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Sparkles
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: 'var(--accent-text)' }}
                  />
                  <h2 className="text-[11.5px] font-bold truncate">
                    رویدادهای روز
                  </h2>
                  <span
                    className="text-[10px] font-semibold px-1.5 rounded-full shrink-0"
                    style={{
                      background:
                        selectedEvents.length > 0
                          ? 'var(--accent-soft)'
                          : 'var(--bg-elevated)',
                      color:
                        selectedEvents.length > 0
                          ? 'var(--accent-text)'
                          : 'var(--text-subtle)',
                    }}
                  >
                    {toPersianDigits(selectedEvents.length)}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {isSelectedToday && (
                    <button
                      type="button"
                      title="بروزرسانی دیتابیس رویدادها از GitHub"
                      onClick={(e) => {
                        e.stopPropagation();
                        postToHost({ type: 'refreshEvents' });
                      }}
                      className="p-1 rounded-[6px] opacity-65 hover:opacity-100 transition-opacity cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${eventsMeta.updating ? 'animate-spin' : ''}`}
                      />
                    </button>
                  )}
                  <span style={{ color: 'var(--text-muted)' }}>
                    {eventsOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </span>
                </div>
              </div>

              {eventsOpen && (
                <div
                  className="px-2.5 pb-2.5 pt-1.5 space-y-1.5 max-h-[145px] overflow-y-auto calentray-scroll animate-fade-slide"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  {selectedEvents.length === 0 ? (
                    <div
                      className="text-[11px] py-1.5 text-center"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      مناسبت ثبت‌شده‌ای برای این روز وجود ندارد.
                    </div>
                  ) : (
                    selectedEvents.map((ev, idx) => {
                      const isLong = ev.text.length > 68;
                      const expanded = expandedIdx === idx;
                      return (
                        <div
                          key={idx}
                          onClick={() =>
                            isLong && setExpandedIdx(expanded ? null : idx)
                          }
                          className={`flex items-start gap-2 px-2.5 py-1.5 rounded-[9px] text-[11px] leading-relaxed ${
                            isLong ? 'cursor-pointer' : ''
                          }`}
                          style={{
                            background: ev.isHoliday
                              ? 'var(--holiday-soft)'
                              : 'var(--bg-elevated)',
                            border: ev.isHoliday
                              ? '1px solid var(--holiday-border)'
                              : '1px solid var(--border-subtle)',
                          }}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full mt-[6px] shrink-0"
                            style={{
                              background: ev.isHoliday
                                ? 'var(--holiday)'
                                : 'var(--accent-text)',
                            }}
                          />
                          <span
                            className={`flex-1 min-w-0 ${
                              isLong && !expanded ? 'line-clamp-2' : ''
                            }`}
                            style={{
                              color: ev.isHoliday ? 'var(--holiday)' : 'var(--text)',
                              fontWeight: ev.isHoliday ? 600 : 450,
                            }}
                          >
                            {ev.text}
                          </span>
                          {isLong && (
                            <span
                              className="shrink-0 mt-0.5 opacity-60"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {expanded ? (
                                <ChevronUp className="w-3 h-3" />
                              ) : (
                                <ChevronDown className="w-3 h-3" />
                              )}
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </section>
          )}

          {/* Prayer Times Section (PrayTime v3.2 - all 8 official times) */}
          {hasPrayer && (
            <section>
              <div className="flex items-center justify-between gap-2 mb-1.5 px-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Clock
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: 'var(--accent-text)' }}
                  />
                  <h2 className="text-[11.5px] font-bold truncate">
                    اوقات شرعی
                  </h2>
                  <span
                    className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-[1px] rounded-full shrink-0"
                    style={{
                      background: 'var(--tile-bg)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <MapPin className="w-2.5 h-2.5" />
                    {selectedCity.name}
                  </span>
                  <span
                    className="text-[9.5px] font-medium px-1.5 py-[1px] rounded-full shrink-0"
                    style={{
                      background: 'var(--accent-soft)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    {getMethodShortLabel(config.PrayerMethod)}
                  </span>
                </div>

                {nextPrayer ? (
                  <span
                    className="text-[9.5px] font-semibold truncate shrink-0"
                    style={{ color: 'var(--accent-text)' }}
                    title={`تا ${nextPrayer.label}`}
                  >
                    تا {nextPrayer.label}: {nextPrayer.countdownText}
                  </span>
                ) : (
                  <span
                    className="text-[9.5px] font-medium truncate shrink-0"
                    style={{ color: 'var(--text-subtle)' }}
                  >
                    {selectedInfo.shamsi.day} {selectedInfo.shamsiMonthName}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {prayerRows.map((row) => {
                  const Icon = PRAYER_ICONS[row.key];
                  const isNext = nextPrayer?.key === row.key;
                  const shortLabel = row.label
                    .replace('اذان ', '')
                    .replace(' آفتاب', '')
                    .replace(' شرعی', '');
                  return (
                    <div
                      key={row.key}
                      className="flex flex-col items-center justify-center py-1.5 px-1 rounded-[10px] transition-colors"
                      style={{
                        background: isNext
                          ? 'var(--accent-soft)'
                          : 'var(--tile-bg)',
                        border: isNext
                          ? '1px solid var(--accent-ring)'
                          : '1px solid var(--border-subtle)',
                      }}
                    >
                      <div
                        className="flex items-center gap-0.5 text-[9.5px] mb-0.5"
                        style={{
                          color: isNext
                            ? 'var(--accent-text)'
                            : 'var(--text-subtle)',
                          fontWeight: isNext ? 600 : 500,
                        }}
                      >
                        <Icon className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{shortLabel}</span>
                      </div>
                      <div
                        className={`font-bold ltr-num whitespace-nowrap ${
                          config.PrayerFormat === '12h'
                            ? 'text-[10px]'
                            : 'text-[11.5px]'
                        }`}
                        style={{
                          color: isNext ? 'var(--accent-text)' : 'var(--text)',
                        }}
                      >
                        {row.displayTime}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

interface HeaderIconBtnProps {
  title: string;
  onClick: () => void;
  filled?: boolean;
  active?: boolean;
  compact?: boolean;
  children: React.ReactNode;
}

const HeaderIconBtn: React.FC<HeaderIconBtnProps> = ({
  title,
  onClick,
  filled = false,
  active = false,
  compact = false,
  children,
}) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    className={`${
      compact ? 'w-6 h-6 rounded-[7px]' : 'w-7 h-7 rounded-[9px]'
    } flex items-center justify-center transition-all duration-150 cursor-pointer hover:scale-105 active:scale-95`}
    style={{
      background: active
        ? filled
          ? 'rgba(255,255,255,0.28)'
          : 'var(--accent-soft)'
        : filled
          ? 'rgba(255,255,255,0.12)'
          : 'var(--tile-bg)',
      border: active
        ? filled
          ? '1px solid rgba(255,255,255,0.4)'
          : '1px solid var(--accent-ring)'
        : filled
          ? '1px solid rgba(255,255,255,0.18)'
          : '1px solid var(--border-subtle)',
      color: active && !filled ? 'var(--accent-text)' : 'inherit',
    }}
  >
    {children}
  </button>
);
