//! Live Windows theme and accent color reader + DWM window chrome helpers.

use windows::core::w;
use windows::Win32::Foundation::{COLORREF, HWND};
use windows::Win32::Graphics::Dwm::{
    DwmSetWindowAttribute, DWMWCP_DONOTROUND, DWMWCP_ROUND, DWMWA_BORDER_COLOR,
    DWMWA_USE_IMMERSIVE_DARK_MODE, DWMWA_WINDOW_CORNER_PREFERENCE,
};
use windows::Win32::Graphics::Gdi::{CreateRoundRectRgn, SetWindowRgn};
use windows::Win32::System::Registry::{
    RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_BINARY, RRF_RT_REG_DWORD,
};

use crate::ipc::WindowsThemePayload;

const DWMWA_COLOR_NONE: u32 = 0xFFFF_FFFE;

#[derive(Debug, Clone)]
pub struct WindowsTheme {
    pub apps_use_light_theme: bool,
    pub system_uses_light_theme: bool,
    pub transparency_enabled: bool,
    pub accent_color: String,
    pub accent_palette: Vec<String>,
}

impl WindowsTheme {
    pub fn read() -> Self {
        let apps_use_light_theme = read_reg_dword(
            w!(r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"),
            w!("AppsUseLightTheme"),
        )
        .map(|v| v == 1)
        .unwrap_or(true);

        let system_uses_light_theme = read_reg_dword(
            w!(r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"),
            w!("SystemUsesLightTheme"),
        )
        .map(|v| v == 1)
        .unwrap_or(true);

        let transparency_enabled = read_reg_dword(
            w!(r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"),
            w!("EnableTransparency"),
        )
        .map(|v| v == 1)
        .unwrap_or(true);

        let accent_color = read_dwm_accent_hex().unwrap_or_else(|| "#0F766E".to_string());
        let accent_palette = read_accent_palette();

        Self {
            apps_use_light_theme,
            system_uses_light_theme,
            transparency_enabled,
            accent_color,
            accent_palette,
        }
    }

    pub fn signature(&self) -> String {
        format!(
            "{}|{}|{}|{}",
            self.apps_use_light_theme as u8,
            self.system_uses_light_theme as u8,
            self.transparency_enabled as u8,
            self.accent_color
        )
    }

    pub fn to_payload(&self) -> WindowsThemePayload {
        WindowsThemePayload {
            appsUseLightTheme: self.apps_use_light_theme,
            systemUsesLightTheme: self.system_uses_light_theme,
            transparencyEnabled: self.transparency_enabled,
            accentColor: self.accent_color.clone(),
            accentPalette: self.accent_palette.clone(),
        }
    }
}

fn read_reg_dword(subkey: windows::core::PCWSTR, value_name: windows::core::PCWSTR) -> Option<u32> {
    let mut data: u32 = 0;
    let mut size: u32 = std::mem::size_of::<u32>() as u32;
    let status = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            subkey,
            value_name,
            RRF_RT_REG_DWORD,
            None,
            Some(&mut data as *mut u32 as *mut _),
            Some(&mut size),
        )
    };
    if status.is_ok() { Some(data) } else { None }
}

fn read_dwm_accent_hex() -> Option<String> {
    if let Some(abgr) = read_reg_dword(w!(r"Software\Microsoft\Windows\DWM"), w!("AccentColor")) {
        let r = (abgr & 0xFF) as u8;
        let g = ((abgr >> 8) & 0xFF) as u8;
        let b = ((abgr >> 16) & 0xFF) as u8;
        return Some(format!("#{r:02X}{g:02X}{b:02X}"));
    }
    if let Some(argb) =
        read_reg_dword(w!(r"Software\Microsoft\Windows\DWM"), w!("ColorizationColor"))
    {
        let r = ((argb >> 16) & 0xFF) as u8;
        let g = ((argb >> 8) & 0xFF) as u8;
        let b = (argb & 0xFF) as u8;
        return Some(format!("#{r:02X}{g:02X}{b:02X}"));
    }
    None
}

fn read_accent_palette() -> Vec<String> {
    let mut buf = [0u8; 32];
    let mut size: u32 = 32;
    let status = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            w!(r"Software\Microsoft\Windows\CurrentVersion\Explorer\Accent"),
            w!("AccentPalette"),
            RRF_RT_REG_BINARY,
            None,
            Some(buf.as_mut_ptr() as *mut _),
            Some(&mut size),
        )
    };
    if status.is_err() || size < 32 {
        return Vec::new();
    }
    (0..8)
        .map(|i| {
            let off = i * 4;
            format!("#{:02X}{:02X}{:02X}", buf[off], buf[off + 1], buf[off + 2])
        })
        .collect()
}

pub fn parse_hex_rgb(hex: &str) -> (u8, u8, u8) {
    let (r, g, b, _) = parse_hex_rgba(hex);
    (r, g, b)
}

pub fn parse_hex_rgba(hex: &str) -> (u8, u8, u8, u8) {
    let h = hex.trim_start_matches('#');
    if h.len() < 6 {
        return (15, 118, 110, 255);
    }
    let r = u8::from_str_radix(&h[0..2], 16).unwrap_or(15);
    let g = u8::from_str_radix(&h[2..4], 16).unwrap_or(118);
    let b = u8::from_str_radix(&h[4..6], 16).unwrap_or(110);
    let a = if h.len() >= 8 {
        u8::from_str_radix(&h[6..8], 16).unwrap_or(255)
    } else {
        255
    };
    (r, g, b, a)
}

pub fn hex_to_colorref(hex: &str) -> COLORREF {
    let (r, g, b) = parse_hex_rgb(hex);
    COLORREF(((b as u32) << 16) | ((g as u32) << 8) | (r as u32))
}

pub fn apply_modern_frame(hwnd: HWND, is_dark: bool, is_popup: bool) {
    unsafe {
        let dark_val: i32 = if is_dark { 1 } else { 0 };
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_USE_IMMERSIVE_DARK_MODE,
            &dark_val as *const i32 as *const _,
            std::mem::size_of::<i32>() as u32,
        );

        if is_popup {
            // Suppress Windows 11's 8px rounded DWM frame so our 16px rounded region stays crisp.
            let pref = DWMWCP_DONOTROUND.0;
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                &pref as *const i32 as *const _,
                std::mem::size_of::<i32>() as u32,
            );
            let none = DWMWA_COLOR_NONE;
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_BORDER_COLOR,
                &none as *const u32 as *const _,
                std::mem::size_of::<u32>() as u32,
            );
        } else {
            let pref = DWMWCP_ROUND.0;
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                &pref as *const i32 as *const _,
                std::mem::size_of::<i32>() as u32,
            );
            let border = if is_dark {
                hex_to_colorref("#3A3F4B")
            } else {
                hex_to_colorref("#D5DBE5")
            };
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_BORDER_COLOR,
                &border.0 as *const u32 as *const _,
                std::mem::size_of::<u32>() as u32,
            );
        }
    }
}

pub fn apply_rounded_region(hwnd: HWND, width: i32, height: i32, radius: i32) {
    let d = radius * 2;
    unsafe {
        let rgn = CreateRoundRectRgn(0, 0, width + 1, height + 1, d, d);
        if !rgn.is_invalid() {
            // System owns rgn after SetWindowRgn succeeds.
            let _ = SetWindowRgn(hwnd, Some(rgn), true);
        }
    }
}
