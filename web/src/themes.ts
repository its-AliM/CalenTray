import type { AppConfig, PopupThemeId, WindowsTheme } from './types';

export interface ThemePreset {
  id: PopupThemeId;
  name: string;
  subtitle: string;
  accentLight: string;
  accentDark: string;
  swatchGradient: [string, string];
  /** Surface tokens for light / dark modes */
  surface: {
    light: {
      bg: string;
      bgElevated: string;
      bgHeader: string;
      border: string;
      borderSubtle: string;
      text: string;
      textMuted: string;
      textSubtle: string;
      glowA: string;
      glowB: string;
      shadow: string;
      tileBg: string;
      headerText: string;
      headerMuted: string;
      headerUseAccent: boolean;
    };
    dark: {
      bg: string;
      bgElevated: string;
      bgHeader: string;
      border: string;
      borderSubtle: string;
      text: string;
      textMuted: string;
      textSubtle: string;
      glowA: string;
      glowB: string;
      shadow: string;
      tileBg: string;
      headerText: string;
      headerMuted: string;
      headerUseAccent: boolean;
    };
  };
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'fluent',
    name: 'فلورنت ویندوز',
    subtitle: 'شیشه‌ای و هماهنگ با Windows 11',
    accentLight: '#0067C0',
    accentDark: '#60CDFF',
    swatchGradient: ['#38bdf8', '#2563eb'],
    surface: {
      light: {
        bg: 'rgba(248, 249, 252, 0.96)',
        bgElevated: 'rgba(255, 255, 255, 0.92)',
        bgHeader: 'rgba(255, 255, 255, 0.72)',
        border: 'rgba(15, 23, 42, 0.10)',
        borderSubtle: 'rgba(15, 23, 42, 0.06)',
        text: '#0F172A',
        textMuted: '#475569',
        textSubtle: '#64748B',
        glowA: '0.18',
        glowB: '0.09',
        shadow: '0 22px 48px -12px rgba(15, 23, 42, 0.22), 0 4px 12px rgba(15, 23, 42, 0.08)',
        tileBg: 'rgba(255, 255, 255, 0.78)',
        headerText: '#0F172A',
        headerMuted: '#475569',
        headerUseAccent: false,
      },
      dark: {
        bg: 'rgba(28, 30, 36, 0.96)',
        bgElevated: 'rgba(40, 43, 52, 0.76)',
        bgHeader: 'rgba(255, 255, 255, 0.035)',
        border: 'rgba(255, 255, 255, 0.11)',
        borderSubtle: 'rgba(255, 255, 255, 0.07)',
        text: '#F3F4F6',
        textMuted: '#A1A8B6',
        textSubtle: '#7B8494',
        glowA: '0.22',
        glowB: '0.10',
        shadow: '0 24px 52px -12px rgba(0, 0, 0, 0.62), 0 6px 16px rgba(0, 0, 0, 0.35)',
        tileBg: 'rgba(255, 255, 255, 0.045)',
        headerText: '#FFFFFF',
        headerMuted: '#B4BCCB',
        headerUseAccent: false,
      },
    },
  },
  {
    id: 'teal',
    name: 'فیروزه‌ای اصیل',
    subtitle: 'بازطراحی مدرن تم کلاسیک شمسی',
    accentLight: '#0F766E',
    accentDark: '#2DD4BF',
    swatchGradient: ['#14b8a6', '#0f766e'],
    surface: {
      light: {
        bg: '#F4FBFA',
        bgElevated: '#FFFFFF',
        bgHeader: 'var(--accent)',
        border: 'rgba(15, 118, 110, 0.14)',
        borderSubtle: 'rgba(15, 118, 110, 0.08)',
        text: '#0F1F1E',
        textMuted: '#3E5B58',
        textSubtle: '#617C79',
        glowA: '0.22',
        glowB: '0.12',
        shadow: '0 22px 44px -14px rgba(15, 118, 110, 0.25), 0 4px 12px rgba(15, 23, 42, 0.08)',
        tileBg: 'rgba(255, 255, 255, 0.90)',
        headerText: 'var(--accent-fg)',
        headerMuted: 'var(--accent-fg-muted)',
        headerUseAccent: true,
      },
      dark: {
        bg: '#0E1918',
        bgElevated: '#152524',
        bgHeader: 'rgba(var(--accent-rgb), 0.18)',
        border: 'rgba(var(--accent-rgb), 0.22)',
        borderSubtle: 'rgba(255, 255, 255, 0.07)',
        text: '#ECFEFF',
        textMuted: '#A7CBC7',
        textSubtle: '#6E9490',
        glowA: '0.28',
        glowB: '0.14',
        shadow: '0 24px 52px -12px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(var(--accent-rgb), 0.12)',
        tileBg: 'rgba(255, 255, 255, 0.04)',
        headerText: '#FFFFFF',
        headerMuted: 'rgba(255, 255, 255, 0.72)',
        headerUseAccent: false,
      },
    },
  },
  {
    id: 'aurora',
    name: 'شفق مدرن',
    subtitle: 'هاله نوری نرم و رنگ‌آمیزی زنده',
    accentLight: '#6D28D9',
    accentDark: '#A78BFA',
    swatchGradient: ['#8b5cf6', '#06b6d4'],
    surface: {
      light: {
        bg: 'linear-gradient(160deg, #FBF8FF 0%, #F0F9FF 100%)',
        bgElevated: 'rgba(255, 255, 255, 0.84)',
        bgHeader: 'rgba(255, 255, 255, 0.48)',
        border: 'rgba(109, 40, 217, 0.13)',
        borderSubtle: 'rgba(15, 23, 42, 0.06)',
        text: '#1E1B4B',
        textMuted: '#4C4A78',
        textSubtle: '#6B6A94',
        glowA: '0.26',
        glowB: '0.18',
        shadow: '0 24px 50px -14px rgba(109, 40, 217, 0.20), 0 4px 12px rgba(15, 23, 42, 0.07)',
        tileBg: 'rgba(255, 255, 255, 0.72)',
        headerText: '#1E1B4B',
        headerMuted: '#4C4A78',
        headerUseAccent: false,
      },
      dark: {
        bg: 'linear-gradient(165deg, #131126 0%, #0E1726 100%)',
        bgElevated: 'rgba(255, 255, 255, 0.055)',
        bgHeader: 'rgba(var(--accent-rgb), 0.12)',
        border: 'rgba(var(--accent-rgb), 0.24)',
        borderSubtle: 'rgba(255, 255, 255, 0.08)',
        text: '#F5F3FF',
        textMuted: '#B8B5D8',
        textSubtle: '#7F7CA8',
        glowA: '0.32',
        glowB: '0.20',
        shadow: '0 26px 56px -12px rgba(0, 0, 0, 0.72)',
        tileBg: 'rgba(255, 255, 255, 0.045)',
        headerText: '#FFFFFF',
        headerMuted: 'rgba(255, 255, 255, 0.74)',
        headerUseAccent: false,
      },
    },
  },
  {
    id: 'midnight',
    name: 'کربنی مینیمال',
    subtitle: 'ساده، شارپ و با کنتراست بالا',
    accentLight: '#18181B',
    accentDark: '#E4E4E7',
    swatchGradient: ['#3f3f46', '#18181b'],
    surface: {
      light: {
        bg: '#FFFFFF',
        bgElevated: '#F4F4F5',
        bgHeader: '#FAFAFA',
        border: 'rgba(24, 24, 27, 0.14)',
        borderSubtle: 'rgba(24, 24, 27, 0.08)',
        text: '#09090B',
        textMuted: '#52525B',
        textSubtle: '#71717A',
        glowA: '0.07',
        glowB: '0.04',
        shadow: '0 20px 44px -14px rgba(0, 0, 0, 0.18), 0 2px 8px rgba(0, 0, 0, 0.06)',
        tileBg: '#F4F4F5',
        headerText: '#09090B',
        headerMuted: '#52525B',
        headerUseAccent: false,
      },
      dark: {
        bg: '#0C0C0E',
        bgElevated: '#16161A',
        bgHeader: '#121216',
        border: 'rgba(255, 255, 255, 0.12)',
        borderSubtle: 'rgba(255, 255, 255, 0.07)',
        text: '#FAFAFA',
        textMuted: '#A1A1AA',
        textSubtle: '#71717A',
        glowA: '0.10',
        glowB: '0.05',
        shadow: '0 24px 52px -12px rgba(0, 0, 0, 0.80)',
        tileBg: '#16161A',
        headerText: '#FAFAFA',
        headerMuted: '#A1A1AA',
        headerUseAccent: false,
      },
    },
  },
  {
    id: 'sunset',
    name: 'زعفران و کهربا',
    subtitle: 'گرمای طلایی الهام‌گرفته از کاشی‌کاری',
    accentLight: '#B45309',
    accentDark: '#F59E0B',
    swatchGradient: ['#f59e0b', '#c2410c'],
    surface: {
      light: {
        bg: '#FFFBF3',
        bgElevated: '#FFFFFF',
        bgHeader: 'rgba(var(--accent-rgb), 0.10)',
        border: 'rgba(180, 83, 9, 0.15)',
        borderSubtle: 'rgba(180, 83, 9, 0.08)',
        text: '#291D0A',
        textMuted: '#6B5130',
        textSubtle: '#8C704A',
        glowA: '0.20',
        glowB: '0.11',
        shadow: '0 22px 46px -14px rgba(180, 83, 9, 0.22), 0 4px 12px rgba(15, 23, 42, 0.07)',
        tileBg: 'rgba(255, 255, 255, 0.88)',
        headerText: '#291D0A',
        headerMuted: '#6B5130',
        headerUseAccent: false,
      },
      dark: {
        bg: '#19140E',
        bgElevated: '#241C14',
        bgHeader: 'rgba(var(--accent-rgb), 0.14)',
        border: 'rgba(var(--accent-rgb), 0.24)',
        borderSubtle: 'rgba(255, 255, 255, 0.07)',
        text: '#FEF7EC',
        textMuted: '#D4BFA2',
        textSubtle: '#998265',
        glowA: '0.26',
        glowB: '0.13',
        shadow: '0 24px 52px -12px rgba(0, 0, 0, 0.68)',
        tileBg: 'rgba(255, 255, 255, 0.04)',
        headerText: '#FFF8EB',
        headerMuted: 'rgba(254, 243, 199, 0.72)',
        headerUseAccent: false,
      },
    },
  },
  {
    id: 'ocean',
    name: 'لاجوردی',
    subtitle: 'آبی عمیق و آرامش‌بخش ایرانی',
    accentLight: '#1D4ED8',
    accentDark: '#60A5FA',
    swatchGradient: ['#3b82f6', '#1e3a8a'],
    surface: {
      light: {
        bg: '#F4F8FF',
        bgElevated: '#FFFFFF',
        bgHeader: 'rgba(var(--accent-rgb), 0.09)',
        border: 'rgba(29, 78, 216, 0.14)',
        borderSubtle: 'rgba(29, 78, 216, 0.08)',
        text: '#0F1C3A',
        textMuted: '#42557D',
        textSubtle: '#64769E',
        glowA: '0.20',
        glowB: '0.11',
        shadow: '0 22px 46px -14px rgba(29, 78, 216, 0.20), 0 4px 12px rgba(15, 23, 42, 0.08)',
        tileBg: 'rgba(255, 255, 255, 0.90)',
        headerText: '#0F1C3A',
        headerMuted: '#42557D',
        headerUseAccent: false,
      },
      dark: {
        bg: '#0C1424',
        bgElevated: '#131F36',
        bgHeader: 'rgba(var(--accent-rgb), 0.15)',
        border: 'rgba(var(--accent-rgb), 0.24)',
        borderSubtle: 'rgba(255, 255, 255, 0.08)',
        text: '#EFF6FF',
        textMuted: '#ABC0DF',
        textSubtle: '#7088AD',
        glowA: '0.28',
        glowB: '0.14',
        shadow: '0 24px 52px -12px rgba(0, 0, 0, 0.72)',
        tileBg: 'rgba(255, 255, 255, 0.045)',
        headerText: '#FFFFFF',
        headerMuted: 'rgba(219, 234, 254, 0.74)',
        headerUseAccent: false,
      },
    },
  },
  {
    id: 'rose',
    name: 'گلاب و ارغوان',
    subtitle: 'ظریف و چشم‌نواز با تُن گرم',
    accentLight: '#BE123C',
    accentDark: '#FB7185',
    swatchGradient: ['#f43f5e', '#9f1239'],
    surface: {
      light: {
        bg: '#FFF6F8',
        bgElevated: '#FFFFFF',
        bgHeader: 'rgba(var(--accent-rgb), 0.09)',
        border: 'rgba(190, 18, 60, 0.14)',
        borderSubtle: 'rgba(190, 18, 60, 0.08)',
        text: '#2B0D18',
        textMuted: '#6E4251',
        textSubtle: '#8F6472',
        glowA: '0.19',
        glowB: '0.10',
        shadow: '0 22px 46px -14px rgba(190, 18, 60, 0.18), 0 4px 12px rgba(15, 23, 42, 0.07)',
        tileBg: 'rgba(255, 255, 255, 0.88)',
        headerText: '#2B0D18',
        headerMuted: '#6E4251',
        headerUseAccent: false,
      },
      dark: {
        bg: '#1A1016',
        bgElevated: '#261720',
        bgHeader: 'rgba(var(--accent-rgb), 0.15)',
        border: 'rgba(var(--accent-rgb), 0.24)',
        borderSubtle: 'rgba(255, 255, 255, 0.08)',
        text: '#FFF1F2',
        textMuted: '#D6B0BC',
        textSubtle: '#99727E',
        glowA: '0.26',
        glowB: '0.13',
        shadow: '0 24px 52px -12px rgba(0, 0, 0, 0.72)',
        tileBg: 'rgba(255, 255, 255, 0.04)',
        headerText: '#FFFFFF',
        headerMuted: 'rgba(255, 228, 230, 0.72)',
        headerUseAccent: false,
      },
    },
  },
];

