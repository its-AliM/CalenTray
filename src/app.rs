//! Win32 application host: tray icon, smart hover popup, frameless settings window, and IPC dispatch.

use std::cell::RefCell;
use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::rc::Rc;
use std::sync::Mutex;

use chrono::{Datelike, Local, Timelike};
use serde_json::{json, Value};
use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Environment;
use windows::core::{w, PCWSTR};
use windows::Win32::Foundation::{COLORREF, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
use windows::Win32::Graphics::Gdi::{
    CreateSolidBrush, DeleteObject, GetMonitorInfoW, MonitorFromPoint, HBRUSH, MONITORINFO,
    MONITOR_DEFAULTTONEAREST,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::HiDpi::{GetDpiForMonitor, GetDpiForWindow, MDT_EFFECTIVE_DPI};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, ReleaseCapture, VK_LBUTTON, VK_MBUTTON, VK_RBUTTON};
use windows::Win32::UI::Shell::{
    Shell_NotifyIconGetRect, Shell_NotifyIconW, NIF_ICON, NIF_MESSAGE, NIF_TIP, NIM_ADD,
    NIM_DELETE, NIM_MODIFY, NOTIFYICONDATAW, NOTIFYICONIDENTIFIER,
};
use windows::Win32::UI::WindowsAndMessaging::{
    AppendMenuW, CheckMenuItem, CreatePopupMenu, CreateWindowExW, DefWindowProcW, DestroyIcon,
    DestroyMenu, DestroyWindow, DispatchMessageW, GetCursorPos, GetWindowRect, IsWindow,
    KillTimer, LoadCursorW, MessageBoxW, PostMessageW, PostQuitMessage, RegisterClassW,
    SendMessageW, SetForegroundWindow, SetTimer, SetWindowPos, ShowWindow, TrackPopupMenu,
    TranslateMessage, WindowFromPoint, GetAncestor, GA_ROOT, HICON, HWND_TOPMOST, IDC_ARROW,
    MB_ICONERROR, MB_OK, MF_BYCOMMAND, MF_CHECKED, MF_SEPARATOR, MF_STRING, MF_UNCHECKED, MSG,
    SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, SW_HIDE, SW_SHOW, SW_SHOWNOACTIVATE,
    TPM_BOTTOMALIGN, TPM_RETURNCMD, TPM_RIGHTBUTTON, WM_APP, WM_CLOSE, WM_DESTROY,
    WM_DWMCOLORIZATIONCOLORCHANGED, WM_LBUTTONDBLCLK, WM_LBUTTONDOWN, WM_LBUTTONUP,
    WM_MBUTTONDOWN, WM_MBUTTONUP, WM_MOUSEMOVE, WM_NCLBUTTONDOWN, WM_RBUTTONDOWN, WM_RBUTTONUP,
    WM_SETTINGCHANGE, WM_TIMER, WNDCLASSW, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST,
    WS_POPUP,
};

use crate::calendar::{
    gregorian_to_hijri, gregorian_to_jalali, FA_MONTHS, FA_WEEKDAYS, G_MONTHS, G_WEEKDAYS,
    H_MONTHS,
};
use crate::clipboard;
use crate::config::{app_dir, local_data_dir, AppConfig, APP_VERSION, CITIES};
use crate::events::{fetch_and_save_events, open_events_file, EventsState};
use crate::icon::render_day_hicon;
use crate::ipc::{
    AppStatePayload, CalendarPayload, CityPayload, GregorianDatePayload, HijriDatePayload,
    ShamsiDatePayload,
};
use crate::startup;
use crate::theme::{apply_modern_frame, apply_rounded_region, hex_to_colorref, WindowsTheme};
use crate::webview::{create_environment, WebViewHost};

const TRAY_UID: u32 = 1;
const WM_TRAYICON: u32 = WM_APP + 1;
const WM_EVENTS_UPDATED: u32 = WM_APP + 2;
const WM_DEFERRED_ACTION: u32 = WM_APP + 3;

const TIMER_PENDING_HOVER: usize = 1;
const TIMER_TRY_SHOW_HOVER: usize = 2;
const TIMER_CHECK_HOVER_LEAVE: usize = 3;
const TIMER_DAY_CHANGE: usize = 4;
const TIMER_WARMUP_POPUP: usize = 5;
const TIMER_THEME_DEBOUNCE: usize = 6;
const TIMER_PREVIEW_DEBOUNCE: usize = 7;

const MENU_SHOW_POPUP: u32 = 1001;
const MENU_OPEN_SETTINGS: u32 = 1002;
const MENU_UPDATE_EVENTS: u32 = 1003;
const MENU_EDIT_EVENTS: u32 = 1004;
const MENU_REFRESH_ALL: u32 = 1005;
const MENU_TOGGLE_STARTUP: u32 = 1006;
const MENU_RELOAD: u32 = 1007;
const MENU_QUIT: u32 = 1008;

const SETTINGS_LOGICAL_W: i32 = 640;
const SETTINGS_LOGICAL_H: i32 = 540;
const HTCAPTION: usize = 2;

#[derive(Clone, Copy, Default)]
struct RectBox {
    ok: bool,
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
}

enum DeferredAction {
    OpenSettings(String),
    CloseSettings,
    HidePopup,
    RefreshEvents,
    OpenEventsFile,
    ToggleStartup,
    ReloadApp,
    QuitApp,
}

type EventsFetchResult = Result<(Value, String, usize), String>;

static PENDING_EVENTS_RESULT: Mutex<Option<EventsFetchResult>> = Mutex::new(None);

thread_local! {
    static APP: RefCell<Option<Rc<RefCell<AppState>>>> = const { RefCell::new(None) };
}

pub struct AppState {
    pub msg_hwnd: HWND,
    pub ini_path: PathBuf,
    pub events_txt_path: PathBuf,
    pub remote_events_path: PathBuf,
    pub wv_data_dir: PathBuf,

    pub config: AppConfig,
    pub preview_config: Option<AppConfig>,
    pub events: EventsState,
    pub win_theme: WindowsTheme,
    pub last_theme_sig: String,
    pub last_date_key: String,
    pub last_icon_sig: String,
    pub last_popup_chrome_sig: String,
    pub last_settings_chrome_sig: String,
    pub current_hicon: Option<HICON>,
    pub tray_added: bool,

    pub wv_env: Option<ICoreWebView2Environment>,
    pub wv_env_creating: bool,
    pub wv_env_waiters: Vec<Box<dyn FnOnce(ICoreWebView2Environment)>>,

    pub popup_hwnd: HWND,
    pub popup_wv: Option<Rc<WebViewHost>>,
    pub popup_initializing: bool,
    pub popup_ready: bool,
    pub popup_visible: bool,
    pub popup_show_pending: bool,
    pub popup_interacting: bool,
    pub popup_logical_w: i32,
    pub popup_logical_h: i32,
    pub popup_last_dpr: f64,
    pub popup_show_token: u64,
    popup_rect: RectBox,
    icon_rect: RectBox,
    pub last_active_zone_ms: u64,
    pub last_anchor: (i32, i32, bool), // (mx, my, from_tray)

    pub settings_hwnd: HWND,
    pub settings_wv: Option<Rc<WebViewHost>>,
    pub settings_ready: bool,
    pub settings_visible: bool,
    pub settings_tab: String,
    pub settings_retry_used: bool,

    pub hover_pending: bool,
    pub pending_x: i32,
    pub pending_y: i32,

    deferred_queue: VecDeque<DeferredAction>,
    pub restarting: bool,
}

fn effective_config(st: &AppState) -> &AppConfig {
    st.preview_config.as_ref().unwrap_or(&st.config)
}

fn with_app<R>(f: impl FnOnce(&Rc<RefCell<AppState>>) -> R) -> Option<R> {
    APP.with(|cell| cell.borrow().as_ref().map(f))
}

pub fn run() {
    unsafe {
        let hinstance = GetModuleHandleW(None).unwrap_or_default();

        let msg_wc = WNDCLASSW {
            lpfnWndProc: Some(msg_wnd_proc),
            hInstance: hinstance.into(),
            lpszClassName: w!("CalenTray_MsgWindow"),
            hCursor: LoadCursorW(None, IDC_ARROW).unwrap_or_default(),
            ..Default::default()
        };
        RegisterClassW(&msg_wc);

        let popup_wc = WNDCLASSW {
            lpfnWndProc: Some(popup_wnd_proc),
            hInstance: hinstance.into(),
            lpszClassName: w!("CalenTray_PopupWindow"),
            hCursor: LoadCursorW(None, IDC_ARROW).unwrap_or_default(),
            ..Default::default()
        };
        RegisterClassW(&popup_wc);

        let settings_wc = WNDCLASSW {
            lpfnWndProc: Some(settings_wnd_proc),
            hInstance: hinstance.into(),
            lpszClassName: w!("CalenTray_SettingsWindow"),
            hCursor: LoadCursorW(None, IDC_ARROW).unwrap_or_default(),
            ..Default::default()
        };
        RegisterClassW(&settings_wc);

        let msg_hwnd = CreateWindowExW(
            Default::default(),
            w!("CalenTray_MsgWindow"),
            w!("CalenTray"),
            WS_POPUP,
            0,
            0,
            0,
            0,
            None,
            None,
            Some(hinstance.into()),
            None,
        )
        .expect("Failed to create message window");

        let base_dir = app_dir();
        let data_dir = local_data_dir();
        let ini_path = resolve_ini_path(&base_dir);
        let events_txt_path = resolve_events_txt_path(&base_dir);
        let remote_events_path = data_dir.join("events.json");
        let wv_data_dir = data_dir.join("WebView2");

        let config = AppConfig::load(&ini_path);
        let events = EventsState::load(&events_txt_path, &remote_events_path);
        let win_theme = WindowsTheme::read();
        let last_theme_sig = win_theme.signature();
        let now = Local::now();
        let last_date_key = format!("{:04}{:02}{:02}", now.year(), now.month(), now.day());

        let state = Rc::new(RefCell::new(AppState {
            msg_hwnd,
            ini_path,
            events_txt_path,
            remote_events_path,
            wv_data_dir,
            config,
            preview_config: None,
            events,
            win_theme,
            last_theme_sig,
            last_date_key,
            last_icon_sig: String::new(),
            last_popup_chrome_sig: String::new(),
            last_settings_chrome_sig: String::new(),
            current_hicon: None,
            tray_added: false,
            wv_env: None,
            wv_env_creating: false,
            wv_env_waiters: Vec::new(),
            popup_hwnd: HWND::default(),
            popup_wv: None,
            popup_initializing: false,
            popup_ready: false,
            popup_visible: false,
            popup_show_pending: false,
            popup_interacting: false,
            popup_logical_w: 356,
            popup_logical_h: 569,
            popup_last_dpr: 0.0,
            popup_show_token: 0,
            popup_rect: RectBox::default(),
            icon_rect: RectBox::default(),
            last_active_zone_ms: 0,
            last_anchor: (0, 0, false),
            settings_hwnd: HWND::default(),
            settings_wv: None,
            settings_ready: false,
            settings_visible: false,
            settings_tab: "theme".to_string(),
            settings_retry_used: false,
            hover_pending: false,
            pending_x: 0,
            pending_y: 0,
            deferred_queue: VecDeque::new(),
            restarting: false,
        }));

        APP.with(|c| *c.borrow_mut() = Some(state.clone()));

        add_or_update_tray_icon(&state, true);

        let _ = SetTimer(Some(msg_hwnd), TIMER_DAY_CHANGE, 30_000, None);
        let _ = SetTimer(Some(msg_hwnd), TIMER_WARMUP_POPUP, 400, None);

        let mut msg = MSG::default();
        while windows::Win32::UI::WindowsAndMessaging::GetMessageW(&mut msg, None, 0, 0).as_bool() {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }

        // Clean shutdown
        let restarting = {
            let mut st = state.borrow_mut();
            remove_tray_icon(&mut st);
            if let Some(wv) = st.popup_wv.take() {
                wv.close();
            }
            if let Some(wv) = st.settings_wv.take() {
                wv.close();
            }
            if let Some(h) = st.current_hicon.take() {
                let _ = DestroyIcon(h);
            }
            st.restarting
        };
        crate::icon::shutdown_gdiplus();

        APP.with(|c| *c.borrow_mut() = None);

        if restarting {
            if let Ok(exe) = std::env::current_exe() {
                let _ = Command::new(exe).arg("--wait-restart").spawn();
            }
        }
    }
}

/// Prefer `settings.ini` beside the exe, falling back to current working directory for `cargo run`.
fn resolve_ini_path(exe_dir: &Path) -> PathBuf {
    let beside = exe_dir.join("settings.ini");
    if beside.exists() {
        return beside;
    }
    if let Ok(cwd) = std::env::current_dir() {
        let in_cwd = cwd.join("settings.ini");
        if in_cwd.exists() {
            return in_cwd;
        }
    }
    beside
}

fn resolve_events_txt_path(exe_dir: &Path) -> PathBuf {
    let beside = exe_dir.join("events.txt");
    if beside.exists() {
        return beside;
    }
    if let Ok(cwd) = std::env::current_dir() {
        let in_cwd = cwd.join("events.txt");
        if in_cwd.exists() {
            return in_cwd;
        }
    }
    beside
}

fn enqueue_action(state: &Rc<RefCell<AppState>>, action: DeferredAction) {
    let hwnd = {
        let mut st = state.borrow_mut();
        st.deferred_queue.push_back(action);
        st.msg_hwnd
    };
    unsafe {
        let _ = PostMessageW(Some(hwnd), WM_DEFERRED_ACTION, WPARAM(0), LPARAM(0));
    }
}

fn drain_deferred_actions(state: &Rc<RefCell<AppState>>) {
    loop {
        let next = state.borrow_mut().deferred_queue.pop_front();
        let Some(action) = next else { break };
        match action {
            DeferredAction::OpenSettings(tab) => open_settings(state, &tab),
            DeferredAction::CloseSettings => close_settings(state),
            DeferredAction::HidePopup => hide_popup(state),
            DeferredAction::RefreshEvents => start_events_update(state),
            DeferredAction::OpenEventsFile => {
                let p = state.borrow().events_txt_path.clone();
                open_events_file(&p);
            }
            DeferredAction::ToggleStartup => {
                startup::toggle();
                if state.borrow().settings_ready {
                    push_full_state(state, "settings");
                }
            }
            DeferredAction::ReloadApp => {
                state.borrow_mut().restarting = true;
                unsafe { PostQuitMessage(0) };
                break;
            }
            DeferredAction::QuitApp => {
                unsafe { PostQuitMessage(0) };
                break;
            }
        }
    }
}

fn icon_signature(day: u32, cfg: &AppConfig, accent_hex: &str, sys_light: bool) -> String {
    format!(
        "{}|{}|{}|{}|{}|{}|{}|{}|{}|{}|{}|{}|{}|{}|{}",
        day,
        cfg.IconStyle,
        cfg.IconDigits,
        cfg.IconCustomText,
        cfg.IconFont,
        cfg.IconFontWeight,
        cfg.IconTextScale,
        cfg.IconTextColor,
        cfg.IconBgShape,
        cfg.IconBgColor,
        cfg.IconBgRadius,
        cfg.IconBorderEnabled,
        cfg.IconBorderColor,
        accent_hex,
        sys_light as u8,
    )
}

fn add_or_update_tray_icon(state: &Rc<RefCell<AppState>>, add: bool) {
    let (msg_hwnd, day, cfg, accent_hex, sys_light, sig, old_icon, already_added) = {
        let st = state.borrow();
        let cfg = effective_config(&st).clone();
        let now = Local::now();
        let jalali = gregorian_to_jalali(now.year(), now.month() as i32, now.day() as i32);
        let accent = cfg
            .active_accent_hex(st.win_theme.apps_use_light_theme, &st.win_theme.accent_color)
            .to_string();
        let sys_light = st.win_theme.system_uses_light_theme;
        let sig = icon_signature(jalali.day, &cfg, &accent, sys_light);
        if !add && st.tray_added && sig == st.last_icon_sig {
            return;
        }
        (
            st.msg_hwnd,
            jalali.day,
            cfg,
            accent,
            sys_light,
            sig,
            st.current_hicon,
            st.tray_added,
        )
    };

    let Some(new_icon) = render_day_hicon(day, &cfg, &accent_hex, sys_light) else {
        return;
    };

    let nid = NOTIFYICONDATAW {
        cbSize: std::mem::size_of::<NOTIFYICONDATAW>() as u32,
        hWnd: msg_hwnd,
        uID: TRAY_UID,
        uFlags: NIF_MESSAGE | NIF_ICON | NIF_TIP,
        uCallbackMessage: WM_TRAYICON,
        hIcon: new_icon,
        ..Default::default()
    };

    unsafe {
        let op = if add || !already_added { NIM_ADD } else { NIM_MODIFY };
        let _ = Shell_NotifyIconW(op, &nid);
        if let Some(prev) = old_icon {
            let _ = DestroyIcon(prev);
        }
    }

    let mut st = state.borrow_mut();
    st.current_hicon = Some(new_icon);
    st.last_icon_sig = sig;
    st.tray_added = true;
}

fn remove_tray_icon(st: &mut AppState) {
    if !st.tray_added {
        return;
    }
    let nid = NOTIFYICONDATAW {
        cbSize: std::mem::size_of::<NOTIFYICONDATAW>() as u32,
        hWnd: st.msg_hwnd,
        uID: TRAY_UID,
        ..Default::default()
    };
    unsafe {
        let _ = Shell_NotifyIconW(NIM_DELETE, &nid);
    }
    st.tray_added = false;
}

fn refresh_all(state: &Rc<RefCell<AppState>>) {
    {
        let mut st = state.borrow_mut();
        let ev_txt = st.events_txt_path.clone();
        let rem_json = st.remote_events_path.clone();
        st.events.reload_custom(&ev_txt);
        st.events.reload_remote(&rem_json);
    }
    add_or_update_tray_icon(state, false);
    if state.borrow().popup_ready {
        push_full_state(state, "popup");
    }
    if state.borrow().settings_ready {
        push_full_state(state, "settings");
    }
}

fn apply_live_windows_theme(state: &Rc<RefCell<AppState>>) {
    let changed = {
        let mut st = state.borrow_mut();
        let raw = WindowsTheme::read();
        let sig = raw.signature();
        if sig == st.last_theme_sig {
            false
        } else {
            st.last_theme_sig = sig;
            st.win_theme = raw;
            true
        }
    };
    if !changed {
        return;
    }
    add_or_update_tray_icon(state, false);
    update_window_chrome(state, true);
    update_window_chrome(state, false);

    let msg = {
        let st = state.borrow();
        json!({
            "type": "theme",
            "payload": { "windowsTheme": st.win_theme.to_payload() }
        })
    };
    let (popup_wv, settings_wv) = {
        let st = state.borrow();
        (
            if st.popup_ready { st.popup_wv.clone() } else { None },
            if st.settings_ready { st.settings_wv.clone() } else { None },
        )
    };
    if let Some(wv) = popup_wv { wv.post_json(&msg); }
    if let Some(wv) = settings_wv { wv.post_json(&msg); }
}

fn update_window_chrome(state: &Rc<RefCell<AppState>>, is_popup: bool) {
    let (hwnd, wv, is_dark, bg_hex) = {
        let mut st = state.borrow_mut();
        let cfg = effective_config(&st);
        let dark = cfg.active_scheme(st.win_theme.apps_use_light_theme) == "dark";
        let bg = cfg.active_base_bg_hex(st.win_theme.apps_use_light_theme).to_string();
        let sig = format!("{}|{}", dark as u8, bg);
        let (hwnd, wv, slot) = if is_popup {
            (st.popup_hwnd, st.popup_wv.clone(), &mut st.last_popup_chrome_sig)
        } else {
            (st.settings_hwnd, st.settings_wv.clone(), &mut st.last_settings_chrome_sig)
        };
        if hwnd.is_invalid() && wv.is_none() {
            return;
        }
        if *slot == sig {
            return;
        }
        *slot = sig;
        (hwnd, wv, dark, bg)
    };
    if !hwnd.is_invalid() {
        apply_modern_frame(hwnd, is_dark, is_popup);
    }
    if let Some(wv) = wv {
        wv.set_bg_color(&bg_hex);
    }
}

fn push_config_preview(state: &Rc<RefCell<AppState>>) {
    let (wv, cfg) = {
        let st = state.borrow();
        if !st.popup_ready {
            return;
        }
        (st.popup_wv.clone(), effective_config(&st).clone())
    };
    if let Some(wv) = wv {
        if let Ok(val) = serde_json::to_value(cfg) {
            wv.post_json(&json!({
                "type": "configPreview",
                "payload": { "config": val }
            }));
        }
    }
}

fn ensure_wv_env(
    state: &Rc<RefCell<AppState>>,
    cb: impl FnOnce(ICoreWebView2Environment) + 'static,
) {
    let data_dir = {
        let mut st = state.borrow_mut();
        if let Some(env) = st.wv_env.clone() {
            drop(st);
            cb(env);
            return;
        }
        st.wv_env_waiters.push(Box::new(cb));
        if st.wv_env_creating {
            return;
        }
        st.wv_env_creating = true;
        st.wv_data_dir.clone()
    };

    let st_cb = state.clone();
    let res = create_environment(&data_dir, move |env_res| match env_res {
        Ok(env) => {
            let waiters = {
                let mut st = st_cb.borrow_mut();
                st.wv_env = Some(env.clone());
                st.wv_env_creating = false;
                std::mem::take(&mut st.wv_env_waiters)
            };
            for w in waiters {
                w(env.clone());
            }
        }
        Err(err) => {
            let mut st = st_cb.borrow_mut();
            st.wv_env_creating = false;
            st.wv_env_waiters.clear();
            let text = format!(
                "راه‌اندازی WebView2 ناموفق بود.\nلطفاً از نصب Microsoft Edge WebView2 Runtime اطمینان حاصل کنید.\n\n{}",
                err.message()
            );
            drop(st);
            show_error_box(&text);
        }
    });
    if let Err(err) = res {
        let mut st = state.borrow_mut();
        st.wv_env_creating = false;
        st.wv_env_waiters.clear();
        drop(st);
        show_error_box(&format!("خطا در ایجاد محیط WebView2:\n{}", err.message()));
    }
}

fn ensure_popup_webview(state: &Rc<RefCell<AppState>>) {
    let (hwnd, bg_hex, logical_w, logical_h, is_dark) = {
        let mut st = state.borrow_mut();
        if st.popup_wv.is_some() || st.popup_initializing {
            return;
        }
        st.popup_initializing = true;
        let cfg = effective_config(&st);
        let bg = cfg.active_base_bg_hex(st.win_theme.apps_use_light_theme).to_string();
        let dark = cfg.active_scheme(st.win_theme.apps_use_light_theme) == "dark";
        (st.popup_hwnd, bg, st.popup_logical_w, st.popup_logical_h, dark)
    };

    let popup_hwnd = if hwnd.is_invalid() {
        let h = unsafe {
            let hinst = GetModuleHandleW(None).unwrap_or_default();
            CreateWindowExW(
                WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
                w!("CalenTray_PopupWindow"),
                w!("CalenTray Popup"),
                WS_POPUP,
                0,
                0,
                logical_w,
                logical_h,
                None,
                None,
                Some(hinst.into()),
                None,
            )
            .expect("Failed to create popup window")
        };
        apply_modern_frame(h, is_dark, true);
        state.borrow_mut().popup_hwnd = h;
        h
    } else {
        hwnd
    };

    let st_env = state.clone();
    ensure_wv_env(state, move |env| {
        let st_msg = st_env.clone();
        let st_fail = st_env.clone();
        let st_scale = st_env.clone();
        let st_ready = st_env.clone();
        let init_res = WebViewHost::create_for_window(
            &env,
            popup_hwnd,
            "popup",
            &bg_hex,
            crate::webview::WebViewCallbacks {
                on_message: Box::new(move |raw| handle_web_message(&st_msg, "popup", &raw)),
                on_process_failed: Box::new(move |browser_exit| {
                    reset_popup_webview(&st_fail, browser_exit)
                }),
                on_scale_changed: Box::new(move || {
                    if st_scale.borrow().popup_visible {
                        let (mx, my, from_tray) = st_scale.borrow().last_anchor;
                        position_and_resize_popup(&st_scale, mx, my, from_tray);
                    }
                }),
            },
            move |ctrl_res| {
                let mut st = st_ready.borrow_mut();
                st.popup_initializing = false;
                match ctrl_res {
                    Ok(host) => {
                        host.set_visible(false);
                        host.set_memory_low(true);
                        st.popup_wv = Some(host);
                    }
                    Err(_) => {
                        st.popup_wv = None;
                    }
                }
            },
        );
        if init_res.is_err() {
            st_env.borrow_mut().popup_initializing = false;
        }
    });
}

fn reset_popup_webview(state: &Rc<RefCell<AppState>>, reset_env: bool) {
    let msg_hwnd = {
        let mut st = state.borrow_mut();
        st.popup_visible = false;
        st.popup_interacting = false;
        st.popup_ready = false;
        st.popup_initializing = false;
        if let Some(wv) = st.popup_wv.take() {
            wv.close();
        }
        if reset_env {
            st.wv_env = None;
        }
        st.msg_hwnd
    };
    unsafe {
        let _ = KillTimer(Some(msg_hwnd), TIMER_CHECK_HOVER_LEAVE);
    }
}

fn open_settings(state: &Rc<RefCell<AppState>>, tab: &str) {
    cancel_pending_hover(state);

    let (already_visible, hwnd, alive, ready, wv_opt, is_dark, bg_hex) = {
        let mut st = state.borrow_mut();
        st.settings_tab = tab.to_string();
        let alive = st.settings_wv.as_ref().map(|w| w.is_alive()).unwrap_or(false);
        let cfg = effective_config(&st);
        let dark = cfg.active_scheme(st.win_theme.apps_use_light_theme) == "dark";
        let bg = cfg.active_base_bg_hex(st.win_theme.apps_use_light_theme).to_string();
        (
            st.settings_visible,
            st.settings_hwnd,
            alive,
            st.settings_ready,
            st.settings_wv.clone(),
            dark,
            bg,
        )
    };

    if already_visible && !hwnd.is_invalid() {
        if alive {
            unsafe {
                let _ = ShowWindow(hwnd, SW_SHOW);
                let _ = SetWindowPos(hwnd, Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE);
                let _ = SetForegroundWindow(hwnd);
            }
            if ready {
                if let Some(wv) = wv_opt {
                    wv.post_json(&json!({ "type": "setTab", "payload": { "tab": tab } }));
                }
            }
            return;
        } else {
            close_settings(state);
        }
    }

    let settings_hwnd = {
        let mut st = state.borrow_mut();
        if st.settings_hwnd.is_invalid() {
            let h = unsafe {
                let hinst = GetModuleHandleW(None).unwrap_or_default();
                CreateWindowExW(
                    WS_EX_TOOLWINDOW | WS_EX_TOPMOST,
                    w!("CalenTray_SettingsWindow"),
                    w!("تنظیمات تقویم شمسی"),
                    WS_POPUP,
                    0,
                    0,
                    SETTINGS_LOGICAL_W,
                    SETTINGS_LOGICAL_H,
                    None,
                    None,
                    Some(hinst.into()),
                    None,
                )
                .expect("Failed to create settings window")
            };
            let dpi = get_window_dpi(h);
            let scale = dpi as f64 / 96.0;
            position_settings_window(
                h,
                (SETTINGS_LOGICAL_W as f64 * scale).ceil() as i32,
                (SETTINGS_LOGICAL_H as f64 * scale).ceil() as i32,
            );
            apply_modern_frame(h, is_dark, false);
            st.settings_hwnd = h;
        }
        st.settings_visible = true;
        st.settings_ready = false;
        st.settings_retry_used = false;
        st.settings_hwnd
    };

    let st_env = state.clone();
    ensure_wv_env(state, move |env| {
        create_settings_controller(&st_env, &env, settings_hwnd, bg_hex);
    });
}

fn create_settings_controller(
    state: &Rc<RefCell<AppState>>,
    env: &ICoreWebView2Environment,
    settings_hwnd: HWND,
    bg_hex: String,
) {
    let st_msg = state.clone();
    let st_fail = state.clone();
    let st_scale = state.clone();
    let st_ready = state.clone();
    let st_retry = state.clone();

    let res = WebViewHost::create_for_window(
        env,
        settings_hwnd,
        "settings",
        &bg_hex.clone(),
        crate::webview::WebViewCallbacks {
            on_message: Box::new(move |raw| handle_web_message(&st_msg, "settings", &raw)),
            on_process_failed: Box::new(move |browser_exit| {
                if browser_exit {
                    reset_popup_webview(&st_fail, true);
                }
                enqueue_action(&st_fail, DeferredAction::CloseSettings);
            }),
            on_scale_changed: Box::new(move || resize_settings_to_logical(&st_scale)),
        },
        move |ctrl_res| match ctrl_res {
            Ok(host) => {
                let (visible, hwnd) = {
                    let mut st = st_ready.borrow_mut();
                    if !st.settings_visible || st.settings_hwnd.is_invalid() {
                        (false, HWND::default())
                    } else {
                        st.settings_wv = Some(host.clone());
                        (true, st.settings_hwnd)
                    }
                };
                if !visible {
                    host.close();
                    return;
                }
                resize_settings_to_logical(&st_ready);
                host.set_visible(true);
                unsafe {
                    let _ = ShowWindow(hwnd, SW_SHOW);
                    let _ = SetForegroundWindow(hwnd);
                }
            }
            Err(err) => {
                let can_retry = {
                    let mut st = st_retry.borrow_mut();
                    if !st.settings_retry_used && st.settings_visible && !st.settings_hwnd.is_invalid() {
                        st.settings_retry_used = true;
                        st.wv_env = None;
                        true
                    } else {
                        false
                    }
                };
                if can_retry {
                    let hwnd = st_retry.borrow().settings_hwnd;
                    let st_r2 = st_retry.clone();
                    ensure_wv_env(&st_retry, move |env2| {
                        create_settings_controller(&st_r2, &env2, hwnd, bg_hex.clone());
                    });
                } else {
                    close_settings(&st_retry);
                    show_error_box(&format!("باز کردن پنجره تنظیمات ناموفق بود:\n{}", err.message()));
                }
            }
        },
    );

    if let Err(err) = res {
        close_settings(state);
        show_error_box(&format!("باز کردن پنجره تنظیمات ناموفق بود:\n{}", err.message()));
    }
}

fn resize_settings_to_logical(state: &Rc<RefCell<AppState>>) {
    let (hwnd, wv) = {
        let st = state.borrow();
        (st.settings_hwnd, st.settings_wv.clone())
    };
    if hwnd.is_invalid() {
        return;
    }
    let scale = get_web_scale(wv.as_deref(), 0.0, hwnd);
    let sw = (SETTINGS_LOGICAL_W as f64 * scale).ceil() as i32;
    let sh = (SETTINGS_LOGICAL_H as f64 * scale).ceil() as i32;
    position_settings_window(hwnd, sw, sh);
    if let Some(wv) = wv {
        wv.fill(hwnd);
    }
}

fn close_settings(state: &Rc<RefCell<AppState>>) {
    let (wv, hwnd, had_preview) = {
        let mut st = state.borrow_mut();
        let had_preview = st.preview_config.take().is_some();
        st.settings_visible = false;
        st.settings_ready = false;
        let wv = st.settings_wv.take();
        let hwnd = st.settings_hwnd;
        st.settings_hwnd = HWND::default();
        st.last_settings_chrome_sig.clear();
        let msg_hwnd = st.msg_hwnd;
        unsafe {
            let _ = KillTimer(Some(msg_hwnd), TIMER_PREVIEW_DEBOUNCE);
        }
        (wv, hwnd, had_preview)
    };
    if let Some(wv) = wv {
        wv.close();
    }
    if !hwnd.is_invalid() {
        unsafe {
            if IsWindow(Some(hwnd)).as_bool() {
                let _ = DestroyWindow(hwnd);
            }
        }
    }
    if had_preview {
        add_or_update_tray_icon(state, false);
        update_window_chrome(state, true);
        push_config_preview(state);
    }
    hide_popup(state);
}

fn build_full_state_payload(state: &Rc<RefCell<AppState>>, view: &'static str) -> AppStatePayload {
    let st = state.borrow();
    let cfg = if view == "popup" {
        effective_config(&st)
    } else {
        &st.config
    };
    let now = Local::now();
    let gy = now.year();
    let gm = now.month();
    let gd = now.day();
    // chrono: Sun=0..Sat=6 -> AHK/UI convention: Sun=1..Sat=7
    let wd = now.weekday().num_days_from_sunday() + 1;

    let shamsi = gregorian_to_jalali(gy, gm as i32, gd as i32);
    let hijri = gregorian_to_hijri(gy, gm as i32, gd as i32, cfg.HijriOffset);

    let cities = CITIES
        .iter()
        .enumerate()
        .map(|(i, c)| CityPayload {
            index: i + 1,
            name: c.name,
            lat: c.lat,
            lon: c.lon,
            tz: c.tz,
        })
        .collect();

    AppStatePayload {
        view,
        initialTab: st.settings_tab.clone(),
        appVersion: APP_VERSION,
        nowMinutes: now.hour() * 60 + now.minute(),
        startupEnabled: startup::is_enabled(),
        customEventsCount: st.events.custom_count,
        config: cfg.clone(),
        windowsTheme: st.win_theme.to_payload(),
        calendar: CalendarPayload {
            gy,
            gm,
            gd,
            wd,
            isFriday: wd == 6,
            shamsi: ShamsiDatePayload {
                year: shamsi.year,
                month: shamsi.month,
                day: shamsi.day,
                monthName: FA_MONTHS[(shamsi.month.saturating_sub(1) as usize).min(11)],
                weekdayName: FA_WEEKDAYS[(wd.saturating_sub(1) as usize).min(6)],
            },
            hijri: HijriDatePayload {
                year: hijri.year,
                month: hijri.month,
                day: hijri.day,
                monthName: H_MONTHS[(hijri.month.saturating_sub(1) as usize).min(11)],
            },
            gregorian: GregorianDatePayload {
                year: gy,
                month: gm,
                day: gd,
                monthName: G_MONTHS[(gm.saturating_sub(1) as usize).min(11)],
                weekdayName: G_WEEKDAYS[(wd.saturating_sub(1) as usize).min(6)],
            },
        },
        customEvents: st.events.custom_map.clone(),
        remoteEvents: st.events.remote_events.clone(),
        eventsMeta: st.events.meta_payload(),
        cities,
    }
}

fn push_full_state(state: &Rc<RefCell<AppState>>, target_view: &'static str) {
    let wv = {
        let st = state.borrow();
        if target_view == "popup" {
            st.popup_wv.clone()
        } else {
            st.settings_wv.clone()
        }
    };
    let Some(wv) = wv else { return };
    let payload = build_full_state_payload(state, target_view);
    if let Ok(val) = serde_json::to_value(payload) {
        wv.post_json(&json!({ "type": "state", "payload": val }));
    }
}

fn push_events_update(state: &Rc<RefCell<AppState>>) {
    let (msg, popup_wv, settings_wv) = {
        let st = state.borrow();
        let msg = json!({
            "type": "eventsDatasetUpdated",
            "payload": {
                "remoteEvents": st.events.remote_events,
                "customEvents": st.events.custom_map,
                "customEventsCount": st.events.custom_count,
                "eventsMeta": st.events.meta_payload(),
            }
        });
        (
            msg,
            if st.popup_ready { st.popup_wv.clone() } else { None },
            if st.settings_ready { st.settings_wv.clone() } else { None },
        )
    };
    if let Some(wv) = popup_wv { wv.post_json(&msg); }
    if let Some(wv) = settings_wv { wv.post_json(&msg); }
}

fn send_toast(state: &Rc<RefCell<AppState>>, text: &str, variant: &str) {
    let msg = json!({
        "type": "toast",
        "payload": { "text": text, "variant": variant }
    });
    let (popup_wv, settings_wv) = {
        let st = state.borrow();
        (
            if st.popup_ready { st.popup_wv.clone() } else { None },
            if st.settings_ready { st.settings_wv.clone() } else { None },
        )
    };
    if let Some(wv) = popup_wv { wv.post_json(&msg); }
    if let Some(wv) = settings_wv { wv.post_json(&msg); }
}

fn start_events_update(state: &Rc<RefCell<AppState>>) {
    let (dest, msg_hwnd) = {
        let mut st = state.borrow_mut();
        if st.events.updating {
            return;
        }
        st.events.updating = true;
        st.events.last_error.clear();
        (st.remote_events_path.clone(), st.msg_hwnd)
    };
    push_events_update(state);

    let hwnd_raw = msg_hwnd.0 as usize;
    std::thread::spawn(move || {
        let res = fetch_and_save_events(&dest);
        if let Ok(mut slot) = PENDING_EVENTS_RESULT.lock() {
            *slot = Some(res);
        }
        unsafe {
            let _ = PostMessageW(Some(HWND(hwnd_raw as *mut _)), WM_EVENTS_UPDATED, WPARAM(0), LPARAM(0));
        }
    });
}

fn handle_events_update_finished(state: &Rc<RefCell<AppState>>) {
    let res = PENDING_EVENTS_RESULT.lock().ok().and_then(|mut s| s.take());
    let Some(res) = res else { return };

    let toast = {
        let mut st = state.borrow_mut();
        st.events.updating = false;
        match res {
            Ok((dataset, updated_at, count)) => {
                st.events.remote_events = Some(dataset);
                st.events.source = "updated".to_string();
                st.events.updated_at = updated_at;
                st.events.count = count;
                st.events.last_error.clear();
                (format!("دیتابیس رویدادها بروزرسانی شد ({count} رویداد)."), "ok")
            }
            Err(err) => {
                st.events.last_error = err;
                ("بروزرسانی رویدادها ناموفق بود.".to_string(), "warn")
            }
        }
    };
    push_events_update(state);
    send_toast(state, &toast.0, toast.1);
}

fn handle_web_message(state: &Rc<RefCell<AppState>>, view_name: &'static str, raw: &str) {
    let Ok(msg) = serde_json::from_str::<Value>(raw) else {
        return;
    };
    let Some(mtype) = msg.get("type").and_then(Value::as_str) else {
        return;
    };

    match mtype {
        "ready" => {
            if view_name == "popup" {
                let pending_anchor = {
                    let mut st = state.borrow_mut();
                    st.popup_ready = true;
                    if st.popup_show_pending {
                        st.popup_show_pending = false;
                        Some(st.last_anchor)
                    } else {
                        None
                    }
                };
                push_full_state(state, "popup");
                if let Some((mx, my, from_tray)) = pending_anchor {
                    show_hover_popup(state, mx, my, from_tray);
                }
            } else {
                state.borrow_mut().settings_ready = true;
                push_full_state(state, "settings");
            }
        }

        "resize" => {
            if view_name == "popup" {
                let (should_reposition, anchor) = {
                    let mut st = state.borrow_mut();
                    let w = msg
                        .get("width")
                        .and_then(Value::as_f64)
                        .map(|n| n.ceil() as i32)
                        .unwrap_or(st.popup_logical_w);
                    let h = msg
                        .get("height")
                        .and_then(Value::as_f64)
                        .map(|n| n.ceil() as i32)
                        .unwrap_or(st.popup_logical_h);
                    let dpr = msg
                        .get("dpr")
                        .and_then(Value::as_f64)
                        .unwrap_or(st.popup_last_dpr);
                    let changed = w != st.popup_logical_w
                        || h != st.popup_logical_h
                        || (dpr - st.popup_last_dpr).abs() > 0.01;
                    if w >= 200 && h >= 80 && changed {
                        st.popup_logical_w = w;
                        st.popup_logical_h = h;
                        if dpr > 0.25 {
                            st.popup_last_dpr = dpr;
                        }
                        (st.popup_visible, st.last_anchor)
                    } else {
                        (false, st.last_anchor)
                    }
                };
                if should_reposition {
                    position_and_resize_popup(state, anchor.0, anchor.1, anchor.2);
                }
            }
        }

        "openSettings" => {
            let tab = msg
                .get("tab")
                .and_then(Value::as_str)
                .unwrap_or("theme")
                .to_string();
            enqueue_action(state, DeferredAction::OpenSettings(tab));
        }

        "closeSettings" => enqueue_action(state, DeferredAction::CloseSettings),
        "hidePopup" => enqueue_action(state, DeferredAction::HidePopup),

        "popupInteraction" => {
            let active = msg.get("active").and_then(Value::as_bool).unwrap_or(false);
            state.borrow_mut().popup_interacting = active;
        }

        "setQuickTheme" => {
            if let Some(patch) = msg.get("patch").and_then(Value::as_object) {
                {
                    let mut st = state.borrow_mut();
                    st.config.apply_patch(patch);
                    if let Some(ref mut prev) = st.preview_config {
                        prev.apply_patch(patch);
                    }
                    let _ = st.config.save(&st.ini_path);
                }
                update_window_chrome(state, true);
                update_window_chrome(state, false);
                add_or_update_tray_icon(state, false);
                if state.borrow().settings_ready {
                    push_full_state(state, "settings");
                }
            }
        }

        "previewConfig" => {
            if let Some(cfg_obj) = msg.get("config").and_then(Value::as_object) {
                let msg_hwnd = {
                    let mut st = state.borrow_mut();
                    let mut next = st.preview_config.clone().unwrap_or_else(|| st.config.clone());
                    next.apply_patch(cfg_obj);
                    st.preview_config = Some(next);
                    st.msg_hwnd
                };
                // Defer DWM / tray icon / popup updates onto a coalesced Win32 timer
                // so rapid color or slider changes never block the WebView2 COM callback.
                unsafe {
                    let _ = SetTimer(Some(msg_hwnd), TIMER_PREVIEW_DEBOUNCE, 60, None);
                }
            }
        }

        "saveConfig" => {
            if let Some(cfg_obj) = msg.get("config").and_then(Value::as_object) {
                let msg_hwnd = {
                    let mut st = state.borrow_mut();
                    st.preview_config = None;
                    st.config.apply_patch(cfg_obj);
                    let _ = st.config.save(&st.ini_path);
                    st.msg_hwnd
                };
                unsafe {
                    let _ = KillTimer(Some(msg_hwnd), TIMER_PREVIEW_DEBOUNCE);
                }
                update_window_chrome(state, true);
                update_window_chrome(state, false);
                add_or_update_tray_icon(state, false);
                if state.borrow().popup_ready {
                    push_full_state(state, "popup");
                }
                send_toast(state, "تنظیمات با موفقیت ذخیره شد.", "ok");
                enqueue_action(state, DeferredAction::CloseSettings);
            }
        }

        "refreshEvents" => enqueue_action(state, DeferredAction::RefreshEvents),
        "openEventsFile" => enqueue_action(state, DeferredAction::OpenEventsFile),
        "toggleStartup" => enqueue_action(state, DeferredAction::ToggleStartup),

        "copyText" => {
            if let Some(text) = msg.get("text").and_then(Value::as_str) {
                let hwnd = state.borrow().msg_hwnd;
                clipboard::copy_text(hwnd, text);
            }
        }

        "startDrag" => {
            let (vis, hwnd) = {
                let st = state.borrow();
                (st.settings_visible, st.settings_hwnd)
            };
            if vis && !hwnd.is_invalid() {
                unsafe {
                    let _ = ReleaseCapture();
                    let _ = SendMessageW(hwnd, WM_NCLBUTTONDOWN, Some(WPARAM(HTCAPTION)), Some(LPARAM(0)));
                }
            }
        }

        "reloadApp" => enqueue_action(state, DeferredAction::ReloadApp),
        "quitApp" => enqueue_action(state, DeferredAction::QuitApp),
        _ => {}
    }
}

fn any_mouse_button_down() -> bool {
    unsafe {
        (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0
            || (GetAsyncKeyState(VK_RBUTTON.0 as i32) as u16 & 0x8000) != 0
            || (GetAsyncKeyState(VK_MBUTTON.0 as i32) as u16 & 0x8000) != 0
    }
}

fn get_cursor_pos() -> (i32, i32) {
    let mut pt = POINT::default();
    unsafe {
        let _ = GetCursorPos(&mut pt);
    }
    (pt.x, pt.y)
}

fn cancel_pending_hover(state: &Rc<RefCell<AppState>>) {
    let hwnd = {
        let mut st = state.borrow_mut();
        st.hover_pending = false;
        st.msg_hwnd
    };
    unsafe {
        let _ = KillTimer(Some(hwnd), TIMER_TRY_SHOW_HOVER);
        let _ = KillTimer(Some(hwnd), TIMER_PENDING_HOVER);
    }
}

fn hide_popup(state: &Rc<RefCell<AppState>>) {
    let (msg_hwnd, popup_wv, popup_hwnd) = {
        let mut st = state.borrow_mut();
        st.popup_show_pending = false;
        st.popup_visible = false;
        st.popup_interacting = false;
        (st.msg_hwnd, st.popup_wv.clone(), st.popup_hwnd)
    };
    unsafe {
        let _ = KillTimer(Some(msg_hwnd), TIMER_CHECK_HOVER_LEAVE);
    }
    if let Some(wv) = popup_wv {
        wv.set_visible(false);
        wv.set_memory_low(true);
    }
    if !popup_hwnd.is_invalid() {
        unsafe {
            let _ = ShowWindow(popup_hwnd, SW_HIDE);
        }
    }
}

fn show_popup_near_tray(state: &Rc<RefCell<AppState>>) {
    let (mx, my) = get_cursor_pos();
    let (_, _, _, _, _, _, wr, wb) = get_monitor_rects(mx, my);
    show_hover_popup(state, wr - 180, wb, false);
}

fn show_hover_popup(state: &Rc<RefCell<AppState>>, mx: i32, my: i32, from_tray: bool) {
    let alive = {
        let mut st = state.borrow_mut();
        st.last_anchor = (mx, my, from_tray);
        st.popup_wv.as_ref().map(|w| w.is_alive()).unwrap_or(true)
    };
    if !alive {
        reset_popup_webview(state, true);
    }
    ensure_popup_webview(state);

    let (ready, wv_opt, popup_hwnd, msg_hwnd) = {
        let mut st = state.borrow_mut();
        if !st.popup_ready || st.popup_wv.is_none() {
            st.popup_show_pending = true;
            return;
        }
        st.popup_show_token = st.popup_show_token.wrapping_add(1);
        st.popup_interacting = false;
        (
            true,
            st.popup_wv.clone(),
            st.popup_hwnd,
            st.msg_hwnd,
        )
    };
    if !ready {
        return;
    }

    apply_live_windows_theme(state);
    update_window_chrome(state, true);
    push_full_state(state, "popup");

    let (token, now_mins) = {
        let st = state.borrow();
        let now = Local::now();
        (st.popup_show_token, now.hour() * 60 + now.minute())
    };
    if let Some(ref wv) = wv_opt {
        wv.post_json(&json!({
            "type": "popupShown",
            "payload": { "nowMinutes": now_mins, "showToken": token }
        }));
        wv.set_memory_low(false);
    }

    position_and_resize_popup(state, mx, my, from_tray);
    unsafe {
        let _ = ShowWindow(popup_hwnd, SW_SHOWNOACTIVATE);
    }
    let vis_ok = wv_opt.as_ref().map(|w| w.set_visible(true)).unwrap_or(false);
    if !vis_ok {
        reset_popup_webview(state, true);
        state.borrow_mut().popup_show_pending = true;
        ensure_popup_webview(state);
        return;
    }

    {
        let mut st = state.borrow_mut();
        st.popup_visible = true;
        st.last_active_zone_ms = tick_ms();
    }
    unsafe {
        let _ = SetTimer(Some(msg_hwnd), TIMER_CHECK_HOVER_LEAVE, 80, None);
    }
}

fn position_and_resize_popup(state: &Rc<RefCell<AppState>>, mx: i32, my: i32, from_tray: bool) {
    let (popup_hwnd, wv_opt, logical_w, logical_h, last_dpr, msg_hwnd) = {
        let st = state.borrow();
        (
            st.popup_hwnd,
            st.popup_wv.clone(),
            st.popup_logical_w,
            st.popup_logical_h,
            st.popup_last_dpr,
            st.msg_hwnd,
        )
    };
    if popup_hwnd.is_invalid() {
        return;
    }

    let (ml, mt, mr, mb, _wl, wt, _wr, wb) = get_monitor_rects(mx, my);
    let scale = get_web_scale(wv_opt.as_deref(), last_dpr, popup_hwnd);
    let pw = (logical_w as f64 * scale).ceil() as i32;
    let ph = (logical_h as f64 * scale).ceil() as i32;

    let icon = if from_tray {
        get_tray_icon_rect(msg_hwnd, mx, my)
    } else {
        RectBox { ok: false, left: mx - 12, top: wb, right: mx + 12, bottom: mb }
    };

    let mut anchor_top = icon.top;
    let mut anchor_bot = icon.bottom;
    if icon.bottom >= wb + 10 && icon.top >= wb - 4 {
        anchor_top = icon.top.min(wb);
    } else if icon.top <= wt + 4 && icon.bottom <= wt + 20 {
        anchor_bot = icon.bottom.max(wt);
    }

    let gap = (8.0 * scale).round() as i32;
    let mut px = ((icon.left + icon.right) / 2) - (pw / 2);
    if px < ml + 8 {
        px = ml + 8;
    }
    if px + pw > mr - 8 {
        px = mr - pw - 8;
    }

    let mut py = anchor_top - ph - gap;
    if py < mt + 8 {
        py = anchor_bot + gap;
    }

    unsafe {
        let _ = SetWindowPos(
            popup_hwnd,
            Some(HWND_TOPMOST),
            px,
            py,
            pw,
            ph,
            SWP_NOACTIVATE | SWP_SHOWWINDOW,
        );
    }
    apply_rounded_region(popup_hwnd, pw, ph, (16.0 * scale).round() as i32);
    if let Some(wv) = wv_opt {
        wv.fill(popup_hwnd);
    }

    let mut st = state.borrow_mut();
    st.icon_rect = icon;
    st.popup_rect = RectBox {
        ok: true,
        left: px,
        top: py,
        right: px + pw,
        bottom: py + ph,
    };
}

fn get_web_scale(wv: Option<&WebViewHost>, fallback_dpr: f64, hwnd: HWND) -> f64 {
    if let Some(w) = wv {
        let s = w.scale();
        if s > 0.25 {
            return s;
        }
    }
    if fallback_dpr > 0.25 {
        return fallback_dpr;
    }
    get_window_dpi(hwnd) as f64 / 96.0
}

fn get_window_dpi(hwnd: HWND) -> u32 {
    unsafe {
        let d = GetDpiForWindow(hwnd);
        if d > 0 { d } else { 96 }
    }
}

fn get_monitor_rects(x: i32, y: i32) -> (i32, i32, i32, i32, i32, i32, i32, i32) {
    unsafe {
        let hmon = MonitorFromPoint(POINT { x, y }, MONITOR_DEFAULTTONEAREST);
        let mut mi = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if GetMonitorInfoW(hmon, &mut mi).as_bool() {
            let r = mi.rcMonitor;
            let w = mi.rcWork;
            return (r.left, r.top, r.right, r.bottom, w.left, w.top, w.right, w.bottom);
        }
        let mut dx = 96u32;
        let mut dy = 96u32;
        let _ = GetDpiForMonitor(hmon, MDT_EFFECTIVE_DPI, &mut dx, &mut dy);
        (0, 0, 1920, 1080, 0, 0, 1920, 1040)
    }
}

fn position_settings_window(hwnd: HWND, w: i32, h: i32) {
    let (mx, my) = get_cursor_pos();
    let (_, _, _, _, wl, wt, wr, wb) = get_monitor_rects(mx, my);
    let px = wl + ((wr - wl - w) / 2);
    let py = (wt + ((wb - wt - h) / 2)).clamp(wt + 8, (wb - h - 8).max(wt + 8));

    unsafe {
        let _ = SetWindowPos(
            hwnd,
            Some(HWND_TOPMOST),
            px,
            py,
            w,
            h,
            SWP_NOACTIVATE,
        );
    }
}

fn get_tray_icon_rect(msg_hwnd: HWND, mx: i32, my: i32) -> RectBox {
    let ident = NOTIFYICONIDENTIFIER {
        cbSize: std::mem::size_of::<NOTIFYICONIDENTIFIER>() as u32,
        hWnd: msg_hwnd,
        uID: TRAY_UID,
        ..Default::default()
    };
    unsafe {
        if let Ok(rc) = Shell_NotifyIconGetRect(&ident) {
            if rc.right > rc.left
                && rc.bottom > rc.top
                && mx >= rc.left - 12
                && mx <= rc.right + 12
                && my >= rc.top - 12
                && my <= rc.bottom + 12
            {
                return RectBox {
                    ok: true,
                    left: rc.left,
                    top: rc.top,
                    right: rc.right,
                    bottom: rc.bottom,
                };
            }
        }
    }

    let (_, mt, _, mb, _, wt, _, wb) = get_monitor_rects(mx, my);
    if my >= wb {
        return RectBox { ok: false, left: mx - 12, top: wb, right: mx + 12, bottom: mb };
    }
    if my <= wt {
        return RectBox { ok: false, left: mx - 12, top: mt, right: mx + 12, bottom: wt };
    }

    unsafe {
        let under = WindowFromPoint(POINT { x: mx, y: my });
        if !under.is_invalid() {
            let root = GetAncestor(under, GA_ROOT);
            if !root.is_invalid() {
                let mut wrc = RECT::default();
                if GetWindowRect(root, &mut wrc).is_ok()
                    && (wrc.right - wrc.left) < 420
                    && (wrc.bottom - wrc.top) < 420
                {
                    return RectBox {
                        ok: false,
                        left: mx - 12,
                        top: wrc.top,
                        right: mx + 12,
                        bottom: wrc.bottom,
                    };
                }
            }
        }
    }
    RectBox { ok: false, left: mx - 12, top: my - 18, right: mx + 12, bottom: my + 12 }
}

fn show_tray_menu(state: &Rc<RefCell<AppState>>) {
    let hwnd = state.borrow().msg_hwnd;
    let startup_on = startup::is_enabled();
    unsafe {
        let Ok(menu) = CreatePopupMenu() else {
            return;
        };
        let _ = AppendMenuW(menu, MF_STRING, MENU_SHOW_POPUP as usize, w!("نمایش پاپ‌آپ"));
        let _ = AppendMenuW(menu, MF_STRING, MENU_OPEN_SETTINGS as usize, w!("تنظیمات و تم..."));
        let _ = AppendMenuW(menu, MF_STRING, MENU_UPDATE_EVENTS as usize, w!("بروزرسانی دیتابیس رویدادها"));
        let _ = AppendMenuW(menu, MF_STRING, MENU_EDIT_EVENTS as usize, w!("ویرایش رویدادهای سفارشی"));
        let _ = AppendMenuW(menu, MF_STRING, MENU_REFRESH_ALL as usize, w!("بروزرسانی آیکون"));
        let _ = AppendMenuW(menu, MF_SEPARATOR, 0, PCWSTR::null());
        let _ = AppendMenuW(menu, MF_STRING, MENU_TOGGLE_STARTUP as usize, w!("شروع خودکار با ویندوز"));
        let _ = CheckMenuItem(
            menu,
            MENU_TOGGLE_STARTUP,
            (MF_BYCOMMAND | if startup_on { MF_CHECKED } else { MF_UNCHECKED }).0,
        );
        let _ = AppendMenuW(menu, MF_SEPARATOR, 0, PCWSTR::null());
        let _ = AppendMenuW(menu, MF_STRING, MENU_RELOAD as usize, w!("راه‌اندازی مجدد"));
        let _ = AppendMenuW(menu, MF_STRING, MENU_QUIT as usize, w!("خروج"));

        let (mx, my) = get_cursor_pos();
        let _ = SetForegroundWindow(hwnd);
        let cmd = TrackPopupMenu(menu, TPM_RETURNCMD | TPM_BOTTOMALIGN | TPM_RIGHTBUTTON, mx, my, Some(0), hwnd, None);
        let _ = PostMessageW(Some(hwnd), 0, WPARAM(0), LPARAM(0));
        let _ = DestroyMenu(menu);

        match cmd.0 as u32 {
            MENU_SHOW_POPUP => show_popup_near_tray(state),
            MENU_OPEN_SETTINGS => open_settings(state, "theme"),
            MENU_UPDATE_EVENTS => start_events_update(state),
            MENU_EDIT_EVENTS => {
                let p = state.borrow().events_txt_path.clone();
                open_events_file(&p);
            }
            MENU_REFRESH_ALL => refresh_all(state),
            MENU_TOGGLE_STARTUP => {
                startup::toggle();
                if state.borrow().settings_ready {
                    push_full_state(state, "settings");
                }
            }
            MENU_RELOAD => {
                state.borrow_mut().restarting = true;
                PostQuitMessage(0);
            }
            MENU_QUIT => PostQuitMessage(0),
            _ => {}
        }
    }
}

fn tick_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn show_error_box(text: &str) {
    let text_u16: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
    unsafe {
        let _ = MessageBoxW(
            None,
            PCWSTR(text_u16.as_ptr()),
            w!("تقویم شمسی"),
            MB_OK | MB_ICONERROR,
        );
    }
}

unsafe extern "system" fn msg_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_TRAYICON => {
            with_app(|state| {
                let event = (lparam.0 as u32) & 0xFFFF;
                match event {
                    WM_LBUTTONDOWN | WM_LBUTTONUP | WM_RBUTTONDOWN | WM_MBUTTONDOWN | WM_MBUTTONUP => {
                        cancel_pending_hover(state);
                        hide_popup(state);
                    }
                    WM_RBUTTONUP => {
                        cancel_pending_hover(state);
                        hide_popup(state);
                        show_tray_menu(state);
                    }
                    WM_LBUTTONDBLCLK => {
                        cancel_pending_hover(state);
                        hide_popup(state);
                        enqueue_action(state, DeferredAction::OpenSettings("theme".to_string()));
                    }
                    WM_MOUSEMOVE => {
                        if any_mouse_button_down() {
                            cancel_pending_hover(state);
                            hide_popup(state);
                            return;
                        }
                        let (mx, my) = get_cursor_pos();
                        let (is_vis, need_arm, delay_ms) = {
                            let mut st = state.borrow_mut();
                            if st.popup_visible {
                                st.last_active_zone_ms = tick_ms();
                                (true, false, 0)
                            } else if !st.hover_pending
                                || (mx - st.pending_x).abs() > 14
                                || (my - st.pending_y).abs() > 14
                            {
                                st.pending_x = mx;
                                st.pending_y = my;
                                st.hover_pending = true;
                                (false, true, st.config.HoverDelayMs.max(150) as u32)
                            } else {
                                (false, false, 0)
                            }
                        };
                        if !is_vis && need_arm {
                            let _ = SetTimer(Some(hwnd), TIMER_TRY_SHOW_HOVER, delay_ms, None);
                            let _ = SetTimer(Some(hwnd), TIMER_PENDING_HOVER, 60, None);
                        }
                    }
                    _ => {}
                }
            });
            LRESULT(0)
        }

        WM_SETTINGCHANGE | WM_DWMCOLORIZATIONCOLORCHANGED => {
            let _ = SetTimer(Some(hwnd), TIMER_THEME_DEBOUNCE, 150, None);
            DefWindowProcW(hwnd, msg, wparam, lparam)
        }

        WM_EVENTS_UPDATED => {
            with_app(handle_events_update_finished);
            LRESULT(0)
        }

        WM_DEFERRED_ACTION => {
            with_app(drain_deferred_actions);
            LRESULT(0)
        }

        WM_TIMER => {
            with_app(|state| match wparam.0 {
                TIMER_WARMUP_POPUP => {
                    let _ = KillTimer(Some(hwnd), TIMER_WARMUP_POPUP);
                    ensure_popup_webview(state);
                }
                TIMER_THEME_DEBOUNCE => {
                    let _ = KillTimer(Some(hwnd), TIMER_THEME_DEBOUNCE);
                    apply_live_windows_theme(state);
                }
                TIMER_PREVIEW_DEBOUNCE => {
                    let _ = KillTimer(Some(hwnd), TIMER_PREVIEW_DEBOUNCE);
                    update_window_chrome(state, true);
                    update_window_chrome(state, false);
                    add_or_update_tray_icon(state, false);
                    push_config_preview(state);
                }
                TIMER_DAY_CHANGE => {
                    let now = Local::now();
                    let key = format!("{:04}{:02}{:02}", now.year(), now.month(), now.day());
                    let changed = {
                        let mut st = state.borrow_mut();
                        if st.last_date_key != key {
                            st.last_date_key = key;
                            true
                        } else {
                            false
                        }
                    };
                    if changed {
                        refresh_all(state);
                    }
                }
                TIMER_PENDING_HOVER => {
                    let (pending, vis, px, py) = {
                        let st = state.borrow();
                        (st.hover_pending, st.popup_visible, st.pending_x, st.pending_y)
                    };
                    if !pending || vis {
                        let _ = KillTimer(Some(hwnd), TIMER_PENDING_HOVER);
                        return;
                    }
                    if any_mouse_button_down() {
                        cancel_pending_hover(state);
                        return;
                    }
                    let (cx, cy) = get_cursor_pos();
                    let rc = get_tray_icon_rect(hwnd, px, py);
                    let outside = if rc.ok {
                        cx < rc.left - 8 || cx > rc.right + 8 || cy < rc.top - 8 || cy > rc.bottom + 8
                    } else {
                        (cx - px).abs() > 20 || (cy - py).abs() > 20
                    };
                    if outside {
                        cancel_pending_hover(state);
                    }
                }
                TIMER_TRY_SHOW_HOVER => {
                    let _ = KillTimer(Some(hwnd), TIMER_TRY_SHOW_HOVER);
                    let (pending, vis, px, py) = {
                        let st = state.borrow();
                        (st.hover_pending, st.popup_visible, st.pending_x, st.pending_y)
                    };
                    if !pending || vis {
                        return;
                    }
                    cancel_pending_hover(state);
                    if any_mouse_button_down() {
                        return;
                    }
                    let (cx, cy) = get_cursor_pos();
                    let rc = get_tray_icon_rect(hwnd, px, py);
                    let outside = if rc.ok {
                        cx < rc.left - 8 || cx > rc.right + 8 || cy < rc.top - 8 || cy > rc.bottom + 8
                    } else {
                        (cx - px).abs() > 20 || (cy - py).abs() > 20
                    };
                    if !outside {
                        show_hover_popup(state, cx, cy, true);
                    }
                }
                TIMER_CHECK_HOVER_LEAVE => {
                    let (vis, interacting, popup_rc, icon_rc, last_tick) = {
                        let st = state.borrow();
                        (
                            st.popup_visible,
                            st.popup_interacting,
                            st.popup_rect,
                            st.icon_rect,
                            st.last_active_zone_ms,
                        )
                    };
                    if !vis {
                        let _ = KillTimer(Some(hwnd), TIMER_CHECK_HOVER_LEAVE);
                        return;
                    }
                    if interacting {
                        state.borrow_mut().last_active_zone_ms = tick_ms();
                        return;
                    }
                    let (cx, cy) = get_cursor_pos();
                    let in_popup = cx >= popup_rc.left - 4
                        && cx <= popup_rc.right + 4
                        && cy >= popup_rc.top - 4
                        && cy <= popup_rc.bottom + 4;
                    let in_icon = cx >= icon_rc.left - 6
                        && cx <= icon_rc.right + 6
                        && cy >= icon_rc.top - 6
                        && cy <= icon_rc.bottom + 6;
                    let in_bridge = if popup_rc.bottom <= icon_rc.top {
                        cy >= popup_rc.bottom - 2
                            && cy <= icon_rc.top + 2
                            && cx >= popup_rc.left.min(icon_rc.left) - 6
                            && cx <= popup_rc.right.max(icon_rc.right) + 6
                    } else if popup_rc.top >= icon_rc.bottom {
                        cy >= icon_rc.bottom - 2
                            && cy <= popup_rc.top + 2
                            && cx >= popup_rc.left.min(icon_rc.left) - 6
                            && cx <= popup_rc.right.max(icon_rc.right) + 6
                    } else {
                        false
                    };
                    if !in_popup && any_mouse_button_down() {
                        hide_popup(state);
                        return;
                    }
                    if in_popup || in_icon || in_bridge {
                        state.borrow_mut().last_active_zone_ms = tick_ms();
                    } else if tick_ms().saturating_sub(last_tick) > 300 {
                        hide_popup(state);
                    }
                }
                _ => {}
            });
            LRESULT(0)
        }

        WM_DESTROY => {
            PostQuitMessage(0);
            LRESULT(0)
        }

        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

unsafe extern "system" fn popup_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        windows::Win32::UI::WindowsAndMessaging::WM_ERASEBKGND => {
            let color: COLORREF = with_app(|state| {
                let st = state.borrow();
                hex_to_colorref(effective_config(&st).active_base_bg_hex(st.win_theme.apps_use_light_theme))
            })
            .unwrap_or(COLORREF(0x0024_1E1C));
            let brush: HBRUSH = CreateSolidBrush(color);
            let mut rc = RECT::default();
            let _ = windows::Win32::UI::WindowsAndMessaging::GetClientRect(hwnd, &mut rc);
            windows::Win32::Graphics::Gdi::FillRect(windows::Win32::Graphics::Gdi::HDC(wparam.0 as *mut _), &rc, brush);
            let _ = DeleteObject(brush.into());
            LRESULT(1)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

unsafe extern "system" fn settings_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_CLOSE => {
            with_app(|state| enqueue_action(state, DeferredAction::CloseSettings));
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}
