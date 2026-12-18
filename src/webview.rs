//! Shared WebView2 environment and embedded frontend hosting (rust-embed + WebResourceRequested).

use std::path::Path;
use std::rc::Rc;

use rust_embed::RustEmbed;
use serde_json::Value;
use webview2_com::Microsoft::Web::WebView2::Win32::{
    CreateCoreWebView2EnvironmentWithOptions, ICoreWebView2, ICoreWebView2Controller,
    ICoreWebView2Controller2, ICoreWebView2Controller3, ICoreWebView2Environment,
    ICoreWebView2Settings3, ICoreWebView2_19, COREWEBVIEW2_BOUNDS_MODE_USE_RAW_PIXELS,
    COREWEBVIEW2_COLOR, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL, COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
};
use webview2_com::{
    CreateCoreWebView2ControllerCompletedHandler,
    CreateCoreWebView2EnvironmentCompletedHandler, ProcessFailedEventHandler,
    RasterizationScaleChangedEventHandler, WebMessageReceivedEventHandler,
    WebResourceRequestedEventHandler,
};
use windows::core::{w, Interface, HSTRING, PCWSTR};
use windows::Win32::Foundation::{HWND, RECT};
use windows::Win32::System::Com::IStream;
use windows::Win32::UI::Shell::SHCreateMemStream;
use windows::Win32::UI::WindowsAndMessaging::GetClientRect;
use windows_core::PWSTR;

use crate::theme::parse_hex_rgb;

#[derive(RustEmbed)]
#[folder = "web/dist"]
struct EmbeddedWebAssets;

pub const VIRTUAL_ORIGIN: &str = "https://app.local";

pub fn create_environment<F>(data_dir: &Path, on_done: F) -> windows::core::Result<()>
where
    F: FnOnce(windows::core::Result<ICoreWebView2Environment>) + 'static,
{
    let _ = std::fs::create_dir_all(data_dir);
    let data_dir_h = HSTRING::from(data_dir.as_os_str());
    let options = webview2_com::CoreWebView2EnvironmentOptions::default();
    let args_str = "--disable-features=Translate,msWebOOUI,msPdfOOUI,MediaRouter,AutofillServerCommunication --disable-background-networking --no-first-run --disable-sync";
    unsafe {
        options.set_additional_browser_arguments(args_str.to_string());
    }
    let opts_iface: webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2EnvironmentOptions =
        options.into();

    let handler = CreateCoreWebView2EnvironmentCompletedHandler::create(Box::new(
        move |err, env| {
            if let Err(e) = err {
                on_done(Err(e));
            } else if let Some(env) = env {
                on_done(Ok(env));
            } else {
                on_done(Err(windows::core::Error::empty()));
            }
            Ok(())
        },
    ));

    unsafe {
        CreateCoreWebView2EnvironmentWithOptions(
            PCWSTR::null(),
            PCWSTR(data_dir_h.as_ptr()),
            &opts_iface,
            &handler,
        )
    }
}

pub struct WebViewHost {
    pub controller: ICoreWebView2Controller,
    pub core: ICoreWebView2,
    pub env: ICoreWebView2Environment,
}

pub struct WebViewCallbacks {
    pub on_message: Box<dyn Fn(String) + 'static>,
    pub on_process_failed: Box<dyn Fn(bool) + 'static>,
    pub on_scale_changed: Box<dyn Fn() + 'static>,
}

