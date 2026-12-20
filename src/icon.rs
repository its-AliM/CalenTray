//! In-memory GDI+ auto-fit vector tray icon renderer (zero temp files on disk).

use std::ptr;
use std::sync::atomic::{AtomicUsize, Ordering};

use windows::core::{w, PCWSTR};
use windows::Win32::Graphics::GdiPlus::{
    FillModeAlternate, FontStyleBold, FontStyleRegular, GdipAddPathArc, GdipAddPathEllipse,
    GdipAddPathRectangle, GdipAddPathString, GdipClosePathFigure, GdipCreateBitmapFromScan0,
    GdipCreateFontFamilyFromName, GdipCreateHICONFromBitmap, GdipCreateMatrix, GdipCreatePath,
    GdipCreatePen1, GdipCreateSolidFill, GdipCreateStringFormat, GdipDeleteBrush,
    GdipDeleteFontFamily, GdipDeleteGraphics, GdipDeleteMatrix, GdipDeletePath, GdipDeletePen,
    GdipDeleteStringFormat, GdipDisposeImage, GdipDrawPath, GdipFillPath,
    GdipGetImageGraphicsContext, GdipGetPathWorldBounds, GdipGraphicsClear, GdipScaleMatrix,
    GdipSetPenLineJoin, GdipSetPixelOffsetMode, GdipSetSmoothingMode, GdipSetTextRenderingHint,
    GdipTransformPath, GdipTranslateMatrix, GdiplusShutdown, GdiplusStartup, GdiplusStartupInput,
    GpBitmap, GpFontFamily, GpGraphics, GpPath, GpPen, GpSolidFill, GpStringFormat, LineJoinRound,
    Matrix, MatrixOrderAppend, PixelOffsetModeHighQuality, RectF, SmoothingModeAntiAlias, Status,
    StringFormatFlagsNoClip, TextRenderingHintAntiAlias, UnitPixel,
};
use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, HICON, SM_CXSMICON};

use crate::calendar::to_persian_digits;
use crate::config::AppConfig;
use crate::theme::{parse_hex_rgb, parse_hex_rgba};

static GDIPLUS_TOKEN: AtomicUsize = AtomicUsize::new(0);

fn ensure_gdiplus() -> bool {
    if GDIPLUS_TOKEN.load(Ordering::Acquire) != 0 {
        return true;
    }
    unsafe {
        let input = GdiplusStartupInput {
            GdiplusVersion: 1,
            DebugEventCallback: 0,
            SuppressBackgroundThread: false.into(),
            SuppressExternalCodecs: false.into(),
        };
        let mut token: usize = 0;
        if GdiplusStartup(&mut token, &input, ptr::null_mut()) == Status(0) && token != 0 {
            GDIPLUS_TOKEN.store(token, Ordering::Release);
            true
        } else {
            false
        }
    }
}

pub fn shutdown_gdiplus() {
    let token = GDIPLUS_TOKEN.swap(0, Ordering::AcqRel);
    if token != 0 {
        unsafe {
            GdiplusShutdown(token);
        }
    }
}

const PIXEL_FORMAT_32BPP_ARGB: i32 = 0x0026_200A;

fn argb(a: u8, r: u8, g: u8, b: u8) -> u32 {
    ((a as u32) << 24) | ((r as u32) << 16) | ((g as u32) << 8) | (b as u32)
}

fn hex_argb(hex: &str) -> u32 {
    let (r, g, b, a) = parse_hex_rgba(hex);
    argb(a, r, g, b)
}

struct RenderParams<'a> {
    text: String,
    font_name: &'a str,
    font_weight: i32, // 300 ..= 900
    text_scale: f32,  // 0.5 ..= 1.0
    fg_color: u32,
    bg_shape: &'a str, // "none" | "square" | "circle"
    bg_color: u32,
    bg_radius_pct: f32, // 0.0 ..= 0.5
    border_enabled: bool,
    border_color: u32,
}

