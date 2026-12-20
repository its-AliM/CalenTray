import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Globe,
  Monitor,
  Moon,
  Paintbrush,
  Palette,
  Power,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import type {
  AppConfig,
  AppState,
  IconBgShape,
  IconDigits,
  IconFont,
  IconStyle,
  PopupThemeId,
  PrayerAsrMethod,
  PrayerHighLatsMethod,
  PrayerMethodId,
  PrayerMidnightMethod,
  PrayerRoundingMethod,
  SettingsTab,
} from '../types';
import {
  ASR_METHODS,
  HIGH_LATS_METHODS,
  MIDNIGHT_METHODS,
  PRAYER_METHODS,
  ROUNDING_METHODS,
} from '../prayer';
import { THEME_PRESETS, resolveTheme } from '../themes';
import { formatDigits, toPersianDigits } from '../utils';
import { isWebView2, postToHost } from '../bridge';
import { ColorField } from './ColorPicker';
import { OpticalNum } from './OpticalNum';

interface SettingsViewProps {
  state: AppState;
  initialTab?: SettingsTab;
  onPreviewConfigChange: (draft: AppConfig) => void;
  onSaved: (config: AppConfig) => void;
}

const DELAY_OPTIONS = [
  { value: 300, label: 'سریع', sub: '۳۰۰ میلی‌ثانیه' },
  { value: 500, label: 'استاندارد', sub: '۵۰۰ میلی‌ثانیه' },
  { value: 750, label: 'ملایم', sub: '۷۵۰ میلی‌ثانیه' },
  { value: 1000, label: 'کند', sub: '۱۰۰۰ میلی‌ثانیه' },
];

const HIJRI_OFFSETS = [-2, -1, 0, 1, 2];

const ICON_STYLES: Array<{ key: IconStyle; label: string; desc: string }> = [
  { key: 'badge', label: 'نشان رنگی', desc: 'هماهنگ با رنگ اصلی' },
  { key: 'auto', label: 'شفاف هوشمند', desc: 'هماهنگ با نوار وظیفه' },
  { key: 'white', label: 'شفاف سفید', desc: 'مناسب نوار وظیفه تیره' },
  { key: 'black', label: 'شفاف مشکی', desc: 'مناسب نوار وظیفه روشن' },
  { key: 'custom', label: 'سفارشی', desc: 'تنظیم دستی کامل' },
];

const DIGIT_OPTIONS: Array<{ key: IconDigits; label: string }> = [
  { key: 'fa', label: 'فارسی / عربی' },
  { key: 'en', label: 'انگلیسی' },
];

const BG_SHAPE_OPTIONS: Array<{ key: IconBgShape; label: string }> = [
  { key: 'none', label: 'بدون' },
  { key: 'square', label: 'مربع' },
  { key: 'circle', label: 'دایره' },
];

const FONT_WEIGHT_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 300, label: 'نازک' },
  { value: 400, label: 'معمولی' },
  { value: 500, label: 'متوسط' },
  { value: 600, label: 'نیمه‌ضخیم' },
  { value: 700, label: 'ضخیم' },
  { value: 800, label: 'خیلی ضخیم' },
  { value: 900, label: 'سنگین' },
];

const ICON_FONTS: IconFont[] = ['Segoe UI', 'Tahoma', 'Arial', 'Vazirmatn'];

const CUSTOM_DARK_PALETTE: Partial<AppConfig> = {
  CustomAccent: '#0F766E',
  CustomBg: '#161B22',
  CustomHeaderBg: '#0F172A',
  CustomText: '#F1F5F9',
  CustomMutedText: '#94A3B8',
  CustomTileBg: '#1E293B',
  CustomBorder: '#334155',
};

const CUSTOM_LIGHT_PALETTE: Partial<AppConfig> = {
  CustomAccent: '#0F766E',
  CustomBg: '#F8FAFC',
  CustomHeaderBg: '#FFFFFF',
  CustomText: '#0F172A',
  CustomMutedText: '#64748B',
  CustomTileBg: '#FFFFFF',
  CustomBorder: '#CBD5E1',
};

