import type { AppState, HostToWebMessage, WebToHostMessage } from './types';

declare global {
  interface Window {
    chrome?: {
      webview?: {
        postMessage: (msg: unknown) => void;
        addEventListener: (
          type: 'message',
          listener: (ev: { data: unknown }) => void,
        ) => void;
        removeEventListener: (
          type: 'message',
          listener: (ev: { data: unknown }) => void,
        ) => void;
      };
    };
    __SHAMSI_DISPATCH__?: (msg: HostToWebMessage) => void;
  }
}

export const isWebView2 = Boolean(window.chrome?.webview?.postMessage);

export function postToHost(msg: WebToHostMessage): void {
  if (window.chrome?.webview?.postMessage) {
    window.chrome.webview.postMessage(msg);
  }
}

export function onHostMessage(
  handler: (msg: HostToWebMessage) => void,
): () => void {
  const onWebMessage = (ev: { data: unknown }) => {
    try {
      const parsed =
        typeof ev.data === 'string'
          ? (JSON.parse(ev.data) as HostToWebMessage)
          : (ev.data as HostToWebMessage);
      if (parsed && typeof parsed === 'object' && 'type' in parsed) {
        handler(parsed);
      }
    } catch {
      // ignore malformed message
    }
  };

  window.__SHAMSI_DISPATCH__ = handler;
  window.chrome?.webview?.addEventListener('message', onWebMessage);

  return () => {
    if (window.__SHAMSI_DISPATCH__ === handler) {
      delete window.__SHAMSI_DISPATCH__;
    }
    window.chrome?.webview?.removeEventListener('message', onWebMessage);
  };
}

export function getViewFromHash(): 'popup' | 'settings' {
  const h = window.location.hash.toLowerCase();
  if (h.includes('settings')) return 'settings';
  return 'popup';
}

export function createMockState(view: 'popup' | 'settings'): AppState {
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  return {
    view,
    initialTab: 'theme',
    appVersion: '3.0.0',
    nowMinutes: new Date().getHours() * 60 + new Date().getMinutes(),
    startupEnabled: true,
    customEventsCount: 2,
    config: {
      ShowEvents: 1,
      ShowPrayer: 1,
      ShowHijri: 1,
      ShowGregorian: 1,
      UseOnlineEvents: 1,
      EventsApiUrl: 'https://holidayapi.ir/jalali/{y}/{m}/{d}',
      HoverDelayMs: 500,
      CityIndex: 1,
      HijriOffset: 0,
      IconStyle: 'white',
      PopupTheme: 'fluent',
      SyncWinScheme: 1,
      SyncWinAccent: 1,
      ColorScheme: prefersDark ? 'dark' : 'light',
      CustomAccent: '#0F766E',
    },
    windowsTheme: {
      appsUseLightTheme: !prefersDark,
      systemUsesLightTheme: !prefersDark,
      transparencyEnabled: true,
      accentColor: '#966B24',
      accentPalette: ['#f3d69d', '#deb268', '#c08c3b', '#966b24', '#745017', '#53380d', '#332206', '#ffd27d'],
    },
    calendar: {
      gy: 2026,
      gm: 12,
      gd: 18,
      wd: 6,
      shamsi: {
        year: 1405,
        month: 9,
        day: 27,
        monthName: 'آذر',
        weekdayName: 'جمعه',
      },
      hijri: {
        year: 1448,
        month: 7,
        day: 8,
        monthName: 'رجب',
      },
      gregorian: {
        year: 2026,
        month: 12,
        day: 18,
        monthName: 'December',
        weekdayName: 'Friday',
      },
      isFriday: true,
    },
    prayer: {
      cityName: 'تهران',
      cityIndex: 1,
      fajr: '05:37',
      sunrise: '07:08',
      dhuhr: '12:01',
      sunset: '16:54',
      maghrib: '17:14',
      midnight: '23:16',
    },
    events: [
      { text: 'جمعه (تعطیل)', isHoliday: true },
      { text: 'روز وحدت حوزه و دانشگاه', isHoliday: false },
      {
        text: 'زادروز استیون اسپیلبرگ کارگردان، تهیه‌کننده و فیلم‌نامه‌نویس آمریکایی، برندهٔ ۳ جایزه اسکار',
        isHoliday: false,
      },
    ],
    eventCatalog: {
      builtin: {
        'S:09/25': [{ text: 'روز پژوهش', isHoliday: false }],
        'S:09/26': [{ text: 'روز حمل و نقل و رانندگان', isHoliday: false }],
        'S:09/27': [{ text: 'روز وحدت حوزه و دانشگاه', isHoliday: false }],
        'S:09/30': [{ text: 'شب یلدا (جشن چله)', isHoliday: false }],
        'Q:07/13': [{ text: 'ولادت حضرت علی (ع) و روز پدر (تعطیل)', isHoliday: true }],
      },
      custom: {},
    },
    onlineStatus: {
      ok: true,
      source: 'online',
      key: '1405/09/27',
      lastError: '',
      fetching: false,
    },
    cities: [
      { index: 1, name: 'تهران', lat: 35.6892, lon: 51.389, tz: 3.5 },
      { index: 2, name: 'مشهد', lat: 36.2972, lon: 59.6067, tz: 3.5 },
      { index: 3, name: 'اصفهان', lat: 32.6539, lon: 51.666, tz: 3.5 },
      { index: 4, name: 'شیراز', lat: 29.5918, lon: 52.5837, tz: 3.5 },
      { index: 5, name: 'تبریز', lat: 38.0962, lon: 46.2738, tz: 3.5 },
    ],
  };
}
