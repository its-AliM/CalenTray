import type { AppState, HostToWebMessage, WebToHostMessage } from './types';
import { BUNDLED_EVENTS } from './events';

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
    __CALENTRAY_DISPATCH__?: (msg: HostToWebMessage) => void;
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

  window.__CALENTRAY_DISPATCH__ = handler;
  window.chrome?.webview?.addEventListener('message', onWebMessage);

  return () => {
    if (window.__CALENTRAY_DISPATCH__ === handler) {
      delete window.__CALENTRAY_DISPATCH__;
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
    appVersion: '0.9.0',
    nowMinutes: new Date().getHours() * 60 + new Date().getMinutes(),
    startupEnabled: true,
    customEventsCount: 2,
    config: {
      ShowEvents: 1,
      ShowPrayer: 1,
      ShowHijri: 1,
      ShowGregorian: 1,
      ShowIranEvents: 1,
      ShowAncientEvents: 1,
      ShowInternationalEvents: 1,
      ShowAfghanistanEvents: 0,
      HoverDelayMs: 500,
      CityIndex: 1,
      PrayerMethod: 'Tehran',
      PrayerAsr: 'Standard',
      PrayerMidnight: 'Jafari',
      PrayerHighLats: 'NightMiddle',
      PrayerFormat: '24h',
      PrayerRounding: 'down',
      HijriOffset: 0,
      IconStyle: 'auto',
      IconDigits: 'fa',
      IconCustomText: '',
      IconFont: 'Segoe UI',
      IconFontWeight: 600,
      IconTextScale: 90,
      IconTextColor: '#FFFFFF',
      IconBgShape: 'square',
      IconBgColor: '#0F766E',
      IconBgRadius: 21,
      IconBorderEnabled: 0,
      IconBorderColor: '#FFFFFF',
      PopupTheme: 'fluent',
      SyncWinScheme: 1,
      SyncWinAccent: 1,
      ColorScheme: prefersDark ? 'dark' : 'light',
      CustomAccent: '#0F766E',
      CustomBg: '#161B22',
      CustomHeaderBg: '#0F172A',
      CustomText: '#F1F5F9',
      CustomMutedText: '#94A3B8',
      CustomTileBg: '#1E293B',
      CustomBorder: '#334155',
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
    customEvents: {},
    remoteEvents: null,
    eventsMeta: {
      source: 'bundled',
      updatedAt: BUNDLED_EVENTS.updatedAt,
      count: BUNDLED_EVENTS.data.length,
      lastError: '',
      updating: false,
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