impl WebViewHost {
    pub fn create_for_window(
        env: &ICoreWebView2Environment,
        hwnd: HWND,
        view_hash: &'static str,
        initial_bg_hex: &str,
        callbacks: WebViewCallbacks,
        on_ready: impl FnOnce(windows::core::Result<Rc<WebViewHost>>) + 'static,
    ) -> windows::core::Result<()> {
        let WebViewCallbacks {
            on_message,
            on_process_failed,
            on_scale_changed,
        } = callbacks;
        let env_clone = env.clone();
        let bg_hex = initial_bg_hex.to_string();

        let handler = CreateCoreWebView2ControllerCompletedHandler::create(Box::new(
            move |err, ctrl| {
                if let Err(e) = err {
                    on_ready(Err(e));
                    return Ok(());
                }
                let Some(controller) = ctrl else {
                    on_ready(Err(windows::core::Error::empty()));
                    return Ok(());
                };

                let core = unsafe { controller.CoreWebView2() };
                let core = match core {
                    Ok(c) => c,
                    Err(e) => {
                        on_ready(Err(e));
                        return Ok(());
                    }
                };

                if let Ok(settings) = unsafe { core.Settings() } {
                    unsafe {
                        let _ = settings.SetAreDefaultContextMenusEnabled(false);
                        let _ = settings.SetAreDevToolsEnabled(false);
                        let _ = settings.SetIsStatusBarEnabled(false);
                        let _ = settings.SetIsZoomControlEnabled(false);
                        if let Ok(settings3) = settings.cast::<ICoreWebView2Settings3>() {
                            let _ = settings3.SetAreBrowserAcceleratorKeysEnabled(false);
                        }
                    }
                }

                if let Ok(ctrl3) = controller.cast::<ICoreWebView2Controller3>() {
                    unsafe {
                        let _ = ctrl3.SetBoundsMode(COREWEBVIEW2_BOUNDS_MODE_USE_RAW_PIXELS);
                        let _ = ctrl3.SetShouldDetectMonitorScaleChanges(true);
                        let scale_cb = RasterizationScaleChangedEventHandler::create(Box::new(
                            move |_, _| {
                                on_scale_changed();
                                Ok(())
                            },
                        ));
                        let mut token = 0i64;
                        let _ = ctrl3.add_RasterizationScaleChanged(&scale_cb, &mut token);
                    }
                }

                let host = Rc::new(WebViewHost {
                    controller,
                    core,
                    env: env_clone,
                });
                host.set_bg_color(&bg_hex);
                host.install_embedded_asset_handler();

                unsafe {
                    let msg_cb =
                        WebMessageReceivedEventHandler::create(Box::new(move |_, args| {
                            if let Some(args) = args {
                                let mut ptr = PWSTR::null();
                                if args.WebMessageAsJson(&mut ptr).is_ok() && !ptr.is_null() {
                                    let s = ptr.to_string().unwrap_or_default();
                                    windows::Win32::System::Com::CoTaskMemFree(Some(
                                        ptr.0 as *const _,
                                    ));
                                    if !s.is_empty() {
                                        on_message(s);
                                    }
                                }
                            }
                            Ok(())
                        }));
                    let mut token = 0i64;
                    let _ = host.core.add_WebMessageReceived(&msg_cb, &mut token);

                    let fail_cb = ProcessFailedEventHandler::create(Box::new(move |_, args| {
                        let mut is_browser_exit = false;
                        if let Some(args) = args {
                            let mut kind = Default::default();
                            if args.ProcessFailedKind(&mut kind).is_ok() {
                                is_browser_exit = kind.0 == 0;
                            }
                        }
                        on_process_failed(is_browser_exit);
                        Ok(())
                    }));
                    let _ = host.core.add_ProcessFailed(&fail_cb, &mut token);
                }

                host.fill(hwnd);
                let nav_url = format!("{VIRTUAL_ORIGIN}/index.html#{view_hash}");
                let nav_h = HSTRING::from(nav_url);
                unsafe {
                    let _ = host.core.Navigate(PCWSTR(nav_h.as_ptr()));
                }

                on_ready(Ok(host));
                Ok(())
            },
        ));

        unsafe { env.CreateCoreWebView2Controller(hwnd, &handler) }
    }