export function getThemePreset(id: PopupThemeId): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === id) ?? THEME_PRESETS[0];
}

// ---------- Color math ----------
export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const { r, g, b } = hexToRgba(hex);
  return { r, g, b };
}

export function hexToRgba(hex: string): { r: number; g: number; b: number; a: number } {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 8) {
    const n = parseInt(clean, 16);
    if (!Number.isNaN(n)) {
      return {
        r: (n >>> 24) & 255,
        g: (n >>> 16) & 255,
        b: (n >>> 8) & 255,
        a: (n & 255) / 255,
      };
    }
  }
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return { r: 15, g: 118, b: 110, a: 1 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
}

export function rgbaToHex(r: number, g: number, b: number, a = 1): string {
  const base = rgbToHex(r, g, b);
  const alphaByte = Math.max(0, Math.min(255, Math.round(a * 255)));
  if (alphaByte >= 255) return base.toUpperCase();
  return `${base}${alphaByte.toString(16).padStart(2, '0')}`.toUpperCase();
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return { h, s, l };
}

function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r: number;
  let g: number;
  let b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return { r: r * 255, g: g * 255, b: b * 255 };
}

/** Ensure accent stays legible on dark or light surfaces */
export function adaptAccentForScheme(hex: string, scheme: 'light' | 'dark'): string {
  const { r, g, b } = hexToRgb(hex);
  const hsl = rgbToHsl(r, g, b);
  if (scheme === 'dark') {
    const targetL = Math.max(0.58, Math.min(0.76, hsl.l < 0.55 ? hsl.l + 0.22 : hsl.l));
    const rgb = hslToRgb(hsl.h, Math.min(0.9, hsl.s === 0 ? 0 : Math.max(0.45, hsl.s)), targetL);
    return rgbToHex(rgb.r, rgb.g, rgb.b);
  } else {
    const targetL = Math.min(0.46, Math.max(0.28, hsl.l > 0.55 ? hsl.l - 0.18 : hsl.l));
    const rgb = hslToRgb(hsl.h, Math.min(0.9, hsl.s === 0 ? 0 : Math.max(0.42, hsl.s)), targetL);
    return rgbToHex(rgb.r, rgb.g, rgb.b);
  }
}

