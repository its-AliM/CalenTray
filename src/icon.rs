//! In-memory GDI+ auto-fit vector tray icon renderer (zero temp files on disk).

use std::ptr;

use windows::core::w;
use windows::Win32::Graphics::GdiPlus::{
    FillModeAlternate, FontStyleBold, GdipAddPathArc, GdipAddPathString, GdipClosePathFigure,
    GdipCreateBitmapFromScan0, GdipCreateFontFamilyFromName, GdipCreateHICONFromBitmap,
    GdipCreateMatrix, GdipCreatePath, GdipCreatePen1, GdipCreateSolidFill,
    GdipCreateStringFormat, GdipDeleteBrush, GdipDeleteFontFamily, GdipDeleteGraphics,
    GdipDeleteMatrix, GdipDeletePath, GdipDeletePen, GdipDeleteStringFormat, GdipDisposeImage,
    GdipDrawPath, GdipFillPath, GdipGetImageGraphicsContext, GdipGetPathWorldBounds,
    GdipGraphicsClear, GdipScaleMatrix, GdipSetPenLineJoin, GdipSetPixelOffsetMode,
    GdipSetSmoothingMode, GdipSetTextRenderingHint, GdipTransformPath, GdipTranslateMatrix,
    GdiplusShutdown, GdiplusStartup, GdiplusStartupInput, GpBitmap, GpFontFamily, GpGraphics,
    GpPath, GpPen, GpSolidFill, GpStringFormat, LineJoinRound, Matrix, MatrixOrderAppend,
    PixelOffsetModeHighQuality, RectF, SmoothingModeAntiAlias, Status,
    StringFormatFlagsNoClip, TextRenderingHintAntiAlias, UnitPixel,
};

const PIXEL_FORMAT_32BPP_ARGB: i32 = 0x0026_200A;
use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, HICON, SM_CXSMICON};

use crate::calendar::to_persian_digits;
use crate::theme::parse_hex_rgb;

fn argb(a: u8, r: u8, g: u8, b: u8) -> u32 {
    ((a as u32) << 24) | ((r as u32) << 16) | ((g as u32) << 8) | (b as u32)
}

pub fn render_day_hicon(
    day: u32,
    icon_style: &str,
    accent_hex: &str,
    system_use_light_theme: bool,
) -> Option<HICON> {
    let day_str = to_persian_digits(&day.to_string());
    let utf16_day: Vec<u16> = day_str.encode_utf16().chain(std::iter::once(0)).collect();

    let is_badge = icon_style == "badge";
    let (bg_color, fg_color) = if is_badge {
        let (ar, ag, ab) = parse_hex_rgb(accent_hex);
        let lum = (0.299 * ar as f64 + 0.587 * ag as f64 + 0.114 * ab as f64) / 255.0;
        let fg = if lum > 0.62 {
            argb(0xFF, 0x0F, 0x17, 0x2A)
        } else {
            argb(0xFF, 0xFF, 0xFF, 0xFF)
        };
        (argb(0xFF, ar, ag, ab), fg)
    } else if icon_style == "white" {
        (0, argb(0xFF, 0xFF, 0xFF, 0xFF))
    } else if icon_style == "black" {
        (0, argb(0xFF, 0x11, 0x18, 0x27))
    } else {
        // auto
        let fg = if system_use_light_theme {
            argb(0xFF, 0x11, 0x18, 0x27)
        } else {
            argb(0xFF, 0xFF, 0xFF, 0xFF)
        };
        (0, fg)
    };

    // Render at double native taskbar icon size (minimum 48) for super sharp anti-aliasing.
    let sm = unsafe { GetSystemMetrics(SM_CXSMICON) }.max(16);
    let size = (sm * 2).clamp(48, 96);

    unsafe {
        let input = GdiplusStartupInput {
            GdiplusVersion: 1,
            DebugEventCallback: 0,
            SuppressBackgroundThread: false.into(),
            SuppressExternalCodecs: false.into(),
        };
        let mut token: usize = 0;
        if GdiplusStartup(&mut token, &input, ptr::null_mut()) != Status(0) {
            return None;
        }

        let hicon = build_icon_bitmap(size, &utf16_day, is_badge, bg_color, fg_color);
        GdiplusShutdown(token);
        hicon
    }
}

unsafe fn build_icon_bitmap(
    size: i32,
    utf16_day: &[u16],
    is_badge: bool,
    bg_color: u32,
    fg_color: u32,
) -> Option<HICON> {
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
    if is_badge {
        let pad = (s * 0.015).max(0.25);
        let rad = (s * 0.21).max(3.0);
        draw_rounded_rect(graphics, pad, pad, s - pad * 2.0, s - pad * 2.0, rad, bg_color);
    }

    let mut family: *mut GpFontFamily = ptr::null_mut();
    for font_name in [w!("Segoe UI"), w!("Tahoma"), w!("Arial")] {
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
            GdipAddPathString(
                path,
                windows::core::PCWSTR(utf16_day.as_ptr()),
                -1,
                family,
                FontStyleBold.0,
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
                let max_w = if is_badge { s * 0.84 } else { s * 0.94 };
                let max_h = if is_badge { s * 0.76 } else { s * 0.92 };
                let stroke_w = if is_badge { s * 0.022 } else { s * 0.032 };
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

                if GdipCreateSolidFill(fg_color, &mut brush) == Status(0) && !brush.is_null() {
                    GdipFillPath(graphics, brush as *mut _, path);
                }
                if GdipCreatePen1(fg_color, stroke_w, UnitPixel, &mut pen) == Status(0)
                    && !pen.is_null()
                {
                    GdipSetPenLineJoin(pen, LineJoinRound);
                    GdipDrawPath(graphics, pen, path);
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

unsafe fn draw_rounded_rect(
    graphics: *mut GpGraphics,
    x: f32,
    y: f32,
    w: f32,
    h: f32,
    r: f32,
    color: u32,
) {
    let d = r * 2.0;
    let mut path: *mut GpPath = ptr::null_mut();
    let mut brush: *mut GpSolidFill = ptr::null_mut();
    if GdipCreatePath(FillModeAlternate, &mut path) != Status(0) || path.is_null() {
        return;
    }
    GdipAddPathArc(path, x, y, d, d, 180.0, 90.0);
    GdipAddPathArc(path, x + w - d, y, d, d, 270.0, 90.0);
    GdipAddPathArc(path, x + w - d, y + h - d, d, d, 0.0, 90.0);
    GdipAddPathArc(path, x, y + h - d, d, d, 90.0, 90.0);
    GdipClosePathFigure(path);
    if GdipCreateSolidFill(color, &mut brush) == Status(0) && !brush.is_null() {
        GdipFillPath(graphics, brush as *mut _, path);
        GdipDeleteBrush(brush as *mut _);
    }
    GdipDeletePath(path);
}
