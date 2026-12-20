export type PopupThemeId =
  | 'fluent'
  | 'teal'
  | 'aurora'
  | 'midnight'
  | 'sunset'
  | 'ocean'
  | 'rose'
  | 'custom';

export type ColorSchemeMode = 'auto' | 'light' | 'dark';
export type IconStyle = 'badge' | 'auto' | 'white' | 'black' | 'custom';
export type IconDigits = 'fa' | 'en';
export type IconBgShape = 'none' | 'square' | 'circle';
export type IconFont = 'Segoe UI' | 'Tahoma' | 'Arial' | 'Vazirmatn';
export type SettingsTab = 'theme' | 'display' | 'system';

export interface City {
  index: number;
  name: string;
  lat: number;
  lon: number;
  tz: number;
}

export type PrayerMethodId =
  | 'MWL'
  | 'ISNA'
  | 'Egypt'
  | 'Makkah'
  | 'Karachi'
  | 'Tehran'
  | 'Jafari'
  | 'France'
  | 'Russia'
  | 'Singapore';

export type PrayerAsrMethod = 'Standard' | 'Hanafi';
export type PrayerMidnightMethod = 'Standard' | 'Jafari';
export type PrayerHighLatsMethod = 'None' | 'NightMiddle' | 'OneSeventh' | 'AngleBased';
export type PrayerTimeFormat = '24h' | '12h';
export type PrayerRoundingMethod = 'nearest' | 'up' | 'down';

export interface AppConfig {
  ShowEvents: number;
  ShowPrayer: number;
  ShowHijri: number;
  ShowGregorian: number;
  ShowIranEvents: number;
  ShowAncientEvents: number;
  ShowInternationalEvents: number;
  ShowAfghanistanEvents: number;
  HoverDelayMs: number;
  CityIndex: number;
  PrayerMethod: PrayerMethodId;
  PrayerAsr: PrayerAsrMethod;
  PrayerMidnight: PrayerMidnightMethod;
  PrayerHighLats: PrayerHighLatsMethod;
  PrayerFormat: PrayerTimeFormat;
  PrayerRounding: PrayerRoundingMethod;
  HijriOffset: number;
  IconStyle: IconStyle;
  IconDigits: IconDigits;
  IconCustomText: string;
  IconFont: IconFont;
  IconFontWeight: number;
  IconTextScale: number;
  IconTextColor: string;
  IconBgShape: IconBgShape;
  IconBgColor: string;
  IconBgRadius: number;
  IconBorderEnabled: number;
  IconBorderColor: string;
  PopupTheme: PopupThemeId;
  SyncWinScheme: number;
  SyncWinAccent: number;
  ColorScheme: 'light' | 'dark';
  CustomAccent: string;
  CustomBg: string;
  CustomHeaderBg: string;
  CustomText: string;
  CustomMutedText: string;
  CustomTileBg: string;
  CustomBorder: string;
}

export interface WindowsTheme {
  appsUseLightTheme: boolean;
  systemUsesLightTheme: boolean;
  transparencyEnabled: boolean;
  accentColor: string; // #RRGGBB
  accentPalette: string[]; // up to 8 hex shades from Explorer\Accent\AccentPalette
}

export interface CalendarData {
  gy: number;
  gm: number;
  gd: number;
  wd: number; // 1=Sunday ... 7=Saturday (AHK A_WDay)
  shamsi: {
    year: number;
    month: number;
    day: number;
    monthName: string;
    weekdayName: string;
  };
  hijri: {
    year: number;
    month: number;
    day: number;
    monthName: string;
  };
  gregorian: {
    year: number;
    month: number;
    day: number;
    monthName: string;
    weekdayName: string;
  };
  isFriday: boolean;
}

export interface EventsMeta {
  source: 'bundled' | 'updated';
  updatedAt: string;
  count: number;
  lastError: string;
  updating: boolean;
}

export interface CompactEventEntry {
  c: 'Persian' | 'Hijri' | 'Gregorian';
  t: string;
  r: string;
  m: number;
  d?: number;
  y?: number;
  n?: number;
  w?: number;
  o?: number;
  title: string;
  h: boolean;
}

export interface EventDataset {
  source: string;
  updatedAt: string;
  count: number;
  data: CompactEventEntry[];
}

export interface EventItem {
  text: string;
  isHoliday: boolean;
  isCustom?: boolean;
  category?: string;
}

export interface AppState {
  view: 'popup' | 'settings';
  initialTab?: SettingsTab;
  config: AppConfig;
  windowsTheme: WindowsTheme;
  calendar: CalendarData;
  customEvents: Record<string, string[]>;
  remoteEvents?: EventDataset | null;
  eventsMeta: EventsMeta;
  startupEnabled: boolean;
  customEventsCount: number;
  cities: City[];
  appVersion: string;
  nowMinutes: number; // minutes since midnight (local time)
}

export type HostToWebMessage =
  | { type: 'state'; payload: AppState }
  | { type: 'configPreview'; payload: { config: AppConfig } }
  | { type: 'theme'; payload: { windowsTheme: WindowsTheme } }
  | { type: 'popupShown'; payload: { nowMinutes: number; showToken: number } }
  | {
      type: 'eventsDatasetUpdated';
      payload: {
        remoteEvents?: EventDataset | null;
        customEvents?: Record<string, string[]>;
        customEventsCount?: number;
        eventsMeta: EventsMeta;
      };
    }
  | { type: 'setTab'; payload: { tab: SettingsTab } }
  | { type: 'toast'; payload: { text: string; variant?: 'ok' | 'info' | 'warn' } };

export type WebToHostMessage =
  | { type: 'ready'; view: 'popup' | 'settings' }
  | {
      type: 'resize';
      view: 'popup' | 'settings';
      width: number;
      height: number;
      dpr?: number;
    }
  | { type: 'openSettings'; tab?: SettingsTab }
  | { type: 'closeSettings' }
  | { type: 'hidePopup' }
  | { type: 'saveConfig'; config: AppConfig }
  | { type: 'previewConfig'; config: AppConfig }
  | {
      type: 'setQuickTheme';
      patch: Partial<
        Pick<
          AppConfig,
          'PopupTheme' | 'SyncWinScheme' | 'SyncWinAccent' | 'ColorScheme'
        >
      >;
    }
  | { type: 'refreshEvents' }
  | { type: 'openEventsFile' }
  | { type: 'toggleStartup'; enabled: boolean }
  | { type: 'copyText'; text: string }
  | { type: 'startDrag' }
  | { type: 'reloadApp' }
  | { type: 'quitApp' }
  | { type: 'popupInteraction'; active: boolean };