pub fn render_day_hicon(
    day: u32,
    cfg: &AppConfig,
    accent_hex: &str,
    system_use_light_theme: bool,
) -> Option<HICON> {
    let day_raw = day.to_string();
    let formatted_day = if cfg.IconDigits == "en" {
        day_raw
    } else {
        to_persian_digits(&day_raw)
    };

    let custom_text = cfg.IconCustomText.trim();
    let params = match cfg.IconStyle.as_str() {
        "badge" => {
            let (ar, ag, ab) = parse_hex_rgb(accent_hex);
            let lum = (0.299 * ar as f64 + 0.587 * ag as f64 + 0.114 * ab as f64) / 255.0;
            let fg = if lum > 0.62 {
                argb(0xFF, 0x0F, 0x17, 0x2A)
            } else {
                argb(0xFF, 0xFF, 0xFF, 0xFF)
            };
            RenderParams {
                text: formatted_day,
                font_name: "Segoe UI",
                font_weight: 700,
                text_scale: 0.90,
                fg_color: fg,
                bg_shape: "square",
                bg_color: argb(0xFF, ar, ag, ab),
                bg_radius_pct: 0.21,
                border_enabled: false,
                border_color: 0,
            }
        }
        "white" => RenderParams {
            text: formatted_day,
            font_name: "Segoe UI",
            font_weight: 700,
            text_scale: 0.96,
            fg_color: argb(0xFF, 0xFF, 0xFF, 0xFF),
            bg_shape: "none",
            bg_color: 0,
            bg_radius_pct: 0.0,
            border_enabled: false,
            border_color: 0,
        },
        "black" => RenderParams {
            text: formatted_day,
            font_name: "Segoe UI",
            font_weight: 700,
            text_scale: 0.96,
            fg_color: argb(0xFF, 0x11, 0x18, 0x27),
            bg_shape: "none",
            bg_color: 0,
            bg_radius_pct: 0.0,
            border_enabled: false,
            border_color: 0,
        },
        "custom" => {
            let text = if custom_text.is_empty() {
                formatted_day
            } else {
                custom_text.to_string()
            };
            let shape = match cfg.IconBgShape.as_str() {
                "none" => "none",
                "circle" => "circle",
                _ => "square",
            };
            RenderParams {
                text,
                font_name: &cfg.IconFont,
                font_weight: cfg.IconFontWeight.clamp(300, 900),
                text_scale: (cfg.IconTextScale.clamp(50, 100) as f32) / 100.0,
                fg_color: hex_argb(&cfg.IconTextColor),
                bg_shape: shape,
                bg_color: hex_argb(&cfg.IconBgColor),
                bg_radius_pct: (cfg.IconBgRadius.clamp(0, 50) as f32) / 100.0,
                border_enabled: cfg.IconBorderEnabled == 1,
                border_color: hex_argb(&cfg.IconBorderColor),
            }
        }
        _ => {
            // "auto"
            let fg = if system_use_light_theme {
                argb(0xFF, 0x11, 0x18, 0x27)
            } else {
                argb(0xFF, 0xFF, 0xFF, 0xFF)
            };
            RenderParams {
                text: formatted_day,
                font_name: "Segoe UI",
                font_weight: 700,
                text_scale: 0.96,
                fg_color: fg,
                bg_shape: "none",
                bg_color: 0,
                bg_radius_pct: 0.0,
                border_enabled: false,
                border_color: 0,
            }
        }
    };

    let utf16_text: Vec<u16> = params.text.encode_utf16().chain(std::iter::once(0)).collect();

    if !ensure_gdiplus() {
        return None;
    }

    // Render at double native taskbar icon size (minimum 48) for super sharp anti-aliasing.
    let sm = unsafe { GetSystemMetrics(SM_CXSMICON) }.max(16);
    let size = (sm * 2).clamp(48, 96);

    unsafe { build_icon_bitmap(size, &utf16_text, &params) }
}

/// Map a continuous CSS-style weight (300..=900) to GDI+ FontStyle + smooth outline thickening
/// so there is no abrupt jump between Regular and Bold.
fn font_style_and_stroke(weight: i32, size: f32) -> (i32, f32) {
    let w = weight.clamp(300, 900);
    if w >= 700 {
        // 700 = crisp native Bold (no bloated extra stroke), 800/900 add subtle thickening.
        let t = (w - 700) as f32 / 200.0;
        (FontStyleBold.0, t * size * 0.022)
    } else if w > 400 {
        // 400..699 smoothly thickens Regular toward Bold.
        let t = (w - 400) as f32 / 300.0;
        (FontStyleRegular.0, t * size * 0.024)
    } else {
        (FontStyleRegular.0, 0.0)
    }
}