export function getContrastForeground(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  // Relative luminance (WCAG)
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#0F172A' : '#FFFFFF';
}

export interface ResolvedTheme {
  preset: ThemePreset;
  scheme: 'light' | 'dark';
  accent: string;
  accentRaw: string;
  accentText: string;
  accentSoft: string;
  accentRing: string;
  accentStrong: string;
  accentRgb: string;
  accentFg: string;
  accentFgMuted: string;
  usingWinScheme: boolean;
  usingWinAccent: boolean;
  cssVars: Record<string, string>;
}

export function resolveTheme(
  config: Pick<
    AppConfig,
    | 'PopupTheme'
    | 'SyncWinScheme'
    | 'SyncWinAccent'
    | 'ColorScheme'
    | 'CustomAccent'
    | 'CustomBg'
    | 'CustomHeaderBg'
    | 'CustomText'
    | 'CustomMutedText'
    | 'CustomTileBg'
    | 'CustomBorder'
  >,
  win: WindowsTheme,
): ResolvedTheme {
  const usingWinScheme = config.SyncWinScheme === 1;
  const usingWinAccent = config.SyncWinAccent === 1;
  const useCustom = !usingWinAccent && config.PopupTheme === 'custom';
  const preset = getThemePreset(useCustom ? 'fluent' : config.PopupTheme);

  const scheme: 'light' | 'dark' = usingWinScheme
    ? win.appsUseLightTheme
      ? 'light'
      : 'dark'
    : config.ColorScheme === 'light'
      ? 'light'
      : 'dark';

  const baseAccent = usingWinAccent
    ? win.accentColor || preset.accentLight
    : useCustom
      ? config.CustomAccent || '#0F766E'
      : scheme === 'dark'
        ? preset.accentDark
        : preset.accentLight;

  const accent = baseAccent;

  const accentText = usingWinAccent
    ? adaptAccentForScheme(baseAccent, scheme)
    : useCustom
      ? config.CustomAccent || '#0F766E'
      : scheme === 'dark'
        ? preset.accentDark
        : preset.accentLight;

  const { r, g, b } = hexToRgb(accent);
  const textRgb = hexToRgb(accentText);
  const accentRgb = `${r}, ${g}, ${b}`;
  const accentTextRgb = `${textRgb.r}, ${textRgb.g}, ${textRgb.b}`;

  const accentFg = getContrastForeground(accent);
  const accentFgMuted =
    accentFg === '#FFFFFF' ? 'rgba(255,255,255,0.78)' : 'rgba(15,23,42,0.72)';

  const baseSurface = preset.surface[scheme];
  const surface = useCustom
    ? {
        ...baseSurface,
        bg: config.CustomBg || baseSurface.bg,
        bgElevated: config.CustomTileBg || baseSurface.bgElevated,
        bgHeader: config.CustomHeaderBg || baseSurface.bgHeader,
        border: config.CustomBorder || baseSurface.border,
        borderSubtle: config.CustomBorder || baseSurface.borderSubtle,
        text: config.CustomText || baseSurface.text,
        textMuted: config.CustomMutedText || baseSurface.textMuted,
        textSubtle: config.CustomMutedText || baseSurface.textSubtle,
        tileBg: config.CustomTileBg || baseSurface.tileBg,
        headerText: config.CustomText || baseSurface.headerText,
        headerMuted: config.CustomMutedText || baseSurface.headerMuted,
        headerUseAccent: false,
      }
    : baseSurface;
  const accentSoft =
    scheme === 'dark'
      ? `rgba(${accentTextRgb}, 0.14)`
      : `rgba(${accentRgb}, 0.10)`;
  const accentRing =
    scheme === 'dark'
      ? `rgba(${accentTextRgb}, 0.34)`
      : `rgba(${accentRgb}, 0.28)`;
  const accentStrong =
    scheme === 'dark'
      ? `rgba(${accentTextRgb}, 0.24)`
      : `rgba(${accentRgb}, 0.16)`;

  const cssVars: Record<string, string> = {
    '--bg': surface.bg,
    '--bg-elevated': surface.bgElevated,
    '--bg-header': surface.bgHeader,
    '--border': surface.border,
    '--border-subtle': surface.borderSubtle,
    '--text': surface.text,
    '--text-muted': surface.textMuted,
    '--text-subtle': surface.textSubtle,
    '--tile-bg': surface.tileBg,
    '--header-text': surface.headerText,
    '--header-muted': surface.headerMuted,
    '--shadow': surface.shadow,
    '--accent': accent,
    '--accent-text': accentText,
    '--accent-rgb': accentRgb,
    '--accent-text-rgb': accentTextRgb,
    '--accent-fg': accentFg,
    '--accent-fg-muted': accentFgMuted,
    '--accent-soft': accentSoft,
    '--accent-strong': accentStrong,
    '--accent-ring': accentRing,
    '--glow-a': surface.glowA,
    '--glow-b': surface.glowB,
    '--holiday': scheme === 'dark' ? '#FB7185' : '#E11D48',
    '--holiday-soft':
      scheme === 'dark' ? 'rgba(251, 113, 133, 0.15)' : 'rgba(225, 29, 72, 0.09)',
    '--holiday-border':
      scheme === 'dark' ? 'rgba(251, 113, 133, 0.28)' : 'rgba(225, 29, 72, 0.22)',
  };

  return {
    preset: useCustom
      ? {
          ...preset,
          id: 'custom',
          name: 'شخصی‌سازی‌شده',
          subtitle: 'رنگ‌بندی دستی',
        }
      : preset,
    scheme,
    accent,
    accentRaw: baseAccent,
    accentText,
    accentSoft,
    accentRing,
    accentStrong,
    accentRgb,
    accentFg,
    accentFgMuted,
    usingWinScheme,
    usingWinAccent,
    cssVars,
  };
}
