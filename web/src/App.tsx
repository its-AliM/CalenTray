import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppConfig, AppState, SettingsTab } from './types';
import {
  createMockState,
  getViewFromHash,
  isWebView2,
  onHostMessage,
  postToHost,
} from './bridge';
import { resolveTheme } from './themes';
import { BUNDLED_EVENTS } from './events';
import { getLocalNowMinutes } from './utils';
import { PopupView } from './components/PopupView';
import { SettingsView } from './components/SettingsView';

export default function App() {
  const view = useMemo(() => getViewFromHash(), []);
  const [state, setState] = useState<AppState>(() => createMockState(view));
  const [previewConfig, setPreviewConfig] = useState<AppConfig | null>(null);
  const [activeTab, setActiveTab] = useState<SettingsTab>('theme');
  const [nowMinutes, setNowMinutes] = useState<number>(() =>
    getLocalNowMinutes(),
  );
  const [showToken, setShowToken] = useState(0);
  const [toastText, setToastText] = useState<string | null>(null);
  const [hasHostState, setHasHostState] = useState(!isWebView2);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Listen to host messages from AutoHotkey WebView2
  useEffect(() => {
    const unsub = onHostMessage((msg) => {
      switch (msg.type) {
        case 'state': {
          const payload = msg.payload;
          const meta =
            payload.eventsMeta?.source === 'updated' && payload.eventsMeta.count > 0
              ? payload.eventsMeta
              : {
                  ...payload.eventsMeta,
                  source: 'bundled' as const,
                  count: BUNDLED_EVENTS.data.length,
                  updatedAt: BUNDLED_EVENTS.updatedAt,
                };
          setState({ ...payload, eventsMeta: meta });
          setPreviewConfig(null);
          setNowMinutes(payload.nowMinutes ?? getLocalNowMinutes());
          if (payload.initialTab) setActiveTab(payload.initialTab);
          setHasHostState(true);
          break;
        }
        case 'configPreview':
          setState((prev) => ({
            ...prev,
            config: msg.payload.config,
          }));
          break;
        case 'theme':
          setState((prev) => ({
            ...prev,
            windowsTheme: msg.payload.windowsTheme,
          }));
          break;
        case 'popupShown':
          setNowMinutes(msg.payload.nowMinutes ?? getLocalNowMinutes());
          setShowToken(msg.payload.showToken);
          break;
        case 'eventsDatasetUpdated': {
          const incomingMeta = msg.payload.eventsMeta;
          const nextMeta =
            incomingMeta?.source === 'updated' && incomingMeta.count > 0
              ? incomingMeta
              : {
                  ...incomingMeta,
                  source: 'bundled' as const,
                  count: BUNDLED_EVENTS.data.length,
                  updatedAt: BUNDLED_EVENTS.updatedAt,
                };
          setState((prev) => ({
            ...prev,
            remoteEvents:
              msg.payload.remoteEvents !== undefined
                ? msg.payload.remoteEvents
                : prev.remoteEvents,
            customEvents:
              msg.payload.customEvents !== undefined
                ? msg.payload.customEvents
                : prev.customEvents,
            customEventsCount:
              msg.payload.customEventsCount !== undefined
                ? msg.payload.customEventsCount
                : prev.customEventsCount,
            eventsMeta: nextMeta,
          }));
          break;
        }
        case 'setTab':
          setActiveTab(msg.payload.tab);
          break;
        case 'toast':
          setToastText(msg.payload.text);
          if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
          toastTimerRef.current = window.setTimeout(
            () => setToastText(null),
            2400,
          );
          break;
      }
    });

    postToHost({ type: 'ready', view });

    return () => {
      unsub();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [view]);

  // Keep prayer countdown fresh every 30s while visible
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMinutes(getLocalNowMinutes());
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  // Measure and send popup size + exact devicePixelRatio back to AHK for clipping-free positioning
  useEffect(() => {
    if (view !== 'popup' || !rootRef.current) return;
    let lastW = 0;
    let lastH = 0;
    let lastDpr = 0;
    let timerId = 0;
    const reportSize = () => {
      const el = rootRef.current;
      if (!el) return;
      const target = (el.firstElementChild as HTMLElement | null) ?? el;
      const w = Math.ceil(Math.max(el.offsetWidth, target.offsetWidth, target.scrollWidth));
      const h = Math.ceil(Math.max(el.offsetHeight, target.offsetHeight, target.scrollHeight));
      const dpr = window.devicePixelRatio || 1;
      if (
        w > 40 &&
        h > 40 &&
        (Math.abs(w - lastW) >= 1 ||
          Math.abs(h - lastH) >= 1 ||
          Math.abs(dpr - lastDpr) > 0.01)
      ) {
        lastW = w;
        lastH = h;
        lastDpr = dpr;
        postToHost({ type: 'resize', view: 'popup', width: w, height: h, dpr });
      }
    };
    const scheduleReport = () => {
      if (timerId) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        timerId = 0;
        reportSize();
      }, 0);
    };
    const ro = new ResizeObserver(scheduleReport);
    ro.observe(rootRef.current);
    if (rootRef.current.firstElementChild) {
      ro.observe(rootRef.current.firstElementChild);
    }
    const mo = new MutationObserver(scheduleReport);
    mo.observe(rootRef.current, { childList: true, subtree: true });
    reportSize();
    scheduleReport();
    document.fonts?.ready.then(scheduleReport).catch(() => {});
    return () => {
      if (timerId) window.clearTimeout(timerId);
      ro.disconnect();
      mo.disconnect();
    };
  }, [view, hasHostState, showToken]);

  const effectiveConfig = previewConfig ?? state.config;
  const resolvedTheme = useMemo(
    () => resolveTheme(effectiveConfig, state.windowsTheme),
    [effectiveConfig, state.windowsTheme],
  );

  // Sync CSS vars onto :root for scrollbars / portals / smooth updates
  useEffect(() => {
    const root = document.documentElement;
    for (const [k, v] of Object.entries(resolvedTheme.cssVars)) {
      root.style.setProperty(k, v);
    }
    root.dataset.theme = resolvedTheme.scheme;
    root.dataset.popupTheme = resolvedTheme.preset.id;
  }, [resolvedTheme]);

  // Escape closes settings or hides popup
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        postToHost({
          type: view === 'settings' ? 'closeSettings' : 'hidePopup',
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view]);

  const handleQuickThemePatch = (
    patch: Partial<
      Pick<
        AppConfig,
        'PopupTheme' | 'SyncWinScheme' | 'SyncWinAccent' | 'ColorScheme'
      >
    >,
  ) => {
    setState((prev) => ({
      ...prev,
      config: { ...prev.config, ...patch },
    }));
    postToHost({ type: 'setQuickTheme', patch });
  };

  if (!hasHostState) {
    return null;
  }

  return (
    <div ref={rootRef} className="block w-fit">
      {view === 'settings' ? (
        <SettingsView
          state={state}
          initialTab={activeTab}
          onPreviewConfigChange={(draft) => setPreviewConfig(draft)}
          onSaved={(cfg) => {
            setPreviewConfig(null);
            setState((prev) => ({ ...prev, config: cfg }));
          }}
        />
      ) : (
        <PopupView
          state={state}
          theme={resolvedTheme}
          nowMinutes={nowMinutes}
          showToken={showToken}
          toastText={toastText}
          onQuickThemePatch={handleQuickThemePatch}
        />
      )}
    </div>
  );
}