unsafe fn build_icon_bitmap(size: i32, utf16_text: &[u16], p: &RenderParams<'_>) -> Option<HICON> {
    let mut bmp: *mut GpBitmap = ptr::null_mut();
    if GdipCreateBitmapFromScan0(size, size, 0, PIXEL_FORMAT_32BPP_ARGB, None, &mut bmp) != Status(0)
        || bmp.is_null()
    {
        return None;
    }

    let mut graphics: *mut GpGraphics = ptr::null_mut();
    if GdipGetImageGraphicsContext(bmp as *mut _, &mut graphics) != Status(0)
        || graphics.is_null()
    {
        GdipDisposeImage(bmp as *mut _);
        return None;
    }

    GdipSetSmoothingMode(graphics, SmoothingModeAntiAlias);
    GdipSetPixelOffsetMode(graphics, PixelOffsetModeHighQuality);
    GdipSetTextRenderingHint(graphics, TextRenderingHintAntiAlias);
    GdipGraphicsClear(graphics, 0x0000_0000);

    let s = size as f32;
    let has_bg = p.bg_shape != "none";
    if has_bg {
        let border_alpha = (p.border_color >> 24) & 0xFF;
        let show_border = p.border_enabled && border_alpha > 0;
        let border_w = if show_border { (s * 0.055).max(1.5) } else { 0.0 };
        let pad = (s * 0.02 + border_w / 2.0).max(0.5);
        let box_s = (s - pad * 2.0).max(4.0);
        draw_bg_shape(
            graphics,
            p.bg_shape,
            pad,
            pad,
            box_s,
            box_s,
            p.bg_radius_pct,
            p.bg_color,
            if show_border {
                Some((p.border_color, border_w))
            } else {
                None
            },
        );
    }

    let mut family: *mut GpFontFamily = ptr::null_mut();
    let requested_u16: Vec<u16> = p.font_name.encode_utf16().chain(std::iter::once(0)).collect();
    let candidates: [PCWSTR; 4] = [
        PCWSTR(requested_u16.as_ptr()),
        w!("Segoe UI"),
        w!("Tahoma"),
        w!("Arial"),
    ];
    for font_name in candidates {
        if GdipCreateFontFamilyFromName(font_name, ptr::null_mut(), &mut family) == Status(0)
            && !family.is_null()
        {
            break;
        }
    }

    if !family.is_null() {
        let mut path: *mut GpPath = ptr::null_mut();
        let mut fmt: *mut GpStringFormat = ptr::null_mut();
        let mut matrix: *mut Matrix = ptr::null_mut();
        let mut brush: *mut GpSolidFill = ptr::null_mut();
        let mut pen: *mut GpPen = ptr::null_mut();

        if GdipCreatePath(FillModeAlternate, &mut path) == Status(0)
            && GdipCreateStringFormat(StringFormatFlagsNoClip.0, 0, &mut fmt) == Status(0)
        {
            let layout = RectF {
                X: 0.0,
                Y: 0.0,
                Width: 0.0,
                Height: 0.0,
            };
            let (font_style, stroke_w) = font_style_and_stroke(p.font_weight, s);
            GdipAddPathString(
                path,
                PCWSTR(utf16_text.as_ptr()),
                -1,
                family,
                font_style,
                120.0,
                &layout,
                fmt,
            );

            let mut bounds = RectF::default();
            if GdipGetPathWorldBounds(path, &mut bounds, ptr::null_mut(), ptr::null_mut())
                == Status(0)
                && bounds.Width > 0.1
                && bounds.Height > 0.1
            {
                let base_w = if has_bg {
                    if p.bg_shape == "circle" { s * 0.78 } else { s * 0.90 }
                } else {
                    s * 0.96
                };
                let base_h = if has_bg {
                    if p.bg_shape == "circle" { s * 0.74 } else { s * 0.84 }
                } else {
                    s * 0.94
                };
                let max_w = base_w * p.text_scale;
                let max_h = base_h * p.text_scale;
                let scale = ((max_w - stroke_w).max(2.0) / bounds.Width)
                    .min((max_h - stroke_w).max(2.0) / bounds.Height);

                if GdipCreateMatrix(&mut matrix) == Status(0) && !matrix.is_null() {
                    GdipTranslateMatrix(
                        matrix,
                        -(bounds.X + bounds.Width / 2.0),
                        -(bounds.Y + bounds.Height / 2.0),
                        MatrixOrderAppend,
                    );
                    GdipScaleMatrix(matrix, scale, scale, MatrixOrderAppend);
                    GdipTranslateMatrix(matrix, s / 2.0, s / 2.0, MatrixOrderAppend);
                    GdipTransformPath(path, matrix);
                }

                let fg_alpha = (p.fg_color >> 24) & 0xFF;
                if fg_alpha > 0 {
                    if GdipCreateSolidFill(p.fg_color, &mut brush) == Status(0) && !brush.is_null()
                    {
                        GdipFillPath(graphics, brush as *mut _, path);
                    }
                    if stroke_w > 0.5
                        && GdipCreatePen1(p.fg_color, stroke_w, UnitPixel, &mut pen) == Status(0)
                        && !pen.is_null()
                    {
                        GdipSetPenLineJoin(pen, LineJoinRound);
                        GdipDrawPath(graphics, pen, path);
                    }
                }
            }
        }

        if !pen.is_null() { GdipDeletePen(pen); }
        if !brush.is_null() { GdipDeleteBrush(brush as *mut _); }
        if !matrix.is_null() { GdipDeleteMatrix(matrix); }
        if !fmt.is_null() { GdipDeleteStringFormat(fmt); }
        if !path.is_null() { GdipDeletePath(path); }
        GdipDeleteFontFamily(family);
    }

    GdipDeleteGraphics(graphics);

    let mut hicon = HICON::default();
    let res = GdipCreateHICONFromBitmap(bmp, &mut hicon);
    GdipDisposeImage(bmp as *mut _);

    if res == Status(0) && !hicon.is_invalid() {
        Some(hicon)
    } else {
        None
    }
}

