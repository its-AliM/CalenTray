import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  MapPin,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Settings,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  MoonStar,
  Stars,
} from 'lucide-react';
import type { AppConfig, AppState, PopupThemeId } from '../types';
import { THEME_PRESETS, type ResolvedTheme } from '../themes';
import {
  formatNumericDate,
  formatTimePersian,
  getNextPrayer,
  getPrayerRows,
  toPersianDigits,
  type PrayerKey,
} from '../utils';
import { isWebView2, postToHost } from '../bridge';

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
  sunset: Sunset,
  maghrib: MoonStar,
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
  const { calendar, config, events, prayer, onlineStatus, windowsTheme } = state;
  const [copied, setCopied] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setPaletteOpen(false);
    setExpandedIdx(null);
  }, [showToken]);

  useEffect(() => {
    postToHost({ type: 'popupInteraction', active: paletteOpen });
  }, [paletteOpen]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const prayerRows = useMemo(() => getPrayerRows(prayer), [prayer]);
  const nextPrayer = useMemo(
    () => getNextPrayer(prayer, nowMinutes),
    [prayer, nowMinutes],
  );

  const hasHoliday =
    calendar.isFriday || events.some((ev) => ev.isHoliday);

  const hasSecondary = config.ShowHijri === 1 || config.ShowGregorian === 1;
  const hasEvents = config.ShowEvents === 1;
  const hasPrayer = config.ShowPrayer === 1;
  const hasAnySection = hasSecondary || hasEvents || hasPrayer;

  const fullShamsiLine = `${calendar.shamsi.weekdayName}، ${toPersianDigits(
    calendar.shamsi.day,
  )} ${calendar.shamsi.monthName} ${toPersianDigits(calendar.shamsi.year)}`;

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

  const handleCopy = () => {
    const parts = [`${fullShamsiLine} (${shamsiNumeric})`];
    if (config.ShowHijri === 1) {
      parts.push(
        `${toPersianDigits(calendar.hijri.day)} ${calendar.hijri.monthName} ${toPersianDigits(
          calendar.hijri.year,
        )} (${hijriNumeric})`,
      );
    }
    if (config.ShowGregorian === 1) {
      parts.push(
        `${calendar.gregorian.weekdayName}, ${calendar.gregorian.day} ${calendar.gregorian.monthName} ${calendar.gregorian.year} (${gregNumeric})`,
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
        className={`shamsi-surface shamsi-ambient overflow-hidden ${
          isWebView2 ? 'rounded-none' : 'rounded-[18px] backdrop-blur-xl'
        }`}
        style={isWebView2 ? { boxShadow: 'none', border: 'none' } : undefined}
      >
        {/* Hero Header */}
        <header
          className="relative z-10 px-4 pt-3.5 pb-3"
          style={{
            background: 'var(--bg-header)',
            borderBottom: '1px solid var(--border-subtle)',
            color: 'var(--header-text)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            {/* Date Hero */}
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="flex flex-col items-center justify-center w-[54px] h-[54px] rounded-[14px] shrink-0 font-bold tabular-nums"
                style={{
                  background: isHeaderFilled
                    ? 'rgba(255,255,255,0.18)'
                    : 'var(--accent-soft)',
                  border: isHeaderFilled
                    ? '1px solid rgba(255,255,255,0.26)'
                    : '1px solid var(--accent-ring)',
                  color: isHeaderFilled ? 'var(--accent-fg)' : 'var(--accent-text)',
                }}
              >
                <span className="text-[26px] leading-none tracking-tight">
                  {toPersianDigits(calendar.shamsi.day)}
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[15px] font-bold leading-snug">
                    {calendar.shamsi.monthName}{' '}
                    {toPersianDigits(calendar.shamsi.year)}
                  </span>
                  {hasHoliday && (
                    <span
                      className="text-[10px] font-semibold px-1.5 py-[1px] rounded-full leading-tight"
                      style={{
                        background: isHeaderFilled
                          ? 'rgba(255,255,255,0.22)'
                          : 'var(--holiday-soft)',
                        color: isHeaderFilled ? '#FFFFFF' : 'var(--holiday)',
                        border: isHeaderFilled
                          ? '1px solid rgba(255,255,255,0.28)'
                          : '1px solid var(--holiday-border)',
                      }}
                    >
                      تعطیل
                    </span>
                  )}
                </div>
                <p
                  className="text-[12px] font-medium mt-0.5 flex items-center gap-1.5 whitespace-nowrap"
                  style={{ color: 'var(--header-muted)' }}
                >
                  <span>{calendar.shamsi.weekdayName}</span>
                  <span className="opacity-50">•</span>
                  <span className="ltr-num font-semibold tracking-tight">
                    {shamsiNumeric}
                  </span>
                </p>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-1 shrink-0 pt-0.5">
              <HeaderIconBtn
                title="کپی تاریخ امروز"
                onClick={handleCopy}
                filled={isHeaderFilled}
                active={copied}
              >
                {copied ? (
                  <Check className="w-[14px] h-[14px]" />
                ) : (
                  <Copy className="w-[14px] h-[14px]" />
                )}
              </HeaderIconBtn>

              <HeaderIconBtn
                title="تغییر سریع تم پاپ‌آپ"
                onClick={() => setPaletteOpen((v) => !v)}
                filled={isHeaderFilled}
                active={paletteOpen}
              >
                <Palette className="w-[14px] h-[14px]" />
              </HeaderIconBtn>

              <HeaderIconBtn
                title="تنظیمات"
                onClick={() => postToHost({ type: 'openSettings', tab: 'theme' })}
                filled={isHeaderFilled}
              >
                <Settings className="w-[14px] h-[14px]" />
              </HeaderIconBtn>
            </div>
          </div>

          {/* Quick Inline Theme Strip */}
          {paletteOpen && (
            <div
              className="mt-3 p-2.5 rounded-[12px] animate-fade-slide"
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

              <div className="grid grid-cols-7 gap-1.5 mb-2.5">
                {THEME_PRESETS.map((preset) => {
                  const selected = preset.id === config.PopupTheme;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      title={preset.name}
                      onClick={() => handleSelectTheme(preset.id)}
                      className="group relative h-7 rounded-[8px] transition-transform duration-150 hover:scale-105 cursor-pointer flex items-center justify-center"
                      style={{
                        background: `linear-gradient(135deg, ${preset.swatchGradient[0]}, ${preset.swatchGradient[1]})`,
                        boxShadow: selected
                          ? '0 0 0 2px var(--bg), 0 0 0 3.5px var(--accent-text)'
                          : 'inset 0 0 0 1px rgba(255,255,255,0.22)',
                      }}
                    >
                      {selected && (
                        <Check className="w-3.5 h-3.5 text-white drop-shadow" />
                      )}
                    </button>
                  );
                })}
              </div>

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
                  <span>حالت ویندوز</span>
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
                  <span>رنگ ویندوز</span>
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
        </header>

        {/* Body */}
        <div className="relative z-10 px-3.5 py-3 space-y-3">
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

          {/* Secondary Calendar Pills */}
          {hasSecondary && (
            <div
              className={`grid gap-2 ${
                config.ShowHijri === 1 && config.ShowGregorian === 1
                  ? 'grid-cols-2'
                  : 'grid-cols-1'
              }`}
            >
              {config.ShowHijri === 1 && (
                <div
                  className="px-2.5 py-2 rounded-[11px]"
                  style={{
                    background: 'var(--tile-bg)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div
                    className="text-[10px] font-medium mb-0.5 flex items-center justify-between gap-1"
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
                  <div className="text-[12px] font-semibold truncate">
                    {toPersianDigits(calendar.hijri.day)}{' '}
                    {calendar.hijri.monthName}{' '}
                    {toPersianDigits(calendar.hijri.year)}
                  </div>
                </div>
              )}

              {config.ShowGregorian === 1 && (
                <div
                  className="px-2.5 py-2 rounded-[11px]"
                  style={{
                    background: 'var(--tile-bg)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div
                    className="text-[10px] font-medium mb-0.5 flex items-center justify-between gap-1"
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
                    {calendar.gregorian.day}{' '}
                    {calendar.gregorian.monthName.slice(0, 3)}{' '}
                    {calendar.gregorian.year}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Events Section */}
          {hasEvents && (
            <section>
              <div className="flex items-center justify-between mb-1.5 px-0.5">
                <div className="flex items-center gap-1.5">
                  <Sparkles
                    className="w-3.5 h-3.5"
                    style={{ color: 'var(--accent-text)' }}
                  />
                  <h2
                    className="text-[11.5px] font-bold"
                    style={{ color: 'var(--text)' }}
                  >
                    رویدادهای روز
                  </h2>
                  {events.length > 0 && (
                    <span
                      className="text-[10px] font-semibold px-1.5 rounded-full"
                      style={{
                        background: 'var(--accent-soft)',
                        color: 'var(--accent-text)',
                      }}
                    >
                      {toPersianDigits(events.length)}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  title="بروزرسانی رویدادهای امروز"
                  onClick={() => postToHost({ type: 'refreshEvents' })}
                  className="p-1 rounded-[7px] opacity-65 hover:opacity-100 transition-opacity cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <RefreshCw
                    className={`w-3 h-3 ${onlineStatus.fetching ? 'animate-spin' : ''}`}
                  />
                </button>
              </div>

              {events.length === 0 ? (
                <div
                  className="text-[11.5px] py-2.5 px-3 rounded-[11px] text-center"
                  style={{
                    background: 'var(--tile-bg)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  مناسبت ثبت‌شده‌ای برای امروز وجود ندارد.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[150px] overflow-y-auto shamsi-scroll pl-0.5">
                  {events.map((ev, idx) => {
                    const isLong = ev.text.length > 68;
                    const expanded = expandedIdx === idx;
                    return (
                      <div
                        key={idx}
                        onClick={() =>
                          isLong && setExpandedIdx(expanded ? null : idx)
                        }
                        className={`flex items-start gap-2 px-2.5 py-2 rounded-[10px] text-[11.5px] leading-relaxed transition-colors ${
                          isLong ? 'cursor-pointer' : ''
                        }`}
                        style={{
                          background: ev.isHoliday
                            ? 'var(--holiday-soft)'
                            : 'var(--tile-bg)',
                          border: ev.isHoliday
                            ? '1px solid var(--holiday-border)'
                            : '1px solid var(--border-subtle)',
                        }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full mt-[7px] shrink-0"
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
                            className="shrink-0 mt-1 opacity-60"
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
                  })}
                </div>
              )}
            </section>
          )}

          {/* Prayer Times Section */}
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
                    {prayer.cityName}
                  </span>
                </div>

                {nextPrayer && (
                  <span
                    className="text-[10px] font-semibold truncate shrink-0"
                    style={{ color: 'var(--accent-text)' }}
                    title={`تا ${nextPrayer.label}`}
                  >
                    تا {nextPrayer.label}: {nextPrayer.countdownText}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {prayerRows.map((row) => {
                  const Icon = PRAYER_ICONS[row.key];
                  const isNext = nextPrayer?.key === row.key;
                  return (
                    <div
                      key={row.key}
                      className="flex flex-col items-center justify-center py-2 px-1.5 rounded-[11px] transition-colors"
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
                        className="flex items-center gap-1 text-[10px] mb-0.5"
                        style={{
                          color: isNext
                            ? 'var(--accent-text)'
                            : 'var(--text-subtle)',
                          fontWeight: isNext ? 600 : 500,
                        }}
                      >
                        <Icon className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{row.label.replace(' شرعی', '')}</span>
                      </div>
                      <div
                        className="text-[12.5px] font-bold ltr-num"
                        style={{
                          color: isNext ? 'var(--accent-text)' : 'var(--text)',
                        }}
                      >
                        {formatTimePersian(row.time)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {!hasAnySection && (
            <div
              className="py-5 px-3 text-center rounded-[12px] text-[12px]"
              style={{
                background: 'var(--tile-bg)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              برای انتخاب موارد نمایشی، روی آیکون تنظیمات در بالا کلیک کنید.
            </div>
          )}
        </div>

        {/* Footer */}
        <footer
          className="relative z-10 px-3.5 py-2 flex items-center justify-between text-[10.5px]"
          style={{
            borderTop: '1px solid var(--border-subtle)',
            color: 'var(--text-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => postToHost({ type: 'openSettings', tab: 'theme' })}
            className="flex items-center gap-1.5 hover:opacity-100 opacity-85 transition-opacity cursor-pointer"
          >
            <span
              className="w-2 h-2 rounded-full"
              style={{ background: 'var(--accent)' }}
            />
            <span>
              {theme.usingWinScheme && theme.usingWinAccent
                ? `هماهنگ با ویندوز • ${theme.preset.name}`
                : theme.usingWinAccent
                  ? `رنگ ویندوز • ${theme.preset.name}`
                  : theme.usingWinScheme
                    ? `حالت ویندوز • ${theme.preset.name}`
                    : theme.preset.name}
            </span>
          </button>

          <button
            type="button"
            onClick={() => postToHost({ type: 'openSettings', tab: 'display' })}
            className="hover:opacity-100 opacity-75 transition-opacity cursor-pointer"
          >
            شخصی‌سازی
          </button>
        </footer>
      </div>
    </div>
  );
};

interface HeaderIconBtnProps {
  title: string;
  onClick: () => void;
  filled?: boolean;
  active?: boolean;
  children: React.ReactNode;
}

const HeaderIconBtn: React.FC<HeaderIconBtnProps> = ({
  title,
  onClick,
  filled = false,
  active = false,
  children,
}) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    className="w-7 h-7 rounded-[9px] flex items-center justify-center transition-all duration-150 cursor-pointer hover:scale-105 active:scale-95"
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
