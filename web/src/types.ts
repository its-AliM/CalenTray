export type PopupThemeId =
  | 'fluent'
  | 'teal'
  | 'aurora'
  | 'midnight'
  | 'sunset'
  | 'ocean'
  | 'rose';

export type ColorSchemeMode = 'auto' | 'light' | 'dark';
export type IconStyle = 'badge' | 'auto' | 'white' | 'black';
export type SettingsTab = 'theme' | 'display' | 'system';

export interface City {
  index: number;
  name: string;
  lat: number;
  lon: number;
  tz: number;
}

export interface AppConfig {
  ShowEvents: number;
  ShowPrayer: number;
  ShowHijri: number;
  ShowGregorian: number;
  UseOnlineEvents: number;
  EventsApiUrl: string;
  HoverDelayMs: number;
  CityIndex: number;
  HijriOffset: number;
  IconStyle: IconStyle;
  PopupTheme: PopupThemeId;
  SyncWinScheme: number;
  SyncWinAccent: number;
  ColorScheme: 'light' | 'dark';
  CustomAccent: string;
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

export interface PrayerData {
  cityName: string;
  cityIndex: number;
  fajr: string;    // HH:MM (latin 24h)
  sunrise: string;
  dhuhr: string;
  sunset: string;
  maghrib: string;
  midnight: string;
}

export interface OnlineStatus {
  ok: boolean;
  source: 'online' | 'builtin' | 'custom';
  key: string;
  lastError: string;
  fetching: boolean;
}

export interface EventItem {
  text: string;
  isHoliday: boolean;
  isCustom?: boolean;
}

export interface EventCatalog {
  builtin: Record<string, EventItem[]>;
  custom: Record<string, EventItem[]>;
}

export interface AppState {
  view: 'popup' | 'settings';
  initialTab?: SettingsTab;
  config: AppConfig;
  windowsTheme: WindowsTheme;
  calendar: CalendarData;
  prayer: PrayerData;
  events: EventItem[];
  eventCatalog?: EventCatalog;
  onlineStatus: OnlineStatus;
  startupEnabled: boolean;
  customEventsCount: number;
  cities: City[];
  appVersion: string;
  nowMinutes: number; // minutes since midnight (local time)
}

export type HostToWebMessage =
  | { type: 'state'; payload: AppState }
  | { type: 'theme'; payload: { windowsTheme: WindowsTheme } }
  | { type: 'popupShown'; payload: { nowMinutes: number; showToken: number } }
  | {
      type: 'eventsUpdated';
      payload: { events: EventItem[]; onlineStatus: OnlineStatus };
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