#[allow(clippy::too_many_arguments)]
unsafe fn draw_bg_shape(
    graphics: *mut GpGraphics,
    shape: &str,
    x: f32,
    y: f32,
    w: f32,
    h: f32,
    radius_pct: f32,
    fill_color: u32,
    border: Option<(u32, f32)>,
) {
    let mut path: *mut GpPath = ptr::null_mut();
    if GdipCreatePath(FillModeAlternate, &mut path) != Status(0) || path.is_null() {
        return;
    }

    match shape {
        "circle" => {
            GdipAddPathEllipse(path, x, y, w, h);
        }
        _ => {
            // "square" with manual corner radius (0% = sharp, up to 50% = rounded/pill)
            let max_r = w.min(h) / 2.0;
            let r = (w.min(h) * radius_pct).clamp(0.0, max_r);
            if r < 0.5 {
                GdipAddPathRectangle(path, x, y, w, h);
            } else {
                let d = r * 2.0;
                GdipAddPathArc(path, x, y, d, d, 180.0, 90.0);
                GdipAddPathArc(path, x + w - d, y, d, d, 270.0, 90.0);
                GdipAddPathArc(path, x + w - d, y + h - d, d, d, 0.0, 90.0);
                GdipAddPathArc(path, x, y + h - d, d, d, 90.0, 90.0);
                GdipClosePathFigure(path);
            }
        }
    }

    let bg_alpha = (fill_color >> 24) & 0xFF;
    if bg_alpha > 0 {
        let mut brush: *mut GpSolidFill = ptr::null_mut();
        if GdipCreateSolidFill(fill_color, &mut brush) == Status(0) && !brush.is_null() {
            GdipFillPath(graphics, brush as *mut _, path);
            GdipDeleteBrush(brush as *mut _);
        }
    }

    if let Some((border_color, border_w)) = border {
        let mut pen: *mut GpPen = ptr::null_mut();
        if GdipCreatePen1(border_color, border_w, UnitPixel, &mut pen) == Status(0)
            && !pen.is_null()
        {
            GdipSetPenLineJoin(pen, LineJoinRound);
            GdipDrawPath(graphics, pen, path);
            GdipDeletePen(pen);
        }
    }

    GdipDeletePath(path);
}