    fn install_embedded_asset_handler(&self) {
        let env = self.env.clone();
        unsafe {
            let _ = self.core.AddWebResourceRequestedFilter(
                w!("https://app.local/*"),
                COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
            );

            let handler = WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else {
                    return Ok(());
                };
                let Ok(req) = args.Request() else {
                    return Ok(());
                };
                let mut uri_ptr = PWSTR::null();
                if req.Uri(&mut uri_ptr).is_err() || uri_ptr.is_null() {
                    return Ok(());
                }
                let uri = uri_ptr.to_string().unwrap_or_default();
                windows::Win32::System::Com::CoTaskMemFree(Some(uri_ptr.0 as *const _));

                let Some(rest) = uri.strip_prefix(VIRTUAL_ORIGIN) else {
                    return Ok(());
                };
                let path = rest
                    .split('#')
                    .next()
                    .unwrap_or("")
                    .split('?')
                    .next()
                    .unwrap_or("")
                    .trim_start_matches('/');
                let asset_path = if path.is_empty() { "index.html" } else { path };

                if let Some(file) = EmbeddedWebAssets::get(asset_path) {
                    let bytes = file.data;
                    let stream: Option<IStream> = SHCreateMemStream(Some(bytes.as_ref()));
                    if let Some(stream) = stream {
                        let content_type = mime_for_path(asset_path);
                        let headers = HSTRING::from(format!(
                            "Content-Type: {content_type}\r\nCache-Control: no-cache"
                        ));
                        if let Ok(resp) = env.CreateWebResourceResponse(
                            &stream,
                            200,
                            w!("OK"),
                            PCWSTR(headers.as_ptr()),
                        ) {
                            let _ = args.SetResponse(&resp);
                        }
                    }
                } else {
                    let headers = HSTRING::from("Content-Type: text/plain; charset=utf-8");
                    if let Ok(resp) = env.CreateWebResourceResponse(
                        None,
                        404,
                        w!("Not Found"),
                        PCWSTR(headers.as_ptr()),
                    ) {
                        let _ = args.SetResponse(&resp);
                    }
                }
                Ok(())
            }));

            let mut token = 0i64;
            let _ = self.core.add_WebResourceRequested(&handler, &mut token);
        }
    }

    pub fn is_alive(&self) -> bool {
        unsafe {
            let mut hwnd = HWND::default();
            self.controller.ParentWindow(&mut hwnd).is_ok() && !hwnd.is_invalid()
        }
    }

    pub fn fill(&self, hwnd: HWND) {
        let mut rc = RECT::default();
        unsafe {
            if GetClientRect(hwnd, &mut rc).is_ok() {
                let _ = self.controller.SetBounds(rc);
            }
        }
    }

    pub fn set_visible(&self, visible: bool) -> bool {
        unsafe { self.controller.SetIsVisible(visible).is_ok() }
    }

    pub fn set_bg_color(&self, hex: &str) {
        let (r, g, b) = parse_hex_rgb(hex);
        if let Ok(ctrl2) = self.controller.cast::<ICoreWebView2Controller2>() {
            unsafe {
                let _ = ctrl2.SetDefaultBackgroundColor(COREWEBVIEW2_COLOR {
                    A: 255,
                    R: r,
                    G: g,
                    B: b,
                });
            }
        }
    }

    pub fn set_memory_low(&self, low: bool) {
        if let Ok(core19) = self.core.cast::<ICoreWebView2_19>() {
            unsafe {
                let level = if low {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
                } else {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
                };
                let _ = core19.SetMemoryUsageTargetLevel(level);
            }
        }
    }

    pub fn scale(&self) -> f64 {
        let mut scale = 0.0f64;
        if let Ok(ctrl3) = self.controller.cast::<ICoreWebView2Controller3>() {
            unsafe {
                let _ = ctrl3.RasterizationScale(&mut scale);
            }
        }
        let mut zoom = 1.0f64;
        unsafe {
            let _ = self.controller.ZoomFactor(&mut zoom);
        }
        if scale > 0.25 {
            scale * if zoom > 0.25 { zoom } else { 1.0 }
        } else {
            0.0
        }
    }

    pub fn post_json(&self, value: &Value) {
        if let Ok(s) = serde_json::to_string(value) {
            let h = HSTRING::from(s);
            unsafe {
                let _ = self.core.PostWebMessageAsJson(PCWSTR(h.as_ptr()));
            }
        }
    }

    pub fn close(&self) {
        unsafe {
            let _ = self.controller.Close();
        }
    }
}

fn mime_for_path(path: &str) -> &'static str {
    let lower = path.to_ascii_lowercase();
    if lower.ends_with(".html") {
        "text/html; charset=utf-8"
    } else if lower.ends_with(".js") || lower.ends_with(".mjs") {
        "application/javascript; charset=utf-8"
    } else if lower.ends_with(".css") {
        "text/css; charset=utf-8"
    } else if lower.ends_with(".woff2") {
        "font/woff2"
    } else if lower.ends_with(".woff") {
        "font/woff"
    } else if lower.ends_with(".svg") {
        "image/svg+xml"
    } else if lower.ends_with(".png") {
        "image/png"
    } else if lower.ends_with(".json") {
        "application/json; charset=utf-8"
    } else if lower.ends_with(".ico") {
        "image/x-icon"
    } else {
        "application/octet-stream"
    }
}