const DEFAULT_CUSTOM_ICON: Partial<AppConfig> = {
  IconCustomText: '',
  IconDigits: 'fa',
  IconFont: 'Segoe UI',
  IconFontWeight: 600,
  IconTextScale: 90,
  IconTextColor: '#FFFFFF',
  IconBgShape: 'square',
  IconBgColor: '#0F766E',
  IconBgRadius: 21,
  IconBorderEnabled: 0,
  IconBorderColor: '#FFFFFF',
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  initialTab = 'theme',
  onPreviewConfigChange,
  onSaved,
}) => {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [draft, setDraft] = useState<AppConfig>(state.config);
  const [dirty, setDirty] = useState(false);
  const [prayerAdvancedOpen, setPrayerAdvancedOpen] = useState(false);
  const [customThemeModalOpen, setCustomThemeModalOpen] = useState(false);
  const [customIconModalOpen, setCustomIconModalOpen] = useState(false);
  const previewTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (previewTimerRef.current !== null) {
        window.clearTimeout(previewTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setDraft(state.config);
    setDirty(false);
  }, [state.config]);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  // Intercept Escape while an internal modal is open so Settings stays open
  useEffect(() => {
    if (!customThemeModalOpen && !customIconModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setCustomThemeModalOpen(false);
        setCustomIconModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [customThemeModalOpen, customIconModalOpen]);

  const liveTheme = useMemo(
    () => resolveTheme(draft, state.windowsTheme),
    [draft, state.windowsTheme],
  );

  const commitDraft = (next: AppConfig) => {
    setDirty(true);
    onPreviewConfigChange(next);
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
    }
    previewTimerRef.current = window.setTimeout(() => {
      previewTimerRef.current = null;
      postToHost({ type: 'previewConfig', config: next });
    }, 60);
  };

  const updateDraft = <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => {
    setDraft((prev) => {
      const next = { ...prev, [key]: value };
      commitDraft(next);
      return next;
    });
  };

  const updateDraftMany = (patch: Partial<AppConfig>) => {
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      commitDraft(next);
      return next;
    });
  };

  const handleSave = () => {
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    postToHost({ type: 'saveConfig', config: draft });
    onSaved(draft);
    setDirty(false);
  };

  const handleCancel = () => {
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    postToHost({ type: 'closeSettings' });
  };

  const winSchemeLabel = state.windowsTheme.appsUseLightTheme ? 'روشن' : 'تیره';
  const themeLocked = draft.SyncWinAccent === 1;
  const formattedDay = formatDigits(state.calendar.shamsi.day, draft.IconDigits);
  const customIconDisplay = draft.IconCustomText.trim() || formattedDay;
  const activeThemeLabel = themeLocked
    ? 'قفل (رنگ اصلی سیستم فعال است)'
    : draft.PopupTheme === 'custom'
      ? 'شخصی‌سازی'
      : THEME_PRESETS.find((t) => t.id === draft.PopupTheme)?.name;

  return (
    <div
      className={
        isWebView2
          ? 'w-screen h-screen box-border'
          : 'w-[640px] h-[540px] p-2 box-border'
      }
      style={{ color: 'var(--text)' }}
    >
      <div
        className={`relative calentray-surface calentray-ambient h-full flex flex-col overflow-hidden ${
          isWebView2 ? 'rounded-none' : 'rounded-[20px] backdrop-blur-xl'
        }`}
        style={isWebView2 ? { boxShadow: 'none', border: 'none' } : undefined}
      >
        {/* Custom Frameless Titlebar (Draggable) */}
        <header
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            postToHost({ type: 'startDrag' });
          }}
          className="relative z-10 px-4 py-3 flex items-center justify-between cursor-move shrink-0"
          style={{
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-header)',
            color: 'var(--header-text)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-[10px] flex items-center justify-center text-[15px] font-bold"
              style={{
                background: 'var(--accent)',
                color: 'var(--accent-fg)',
                boxShadow: '0 4px 12px rgba(var(--accent-rgb), 0.32)',
              }}
            >
              <OpticalNum>
                {toPersianDigits(state.calendar.shamsi.day)}
              </OpticalNum>
            </div>
            <div>
              <h1 className="text-[13.5px] font-bold leading-tight">
                تنظیمات CalenTray
              </h1>
              <p
                className="text-[10.5px] opacity-75"
                style={{ color: 'var(--header-muted)' }}
              >
                نسخه {toPersianDigits(state.appVersion)}
                {(state.appVersion.startsWith('0.') || state.appVersion.includes('-')) && ' بتا'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCancel}
            title="بستن"
            className="w-8 h-8 rounded-[10px] flex items-center justify-center transition-colors hover:bg-rose-500/15 hover:text-rose-500 cursor-pointer"
            style={{ color: 'var(--header-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Tab Bar */}
        <nav
          className="relative z-10 px-4 pt-2.5 pb-2 shrink-0 flex items-center gap-1.5"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          {[
            { id: 'theme' as SettingsTab, label: 'ظاهر و تم', icon: Palette },
            {
              id: 'display' as SettingsTab,
              label: 'نمایش و تقویم',
              icon: SlidersHorizontal,
            },
            { id: 'system' as SettingsTab, label: 'رویدادها و سیستم', icon: Monitor },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-[12px] font-semibold transition-all cursor-pointer"
                style={{
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent-text)' : 'var(--text-muted)',
                  border: active
                    ? '1px solid var(--accent-ring)'
                    : '1px solid transparent',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Main Content */}
        <main className="relative z-10 flex-1 overflow-y-auto calentray-scroll px-4 py-3.5">
          {tab === 'theme' && (
            <div className="space-y-3.5 animate-fade-slide">
              {/* Windows Theme Sync Card */}
              <section
                className="p-3 rounded-[14px] space-y-2.5"
                style={{
                  background: 'var(--tile-bg)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div
                      className="w-7 h-7 rounded-[9px] flex items-center justify-center"
                      style={{
                        background: 'var(--accent-soft)',
                        color: 'var(--accent-text)',
                      }}
                    >
                      <Monitor className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <div className="text-[12px] font-bold">
                        هماهنگی با تم سیستم
                      </div>
                      <div
                        className="text-[10.5px] flex items-center gap-1.5"
                        style={{ color: 'var(--text-subtle)' }}
                      >
                        <span>حالت فعلی: {winSchemeLabel}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          رنگ اصلی سیستم:
                          <span
                            className="w-2.5 h-2.5 rounded-full inline-block border border-white/40"
                            style={{ background: state.windowsTheme.accentColor }}
                          />
                          <span className="ltr-num text-[10px]">
                            {state.windowsTheme.accentColor.toUpperCase()}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <MiniToggleCard
                    label="پیروی از حالت روشن/تیره"
                    sub={`سیستم: ${winSchemeLabel}`}
                    checked={draft.SyncWinScheme === 1}
                    onToggle={() =>
                      updateDraft(
                        'SyncWinScheme',
                        draft.SyncWinScheme === 1 ? 0 : 1,
                      )
                    }
                  />
                  <MiniToggleCard
                    label="پیروی از رنگ اصلی سیستم"
                    sub="رنگ‌بندی انتخابی در تنظیمات سیستم‌عامل"
                    checked={draft.SyncWinAccent === 1}
                    swatch={state.windowsTheme.accentColor}
                    onToggle={() =>
                      updateDraft(
                        'SyncWinAccent',
                        draft.SyncWinAccent === 1 ? 0 : 1,
                      )
                    }
                  />
                </div>

                {/* Manual Light/Dark selector when scheme sync is off */}
                {draft.SyncWinScheme === 0 && (
                  <div className="flex items-center justify-between pt-1 border-t border-[var(--border-subtle)]">
                    <span
                      className="text-[11px] font-medium"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      حالت نمایش:
                    </span>
                    <div className="flex items-center gap-1">
                      {[
                        { id: 'dark' as const, label: 'تیره', icon: Moon },
                        { id: 'light' as const, label: 'روشن', icon: Sun },
                      ].map((m) => {
                        const Icon = m.icon;
                        const active = draft.ColorScheme === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => updateDraft('ColorScheme', m.id)}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[11px] font-semibold cursor-pointer transition-colors"
                            style={{
                              background: active
                                ? 'var(--accent-soft)'
                                : 'transparent',
                              color: active
                                ? 'var(--accent-text)'
                                : 'var(--text-muted)',
                              border: active
                                ? '1px solid var(--accent-ring)'
                                : '1px solid var(--border-subtle)',
                            }}
                          >
                            <Icon className="w-3 h-3" />
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* Popup Theme Gallery */}
              <section>
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-[12px] font-bold">تم پاپ‌آپ</h2>
                  <span
                    className="text-[10.5px]"
                    style={{ color: 'var(--text-subtle)' }}
                  >
                    {activeThemeLabel}
                  </span>
                </div>

                {themeLocked && (
                  <div
                    className="mb-2 px-2.5 py-1.5 rounded-[10px] text-[10.5px]"
                    style={{
                      background: 'var(--accent-soft)',
                      color: 'var(--accent-text)',
                      border: '1px solid var(--accent-ring)',
                    }}
                  >
                    برای تغییر یا شخصی‌سازی تم پاپ‌آپ، گزینه «پیروی از رنگ اصلی سیستم» را خاموش کنید.
                  </div>
                )}

                <div
                  className={`grid grid-cols-2 gap-1.5 transition-opacity ${
                    themeLocked ? 'opacity-45' : ''
                  }`}
                >
                  {THEME_PRESETS.map((preset) => {
                    const active = !themeLocked && draft.PopupTheme === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={themeLocked}
                        onClick={() =>
                          updateDraft('PopupTheme', preset.id as PopupThemeId)
                        }
                        className={`flex items-center gap-2.5 p-2 rounded-[11px] text-right transition-all ${
                          themeLocked ? 'cursor-not-allowed' : 'cursor-pointer'
                        }`}
                        style={{
                          background: active
                            ? 'var(--accent-soft)'
                            : 'var(--tile-bg)',
                          border: active
                            ? '1px solid var(--accent-ring)'
                            : '1px solid var(--border-subtle)',
                        }}
                      >
                        <div
                          className="w-7 h-7 rounded-[8px] shrink-0 flex items-center justify-center shadow-sm"
                          style={{
                            background: `linear-gradient(135deg, ${preset.swatchGradient[0]}, ${preset.swatchGradient[1]})`,
                          }}
                        >
                          {active && (
                            <Check className="w-3.5 h-3.5 text-white drop-shadow" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11.5px] font-semibold truncate">
                            {preset.name}
                          </div>
                          <div
                            className="text-[9.5px] truncate"
                            style={{ color: 'var(--text-subtle)' }}
                          >
                            {preset.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  })}

                  {/* Custom / Personalization Theme Card */}
                  <button
                    type="button"
                    disabled={themeLocked}
                    onClick={() => {
                      updateDraft('PopupTheme', 'custom');
                      setCustomThemeModalOpen(true);
                    }}
                    className={`flex items-center gap-2.5 p-2 rounded-[11px] text-right transition-all ${
                      themeLocked ? 'cursor-not-allowed' : 'cursor-pointer'
                    }`}
                    style={{
                      background:
                        !themeLocked && draft.PopupTheme === 'custom'
                          ? 'var(--accent-soft)'
                          : 'var(--tile-bg)',
                      border:
                        !themeLocked && draft.PopupTheme === 'custom'
                          ? '1px solid var(--accent-ring)'
                          : '1px dashed var(--border)',
                    }}
                  >
                    <div
                      className="relative w-7 h-7 rounded-[8px] overflow-hidden shrink-0 flex items-center justify-center shadow-sm"
                      style={{
                        backgroundImage:
                          'linear-gradient(45deg, rgba(148,163,184,0.35) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.35) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.35) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.35) 75%)',
                        backgroundSize: '8px 8px',
                        backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
                        border: `1px solid ${draft.CustomBorder || 'rgba(148,163,184,0.45)'}`,
                      }}
                    >
                      <span
                        className="absolute inset-0"
                        style={{
                          background: `linear-gradient(135deg, ${draft.CustomAccent}, ${draft.CustomBg})`,
                        }}
                      />
                      <Paintbrush className="relative z-10 w-3.5 h-3.5 text-white drop-shadow" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-semibold truncate">
                        شخصی‌سازی
                      </div>
                      <div
                        className="text-[9.5px] truncate"
                        style={{ color: 'var(--text-subtle)' }}
                      >
                        انتخاب دستی رنگ‌های پاپ‌آپ
                      </div>
                    </div>
                  </button>
                </div>
              </section>

              {/* Taskbar Icon Section */}
              <section
                className="p-3 rounded-[14px] space-y-2.5"
                style={{
                  background: 'var(--tile-bg)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[12px] font-bold">آیکون نوار وظیفه</h2>
                  {draft.IconStyle === 'custom' && (
                    <button
                      type="button"
                      onClick={() => setCustomIconModalOpen(true)}
                      className="text-[10.5px] font-semibold px-2 py-0.5 rounded-[7px] cursor-pointer transition-opacity hover:opacity-90"
                      style={{
                        background: 'var(--accent-soft)',
                        color: 'var(--accent-text)',
                        border: '1px solid var(--accent-ring)',
                      }}
                    >
                      ویرایش سفارشی
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-1.5">
                  {ICON_STYLES.map((st) => {
                    const active = draft.IconStyle === st.key;
                    return (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => {
                          updateDraft('IconStyle', st.key);
                          if (st.key === 'custom') {
                            setCustomIconModalOpen(true);
                          }
                        }}
                        className="flex flex-col items-center gap-1.5 py-2 px-1 rounded-[11px] transition-all cursor-pointer"
                        style={{
                          background: active
                            ? 'var(--accent-soft)'
                            : 'var(--bg-elevated)',
                          border: active
                            ? '1px solid var(--accent-ring)'
                            : '1px solid var(--border-subtle)',
                        }}
                      >
                        {st.key === 'custom' ? (
                          <div
                            className="w-7 h-7 flex items-center justify-center overflow-hidden"
                            style={{
                              background:
                                draft.IconBgShape === 'none'
                                  ? 'transparent'
                                  : draft.IconBgColor,
                              color: draft.IconTextColor,
                              borderRadius:
                                draft.IconBgShape === 'circle'
                                  ? '9999px'
                                  : draft.IconBgShape === 'square'
                                    ? `${Math.round((draft.IconBgRadius / 100) * 28)}px`
                                    : '0px',
                              border:
                                draft.IconBgShape !== 'none' &&
                                draft.IconBorderEnabled === 1
                                  ? `1.5px solid ${draft.IconBorderColor}`
                                  : draft.IconBgShape === 'none'
                                    ? '1px dashed var(--border)'
                                    : 'none',
                              fontWeight: draft.IconFontWeight,
                              fontFamily: draft.IconFont,
                              fontSize: `${Math.max(8, Math.round(13 * (draft.IconTextScale / 100)))}px`,
                            }}
                          >
                            <OpticalNum
                              className="truncate max-w-full px-0.5"
                              measureKey={`${draft.IconFont}|${draft.IconFontWeight}|${draft.IconTextScale}`}
                            >
                              {customIconDisplay}
                            </OpticalNum>
                          </div>
                        ) : (
                          <div
                            className="w-7 h-7 rounded-[7px] flex items-center justify-center text-[13px] font-bold"
                            style={{
                              background:
                                st.key === 'badge'
                                  ? liveTheme.accent
                                  : st.key === 'white'
                                    ? '#1F2937'
                                    : st.key === 'black'
                                      ? '#E5E7EB'
                                      : state.windowsTheme.systemUsesLightTheme
                                        ? '#E5E7EB'
                                        : '#1F2937',
                              color:
                                st.key === 'badge'
                                  ? liveTheme.accentFg
                                  : st.key === 'white'
                                    ? '#FFFFFF'
                                    : st.key === 'black'
                                      ? '#111827'
                                      : state.windowsTheme.systemUsesLightTheme
                                        ? '#111827'
                                        : '#FFFFFF',
                              border: '1px solid var(--border)',
                            }}
                          >
                            <OpticalNum>{formattedDay}</OpticalNum>
                          </div>
                        )}
                        <span className="text-[10.5px] font-semibold whitespace-nowrap">
                          {st.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Digits selector (applies to all icon styles) */}
                <div
                  className="flex items-center justify-between gap-2 pt-2"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    نوع ارقام آیکون:
                  </span>
                  <div className="flex items-center gap-1">
                    {DIGIT_OPTIONS.map((opt) => {
                      const active =
                        opt.key === 'en'
                          ? draft.IconDigits === 'en'
                          : draft.IconDigits !== 'en';
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => updateDraft('IconDigits', opt.key)}
                          className="px-2.5 py-1 rounded-[8px] text-[10.5px] font-semibold cursor-pointer transition-colors"
                          style={{
                            background: active
                              ? 'var(--accent-soft)'
                              : 'var(--bg-elevated)',
                            color: active
                              ? 'var(--accent-text)'
                              : 'var(--text-muted)',
                            border: active
                              ? '1px solid var(--accent-ring)'
                              : '1px solid var(--border-subtle)',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            </div>
          )}

          {tab === 'display' && (
            <div className="space-y-3.5 animate-fade-slide">
              {/* Visibility Toggles */}
              <section
                className="p-3 rounded-[14px] space-y-2"
                style={{
                  background: 'var(--tile-bg)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <h2 className="text-[12px] font-bold mb-1">
                  موارد قابل نمایش در پاپ‌آپ
                </h2>
                <ToggleRow
                  label="رویدادهای روز"
                  desc="نمایش مناسبت‌های رسمی، جهانی و سفارشی"
                  checked={draft.ShowEvents === 1}
                  onToggle={() =>
                    updateDraft('ShowEvents', draft.ShowEvents === 1 ? 0 : 1)
                  }
                />
                <ToggleRow
                  label="اوقات شرعی"
                  desc="محاسبه دقیق ۸ وقت شرعی"
                  checked={draft.ShowPrayer === 1}
                  onToggle={() =>
                    updateDraft('ShowPrayer', draft.ShowPrayer === 1 ? 0 : 1)
                  }
                />
                <ToggleRow
                  label="تاریخ هجری قمری"
                  desc="نمایش تاریخ قمری در کنار تاریخ شمسی"
                  checked={draft.ShowHijri === 1}
                  onToggle={() =>
                    updateDraft('ShowHijri', draft.ShowHijri === 1 ? 0 : 1)
                  }
                />
                <ToggleRow
                  label="تاریخ میلادی"
                  desc="نمایش تاریخ میلادی (انگلیسی)"
                  checked={draft.ShowGregorian === 1}
                  onToggle={() =>
                    updateDraft(
                      'ShowGregorian',
                      draft.ShowGregorian === 1 ? 0 : 1,
                    )
                  }
                />
              </section>

              {/* City & Hijri Offset */}
              <div className="grid grid-cols-2 gap-3">
                <section
                  className="p-3 rounded-[14px]"
                  style={{
                    background: 'var(--tile-bg)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <label className="text-[12px] font-bold block mb-2">
                    شهر اوقات شرعی
                  </label>
                  <select
                    value={draft.CityIndex}
                    onChange={(e) =>
                      updateDraft('CityIndex', Number(e.target.value))
                    }
                    className="w-full px-3 py-2 rounded-[10px] text-[12px] font-medium outline-none cursor-pointer"
                    style={{
                      background: 'var(--bg-elevated)',
                      color: 'var(--text)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    {state.cities.map((c) => (
                      <option
                        key={c.index}
                        value={c.index}
                        style={{
                          background:
                            liveTheme.scheme === 'dark' ? '#1E222A' : '#FFFFFF',
                          color:
                            liveTheme.scheme === 'dark' ? '#F3F4F6' : '#0F172A',
                        }}
                      >
                        {c.name}
                      </option>
                    ))}
                  </select>
                </section>

                <section
                  className="p-3 rounded-[14px]"
                  style={{
                    background: 'var(--tile-bg)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <label className="text-[12px] font-bold block mb-2">
                    تنظیم دستی تاریخ قمری
                  </label>
                  <div className="grid grid-cols-5 gap-1">
                    {HIJRI_OFFSETS.map((off) => {
                      const active = draft.HijriOffset === off;
                      const label =
                        off > 0
                          ? `+${toPersianDigits(off)}`
                          : toPersianDigits(off);
                      return (
                        <button
                          key={off}
                          type="button"
                          onClick={() => updateDraft('HijriOffset', off)}
                          className="py-2 rounded-[9px] text-[11.5px] font-bold transition-all cursor-pointer ltr-num"
                          style={{
                            background: active
                              ? 'var(--accent)'
                              : 'var(--bg-elevated)',
                            color: active ? 'var(--accent-fg)' : 'var(--text)',
                            border: active
                              ? '1px solid transparent'
                              : '1px solid var(--border-subtle)',
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>

              {/* Prayer Calculation Parameters */}
              <section
                className="p-3 rounded-[14px] space-y-2.5"
                style={{
                  background: 'var(--tile-bg)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-[12px] font-bold">
                    پارامترهای محاسبه اوقات شرعی
                  </h2>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      className="text-[10.5px] font-semibold block mb-1"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      روش محاسبه
                    </label>
                    <select
                      value={draft.PrayerMethod}
                      onChange={(e) =>
                        updateDraft(
                          'PrayerMethod',
                          e.target.value as PrayerMethodId,
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-[9px] text-[11.5px] font-medium outline-none cursor-pointer"
                      style={{
                        background: 'var(--bg-elevated)',
                        color: 'var(--text)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      {PRAYER_METHODS.map((m) => (
                        <option
                          key={m.id}
                          value={m.id}
                          style={{
                            background:
                              liveTheme.scheme === 'dark' ? '#1E222A' : '#FFFFFF',
                            color:
                              liveTheme.scheme === 'dark' ? '#F3F4F6' : '#0F172A',
                          }}
                        >
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      className="text-[10.5px] font-semibold block mb-1"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      قالب ساعت
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { id: '24h' as const, label: '۲۴ ساعته' },
                        { id: '12h' as const, label: '۱۲ ساعته' },
                      ].map((f) => {
                        const active = draft.PrayerFormat === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => updateDraft('PrayerFormat', f.id)}
                            className="py-1.5 rounded-[9px] text-[11px] font-bold transition-all cursor-pointer"
                            style={{
                              background: active
                                ? 'var(--accent)'
                                : 'var(--bg-elevated)',
                              color: active ? 'var(--accent-fg)' : 'var(--text)',
                              border: active
                                ? '1px solid transparent'
                                : '1px solid var(--border)',
                            }}
                          >
                            {f.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Collapsible Advanced Prayer Settings */}
                <div
                  className="pt-1"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <button
                    type="button"
                    onClick={() => setPrayerAdvancedOpen((v) => !v)}
                    className="w-full flex items-center justify-between py-1 text-[11px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>تنظیمات پیشرفته</span>
                    {prayerAdvancedOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {prayerAdvancedOpen && (
                    <div className="grid grid-cols-2 gap-2.5 pt-2 animate-fade-slide">
                      <div>
                        <label
                          className="text-[10.5px] font-semibold block mb-1"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          محاسبه نیمه‌شب
                        </label>
                        <select
                          value={draft.PrayerMidnight}
                          onChange={(e) =>
                            updateDraft(
                              'PrayerMidnight',
                              e.target.value as PrayerMidnightMethod,
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-[9px] text-[11.5px] font-medium outline-none cursor-pointer"
                          style={{
                            background: 'var(--bg-elevated)',
                            color: 'var(--text)',
                            border: '1px solid var(--border)',
                          }}
                        >
                          {MIDNIGHT_METHODS.map((m) => (
                            <option
                              key={m.id}
                              value={m.id}
                              style={{
                                background:
                                  liveTheme.scheme === 'dark' ? '#1E222A' : '#FFFFFF',
                                color:
                                  liveTheme.scheme === 'dark' ? '#F3F4F6' : '#0F172A',
                              }}
                            >
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          className="text-[10.5px] font-semibold block mb-1"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          مذهب وقت عصر
                        </label>
                        <select
                          value={draft.PrayerAsr}
                          onChange={(e) =>
                            updateDraft('PrayerAsr', e.target.value as PrayerAsrMethod)
                          }
                          className="w-full px-2.5 py-1.5 rounded-[9px] text-[11.5px] font-medium outline-none cursor-pointer"
                          style={{
                            background: 'var(--bg-elevated)',
                            color: 'var(--text)',
                            border: '1px solid var(--border)',
                          }}
                        >
                          {ASR_METHODS.map((m) => (
                            <option
                              key={m.id}
                              value={m.id}
                              style={{
                                background:
                                  liveTheme.scheme === 'dark' ? '#1E222A' : '#FFFFFF',
                                color:
                                  liveTheme.scheme === 'dark' ? '#F3F4F6' : '#0F172A',
                              }}
                            >
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          className="text-[10.5px] font-semibold block mb-1"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          عرض‌های جغرافیایی بالا
                        </label>
                        <select
                          value={draft.PrayerHighLats}
                          onChange={(e) =>
                            updateDraft(
                              'PrayerHighLats',
                              e.target.value as PrayerHighLatsMethod,
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-[9px] text-[11.5px] font-medium outline-none cursor-pointer"
                          style={{
                            background: 'var(--bg-elevated)',
                            color: 'var(--text)',
                            border: '1px solid var(--border)',
                          }}
                        >
                          {HIGH_LATS_METHODS.map((m) => (
                            <option
                              key={m.id}
                              value={m.id}
                              style={{
                                background:
                                  liveTheme.scheme === 'dark' ? '#1E222A' : '#FFFFFF',
                                color:
                                  liveTheme.scheme === 'dark' ? '#F3F4F6' : '#0F172A',
                              }}
                            >
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          className="text-[10.5px] font-semibold block mb-1"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          گرد کردن دقیقه
                        </label>
                        <select
                          value={draft.PrayerRounding}
                          onChange={(e) =>
                            updateDraft(
                              'PrayerRounding',
                              e.target.value as PrayerRoundingMethod,
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-[9px] text-[11.5px] font-medium outline-none cursor-pointer"
                          style={{
                            background: 'var(--bg-elevated)',
                            color: 'var(--text)',
                            border: '1px solid var(--border)',
                          }}
                        >
                          {ROUNDING_METHODS.map((m) => (
                            <option
                              key={m.id}
                              value={m.id}
                              style={{
                                background:
                                  liveTheme.scheme === 'dark' ? '#1E222A' : '#FFFFFF',
                                color:
                                  liveTheme.scheme === 'dark' ? '#F3F4F6' : '#0F172A',
                              }}
                            >
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* Hover Delay */}
              <section
                className="p-3 rounded-[14px]"
                style={{
                  background: 'var(--tile-bg)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-[12px] font-bold">
                    تاخیر باز شدن پاپ‌آپ هنگام هاور
                  </h2>
                  <span
                    className="text-[11px]"
                    style={{ color: 'var(--accent-text)' }}
                  >
                    {toPersianDigits(draft.HoverDelayMs)} میلی‌ثانیه
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {DELAY_OPTIONS.map((opt) => {
                    const active = Math.abs(draft.HoverDelayMs - opt.value) <= 125;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateDraft('HoverDelayMs', opt.value)}
                        className="py-2 px-2 rounded-[10px] text-center transition-all cursor-pointer"
                        style={{
                          background: active
                            ? 'var(--accent-soft)'
                            : 'var(--bg-elevated)',
                          border: active
                            ? '1px solid var(--accent-ring)'
                            : '1px solid var(--border-subtle)',
                          color: active ? 'var(--accent-text)' : 'var(--text)',
                        }}
                      >
                        <div className="text-[11.5px] font-bold">
                          {opt.label}
                        </div>
                        <div
                          className="text-[10px] opacity-75"
                          style={{ color: 'var(--text-subtle)' }}
                        >
                          {opt.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {tab === 'system' && (
            <div className="space-y-3.5 animate-fade-slide">
              {/* Events Database Card (persian-calendar/events) */}
              <section
                className="p-3 rounded-[14px] space-y-2.5"
                style={{
                  background: 'var(--tile-bg)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Globe
                      className="w-4 h-4 shrink-0"
                      style={{ color: 'var(--accent-text)' }}
                    />
                    <div className="min-w-0">
                      <h2 className="text-[12px] font-bold">دیتابیس رویدادها</h2>
                      <p
                        className="text-[10.5px] truncate"
                        style={{ color: 'var(--text-subtle)' }}
                      >
                        {state.eventsMeta.source === 'updated'
                          ? 'نسخه بروزرسانی‌شده از GitHub'
                          : 'نسخه بسته‌بندی‌شده در برنامه'}{' '}
                        • {toPersianDigits(state.eventsMeta.count)} رویداد
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => postToHost({ type: 'refreshEvents' })}
                    disabled={state.eventsMeta.updating}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] text-[11px] font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60 shrink-0"
                    style={{
                      background: 'var(--accent-soft)',
                      color: 'var(--accent-text)',
                      border: '1px solid var(--accent-ring)',
                    }}
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${
                        state.eventsMeta.updating ? 'animate-spin' : ''
                      }`}
                    />
                    <span>
                      {state.eventsMeta.updating
                        ? 'در حال بروزرسانی...'
                        : 'بروزرسانی رویدادها'}
                    </span>
                  </button>
                </div>

                {state.eventsMeta.lastError && (
                  <div
                    className="text-[10.5px] px-2.5 py-1.5 rounded-[8px]"
                    style={{
                      background: 'var(--holiday-soft)',
                      color: 'var(--holiday)',
                      border: '1px solid var(--holiday-border)',
                    }}
                  >
                    خطا در بروزرسانی: {state.eventsMeta.lastError}
                  </div>
                )}

                <div
                  className="grid grid-cols-2 gap-2 pt-2"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <MiniToggleCard
                    label="مناسبت‌های ایران"
                    sub="رسمی و ملی"
                    checked={draft.ShowIranEvents === 1}
                    onToggle={() =>
                      updateDraft(
                        'ShowIranEvents',
                        draft.ShowIranEvents === 1 ? 0 : 1,
                      )
                    }
                  />
                  <MiniToggleCard
                    label="ایران باستان"
                    sub="جشن‌ها و آیین‌ها"
                    checked={draft.ShowAncientEvents === 1}
                    onToggle={() =>
                      updateDraft(
                        'ShowAncientEvents',
                        draft.ShowAncientEvents === 1 ? 0 : 1,
                      )
                    }
                  />
                  <MiniToggleCard
                    label="مناسبت‌های جهانی"
                    sub="بین‌المللی و سازمان ملل"
                    checked={draft.ShowInternationalEvents === 1}
                    onToggle={() =>
                      updateDraft(
                        'ShowInternationalEvents',
                        draft.ShowInternationalEvents === 1 ? 0 : 1,
                      )
                    }
                  />
                  <MiniToggleCard
                    label="مناسبت‌های افغانستان"
                    sub="رسمی افغانستان"
                    checked={draft.ShowAfghanistanEvents === 1}
                    onToggle={() =>
                      updateDraft(
                        'ShowAfghanistanEvents',
                        draft.ShowAfghanistanEvents === 1 ? 0 : 1,
                      )
                    }
                  />
                </div>
              </section>

              {/* Custom events.txt */}
              <section
                className="p-3 rounded-[14px] flex items-center justify-between gap-3"
                style={{
                  background: 'var(--tile-bg)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
                    style={{
                      background: 'var(--accent-soft)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[12px] font-bold">
                      رویدادهای سفارشی (events.txt)
                    </div>
                    <div
                      className="text-[10.5px]"
                      style={{ color: 'var(--text-subtle)' }}
                    >
                      {toPersianDigits(state.customEventsCount)} رویداد شخصی
                      بارگذاری شده است
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => postToHost({ type: 'openEventsFile' })}
                  className="px-3 py-1.5 rounded-[9px] text-[11.5px] font-semibold shrink-0 cursor-pointer"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                  }}
                >
                  ویرایش فایل
                </button>
              </section>

              {/* Startup & App Controls */}
              <section
                className="p-3 rounded-[14px] space-y-2.5"
                style={{
                  background: 'var(--tile-bg)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <ToggleRow
                  label="شروع خودکار با ویندوز"
                  desc="اجرای خودکار تقویم شمسی هنگام ورود به ویندوز"
                  checked={state.startupEnabled}
                  onToggle={() =>
                    postToHost({
                      type: 'toggleStartup',
                      enabled: !state.startupEnabled,
                    })
                  }
                />

                <div
                  className="flex items-center gap-2 pt-2"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <button
                    type="button"
                    onClick={() => postToHost({ type: 'reloadApp' })}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>راه‌اندازی مجدد</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => postToHost({ type: 'quitApp' })}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-[10px] text-[11.5px] font-semibold cursor-pointer transition-colors hover:bg-rose-500/20"
                    style={{
                      background: 'var(--holiday-soft)',
                      color: 'var(--holiday)',
                      border: '1px solid var(--holiday-border)',
                    }}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>خروج کامل</span>
                  </button>
                </div>
              </section>
            </div>
          )}
        </main>

        {/* Footer Action Bar */}
        <footer
          className="relative z-10 px-4 py-2.5 flex items-center justify-between shrink-0"
          style={{
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-header)',
          }}
        >
          <span
            className="text-[11px] font-medium"
            style={{ color: dirty ? 'var(--accent-text)' : 'var(--text-subtle)' }}
          >
            {dirty
              ? 'تغییرات ذخیره‌نشده دارید'
              : 'همه تنظیمات همگام است'}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-1.5 rounded-[10px] text-[12px] font-semibold cursor-pointer transition-colors"
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
              }}
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-[10px] text-[12px] font-bold cursor-pointer transition-transform active:scale-95"
              style={{
                background: 'var(--accent)',
                color: 'var(--accent-fg)',
                boxShadow: '0 4px 14px rgba(var(--accent-rgb), 0.35)',
              }}
            >
              <Save className="w-3.5 h-3.5" />
              <span>ذخیره و اعمال</span>
            </button>
          </div>
        </footer>
        {/* Internal Modal: Custom Popup Theme */}
        {customThemeModalOpen && (
          <InternalModal
            title="شخصی‌سازی تم پاپ‌آپ"
            subtitle="برای مشاهده زنده تغییرات، روی آیکون نوار وظیفه هاور کنید"
            onClose={() => setCustomThemeModalOpen(false)}
            footer={
              <div className="flex items-center justify-between w-full gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateDraftMany(CUSTOM_DARK_PALETTE)}
                    className="px-2.5 py-1 rounded-[8px] text-[10.5px] font-semibold cursor-pointer"
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    الگوی تیره
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDraftMany(CUSTOM_LIGHT_PALETTE)}
                    className="px-2.5 py-1 rounded-[8px] text-[10.5px] font-semibold cursor-pointer"
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    الگوی روشن
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setCustomThemeModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-[9px] text-[11.5px] font-bold cursor-pointer"
                  style={{
                    background: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  تایید و بستن
                </button>
              </div>
            }
          >
            <div className="grid grid-cols-2 gap-2.5">
              <ColorField
                label="رنگ اصلی"
                value={draft.CustomAccent}
                onChange={(v) => updateDraft('CustomAccent', v)}
              />
              <ColorField
                label="پس‌زمینه پاپ‌آپ"
                value={draft.CustomBg}
                onChange={(v) => updateDraft('CustomBg', v)}
              />
              <ColorField
                label="پس‌زمینه سرصفحه"
                value={draft.CustomHeaderBg}
                onChange={(v) => updateDraft('CustomHeaderBg', v)}
              />
              <ColorField
                label="رنگ متن اصلی"
                value={draft.CustomText}
                onChange={(v) => updateDraft('CustomText', v)}
              />
              <ColorField
                label="رنگ متن فرعی"
                value={draft.CustomMutedText}
                onChange={(v) => updateDraft('CustomMutedText', v)}
              />
              <ColorField
                label="پس‌زمینه کارت‌ها"
                value={draft.CustomTileBg}
                onChange={(v) => updateDraft('CustomTileBg', v)}
              />
              <ColorField
                label="رنگ حاشیه"
                value={draft.CustomBorder}
                onChange={(v) => updateDraft('CustomBorder', v)}
              />
            </div>
          </InternalModal>
        )}

        {/* Internal Modal: Custom Taskbar Icon */}
        {customIconModalOpen && (
          <InternalModal
            title="شخصی‌سازی آیکون نوار وظیفه"
            subtitle="تنظیم متن، رنگ، فونت، اندازه و پس‌زمینه آیکون"
            onClose={() => setCustomIconModalOpen(false)}
            footer={
              <div className="flex items-center justify-between w-full gap-2">
                <button
                  type="button"
                  onClick={() => updateDraftMany(DEFAULT_CUSTOM_ICON)}
                  className="px-2.5 py-1 rounded-[8px] text-[10.5px] font-semibold cursor-pointer"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                  }}
                >
                  بازنشانی پیش‌فرض
                </button>
                <button
                  type="button"
                  onClick={() => setCustomIconModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-[9px] text-[11.5px] font-bold cursor-pointer"
                  style={{
                    background: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  تایید و بستن
                </button>
              </div>
            }
          >
            <div className="space-y-3">
              {/* Dual dark/light taskbar preview chips */}
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'روی نوار وظیفه تیره', bg: '#1F2937', fg: '#D1D5DB' },
                  { label: 'روی نوار وظیفه روشن', bg: '#E5E7EB', fg: '#374151' },
                ].map((bar) => (
                  <div
                    key={bar.label}
                    className="flex items-center justify-between px-3 py-2 rounded-[10px]"
                    style={{
                      background: bar.bg,
                      color: bar.fg,
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <span className="text-[10px] font-medium">{bar.label}</span>
                    <div
                      className="w-8 h-8 flex items-center justify-center overflow-hidden"
                      style={{
                        background:
                          draft.IconBgShape === 'none'
                            ? 'transparent'
                            : draft.IconBgColor,
                        color: draft.IconTextColor,
                        borderRadius:
                          draft.IconBgShape === 'circle'
                            ? '9999px'
                            : draft.IconBgShape === 'square'
                              ? `${Math.round((draft.IconBgRadius / 100) * 32)}px`
                              : '0px',
                        border:
                          draft.IconBgShape !== 'none' &&
                          draft.IconBorderEnabled === 1
                            ? `2px solid ${draft.IconBorderColor}`
                            : 'none',
                        fontWeight: draft.IconFontWeight,
                        fontFamily: draft.IconFont,
                        fontSize: `${Math.max(9, Math.round(18 * (draft.IconTextScale / 100)))}px`,
                      }}
                    >
                      <OpticalNum
                        measureKey={`${draft.IconFont}|${draft.IconFontWeight}|${draft.IconTextScale}`}
                      >
                        {customIconDisplay}
                      </OpticalNum>
                    </div>
                  </div>
                ))}
              </div>

              {/* Text & Digits */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    className="text-[10.5px] font-semibold block mb-1"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    متن دلخواه (خالی = روز جاری)
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={draft.IconCustomText}
                    placeholder={formattedDay}
                    onChange={(e) =>
                      updateDraft('IconCustomText', e.target.value.slice(0, 4))
                    }
                    className="w-full px-2.5 py-1.5 rounded-[9px] text-[12px] font-medium outline-none"
                    style={{
                      background: 'var(--bg-elevated)',
                      color: 'var(--text)',
                      border: '1px solid var(--border)',
                    }}
                  />
                </div>
                <div>
                  <label
                    className="text-[10.5px] font-semibold block mb-1"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    نوع ارقام
                  </label>
                  <div className="grid grid-cols-2 gap-1">
                    {DIGIT_OPTIONS.map((opt) => {
                      const active =
                        opt.key === 'en'
                          ? draft.IconDigits === 'en'
                          : draft.IconDigits !== 'en';
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => updateDraft('IconDigits', opt.key)}
                          className="py-1.5 rounded-[8px] text-[10.5px] font-semibold cursor-pointer transition-colors"
                          style={{
                            background: active
                              ? 'var(--accent-soft)'
                              : 'var(--bg-elevated)',
                            color: active
                              ? 'var(--accent-text)'
                              : 'var(--text-muted)',
                            border: active
                              ? '1px solid var(--accent-ring)'
                              : '1px solid var(--border-subtle)',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Font (50%), Weight (25%), Size (25%) */}
              <div className="grid grid-cols-[2fr_1fr_1fr] gap-2.5 items-end">
                <div>
                  <label
                    className="text-[10.5px] font-semibold block mb-1"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    فونت
                  </label>
                  <select
                    value={draft.IconFont}
                    onChange={(e) =>
                      updateDraft('IconFont', e.target.value as IconFont)
                    }
                    className="w-full h-[34px] px-2 rounded-[9px] text-[11.5px] font-medium outline-none cursor-pointer"
                    style={{
                      background: 'var(--bg-elevated)',
                      color: 'var(--text)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    {ICON_FONTS.map((f) => (
                      <option
                        key={f}
                        value={f}
                        style={{
                          background:
                            liveTheme.scheme === 'dark' ? '#1E222A' : '#FFFFFF',
                          color:
                            liveTheme.scheme === 'dark' ? '#F3F4F6' : '#0F172A',
                        }}
                      >
                        {f}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    className="text-[10.5px] font-semibold block mb-1"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    ضخامت فونت
                  </label>
                  <select
                    value={draft.IconFontWeight}
                    onChange={(e) =>
                      updateDraft('IconFontWeight', Number(e.target.value))
                    }
                    className="w-full h-[34px] px-2 rounded-[9px] text-[11.5px] font-medium outline-none cursor-pointer"
                    style={{
                      background: 'var(--bg-elevated)',
                      color: 'var(--text)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    {FONT_WEIGHT_OPTIONS.map((w) => (
                      <option
                        key={w.value}
                        value={w.value}
                        style={{
                          background:
                            liveTheme.scheme === 'dark' ? '#1E222A' : '#FFFFFF',
                          color:
                            liveTheme.scheme === 'dark' ? '#F3F4F6' : '#0F172A',
                        }}
                      >
                        {w.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    className="text-[10.5px] font-semibold block mb-1"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    اندازه متن
                  </label>
                  <div
                    className="h-[34px] flex items-center gap-1 px-2 rounded-[9px]"
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <input
                      type="number"
                      dir="ltr"
                      min={50}
                      max={100}
                      step={1}
                      value={draft.IconTextScale}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        if (!Number.isNaN(raw)) {
                          updateDraft('IconTextScale', Math.max(50, Math.min(100, Math.round(raw))));
                        }
                      }}
                      className="w-full bg-transparent text-[11.5px] font-medium outline-none ltr-num"
                      style={{ color: 'var(--text)' }}
                    />
                    <span
                      className="text-[10.5px] shrink-0"
                      style={{ color: 'var(--text-subtle)' }}
                    >
                      %
                    </span>
                  </div>
                </div>
              </div>

              {/* Text color & Background shape */}
              <div className="grid grid-cols-2 gap-2.5 items-end">
                <ColorField
                  label="رنگ متن"
                  value={draft.IconTextColor}
                  onChange={(v) => updateDraft('IconTextColor', v)}
                />
                <div>
                  <label
                    className="text-[10.5px] font-semibold block mb-1"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    شکل پس‌زمینه
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {BG_SHAPE_OPTIONS.map((opt) => {
                      const active = draft.IconBgShape === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => updateDraft('IconBgShape', opt.key)}
                          className="py-1.5 rounded-[8px] text-[10.5px] font-semibold cursor-pointer transition-colors"
                          style={{
                            background: active
                              ? 'var(--accent-soft)'
                              : 'var(--bg-elevated)',
                            color: active
                              ? 'var(--accent-text)'
                              : 'var(--text-muted)',
                            border: active
                              ? '1px solid var(--accent-ring)'
                              : '1px solid var(--border-subtle)',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Background options */}
              {draft.IconBgShape !== 'none' && (
                <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
                  <div className="grid grid-cols-2 gap-2.5 items-end">
                    <ColorField
                      label="رنگ پس‌زمینه"
                      value={draft.IconBgColor}
                      onChange={(v) => updateDraft('IconBgColor', v)}
                    />
                    {draft.IconBgShape === 'square' && (
                      <div>
                        <label
                          className="text-[10.5px] font-semibold block mb-1"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          گردی گوشه
                        </label>
                        <div
                          className="h-[34px] flex items-center gap-1.5 px-2.5 rounded-[9px]"
                          style={{
                            background: 'var(--bg-elevated)',
                            border: '1px solid var(--border)',
                          }}
                        >
                          <input
                            type="number"
                            dir="ltr"
                            min={0}
                            max={50}
                            step={1}
                            value={draft.IconBgRadius}
                            onChange={(e) => {
                              const raw = Number(e.target.value);
                              if (!Number.isNaN(raw)) {
                                updateDraft('IconBgRadius', Math.max(0, Math.min(50, Math.round(raw))));
                              }
                            }}
                            className="w-full bg-transparent text-[11.5px] font-medium outline-none ltr-num"
                            style={{ color: 'var(--text)' }}
                          />
                          <span
                            className="text-[10.5px] shrink-0"
                            style={{ color: 'var(--text-subtle)' }}
                          >
                            %
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 items-end">
                    <div>
                      <label
                        className="text-[10.5px] font-semibold block mb-1"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        حاشیه
                      </label>
                      <div
                        className="h-[34px] flex items-center justify-between px-2.5 rounded-[9px]"
                        style={{
                          background: 'var(--bg-elevated)',
                          border: '1px solid var(--border)',
                        }}
                      >
                        <span className="text-[11px] font-semibold">
                          حاشیه دور آیکون
                        </span>
                        <ToggleSwitch
                        checked={draft.IconBorderEnabled === 1}
                        onToggle={() =>
                          updateDraft(
                            'IconBorderEnabled',
                            draft.IconBorderEnabled === 1 ? 0 : 1,
                          )
                        }
                      />
                      </div>
                    </div>
                    {draft.IconBorderEnabled === 1 && (
                      <ColorField
                        label="رنگ حاشیه"
                        value={draft.IconBorderColor}
                        onChange={(v) => updateDraft('IconBorderColor', v)}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          </InternalModal>
        )}
      </div>
    </div>
  );
};

/* ---------- Small UI Helpers ---------- */

const ToggleSwitch: React.FC<{ checked: boolean; onToggle: () => void }> = ({
  checked,
  onToggle,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={onToggle}
    className="toggle-track relative w-9 h-5 rounded-full shrink-0 cursor-pointer p-0.5 flex items-center"
    style={{
      background: checked ? 'var(--accent)' : 'var(--bg-elevated)',
      border: checked ? '1px solid var(--accent)' : '1px solid var(--border)',
    }}
  >
    <span
      className="toggle-thumb block w-3.5 h-3.5 rounded-full shadow-sm"
      style={{
        background: checked ? 'var(--accent-fg)' : 'var(--text-muted)',
        transform: checked ? 'translateX(-16px)' : 'translateX(0)',
      }}
    />
  </button>
);

const ToggleRow: React.FC<{
  label: string;
  desc?: string;
  checked: boolean;
  onToggle: () => void;
}> = ({ label, desc, checked, onToggle }) => (
  <div
    onClick={onToggle}
    className="flex items-center justify-between gap-3 py-1 cursor-pointer group"
  >
    <div className="min-w-0">
      <div className="text-[12px] font-semibold group-hover:opacity-90">
        {label}
      </div>
      {desc && (
        <div
          className="text-[10.5px] truncate"
          style={{ color: 'var(--text-subtle)' }}
        >
          {desc}
        </div>
      )}
    </div>
    <ToggleSwitch checked={checked} onToggle={onToggle} />
  </div>
);

const InternalModal: React.FC<{
  title: string;
  subtitle?: string;
  onClose: () => void;
  footer: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, onClose, footer, children }) => (
  <div
    className="absolute inset-0 z-50 flex items-center justify-center p-4"
    style={{
      background: 'rgba(0, 0, 0, 0.52)',
      backdropFilter: 'blur(6px)',
    }}
    onMouseDown={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div
      className="w-full max-w-[490px] max-h-full flex flex-col rounded-[16px] overflow-hidden animate-fade-slide shadow-2xl"
      style={{
        background: 'var(--bg)',
        border: '1px solid var(--border)',
        color: 'var(--text)',
      }}
    >
      <div
        className="px-4 py-2.5 flex items-center justify-between shrink-0"
        style={{
          background: 'var(--bg-header)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        <div>
          <h3 className="text-[12.5px] font-bold leading-tight">{title}</h3>
          {subtitle && (
            <p
              className="text-[10px] mt-0.5"
              style={{ color: 'var(--text-subtle)' }}
            >
              {subtitle}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          title="بستن"
          className="w-7 h-7 rounded-[8px] flex items-center justify-center cursor-pointer hover:bg-rose-500/15 hover:text-rose-500 transition-colors"
          style={{ color: 'var(--text-muted)' }}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-3.5 overflow-y-auto calentray-scroll flex-1">
        {children}
      </div>
      <div
        className="px-4 py-2.5 shrink-0 flex items-center"
        style={{
          background: 'var(--bg-header)',
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        {footer}
      </div>
    </div>
  </div>
);

const MiniToggleCard: React.FC<{
  label: string;
  sub: string;
  checked: boolean;
  swatch?: string;
  onToggle: () => void;
}> = ({ label, sub, checked, swatch, onToggle }) => (
  <div
    onClick={onToggle}
    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] cursor-pointer transition-all"
    style={{
      background: checked ? 'var(--accent-soft)' : 'var(--bg-elevated)',
      border: checked
        ? '1px solid var(--accent-ring)'
        : '1px solid var(--border-subtle)',
    }}
  >
    <div className="min-w-0">
      <div className="text-[11px] font-bold flex items-center gap-1.5 truncate">
        {swatch && (
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/40"
            style={{ background: swatch }}
          />
        )}
        <span className="truncate">{label}</span>
      </div>
      <div
        className="text-[9.5px] truncate"
        style={{ color: 'var(--text-subtle)' }}
      >
        {sub}
      </div>
    </div>
    <span
      className="w-4 h-4 rounded-full shrink-0 flex items-center justify-center"
      style={{
        background: checked ? 'var(--accent)' : 'transparent',
        border: checked ? 'none' : '1px solid var(--border)',
        color: 'var(--accent-fg)',
      }}
    >
      {checked && <Check className="w-2.5 h-2.5" />}
    </span>
  </div>
);
