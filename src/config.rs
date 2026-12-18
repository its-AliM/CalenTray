//! Application configuration, city catalog, theme metadata, and UTF-8 INI persistence.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

pub const APP_VERSION: &str = env!("CARGO_PKG_VERSION");

#[derive(Debug, Clone, Copy)]
pub struct CityDef {
    pub name: &'static str,
    pub lat: f64,
    pub lon: f64,
    pub tz: f64,
}

pub const CITIES: &[CityDef] = &[
    CityDef { name: "تهران", lat: 35.6892, lon: 51.3890, tz: 3.5 },
    CityDef { name: "مشهد", lat: 36.2972, lon: 59.6067, tz: 3.5 },
    CityDef { name: "اصفهان", lat: 32.6539, lon: 51.6660, tz: 3.5 },
    CityDef { name: "شیراز", lat: 29.5918, lon: 52.5837, tz: 3.5 },
    CityDef { name: "تبریز", lat: 38.0962, lon: 46.2738, tz: 3.5 },
    CityDef { name: "کرج", lat: 35.8400, lon: 50.9391, tz: 3.5 },
    CityDef { name: "قم", lat: 34.6416, lon: 50.8746, tz: 3.5 },
    CityDef { name: "اهواز", lat: 31.3183, lon: 48.6706, tz: 3.5 },
    CityDef { name: "رشت", lat: 37.2808, lon: 49.5832, tz: 3.5 },
    CityDef { name: "کرمان", lat: 30.2839, lon: 57.0834, tz: 3.5 },
    CityDef { name: "یزد", lat: 31.8974, lon: 54.3569, tz: 3.5 },
    CityDef { name: "کرمانشاه", lat: 34.3142, lon: 47.0650, tz: 3.5 },
    CityDef { name: "ارومیه", lat: 37.5527, lon: 45.0761, tz: 3.5 },
    CityDef { name: "بندرعباس", lat: 27.1832, lon: 56.2666, tz: 3.5 },
    CityDef { name: "ساری", lat: 36.5633, lon: 53.0601, tz: 3.5 },
    CityDef { name: "سنندج", lat: 35.3149, lon: 46.9988, tz: 3.5 },
];

pub struct ThemeColors {
    pub light: &'static str,
    pub dark: &'static str,
    pub bg_light: &'static str,
    pub bg_dark: &'static str,
}

pub fn theme_colors(name: &str) -> ThemeColors {
    match name {
        "teal" => ThemeColors { light: "#0F766E", dark: "#2DD4BF", bg_light: "#F4FBFA", bg_dark: "#0E1918" },
        "aurora" => ThemeColors { light: "#6D28D9", dark: "#A78BFA", bg_light: "#FBF8FF", bg_dark: "#131126" },
        "midnight" => ThemeColors { light: "#18181B", dark: "#E4E4E7", bg_light: "#FFFFFF", bg_dark: "#0C0C0E" },
        "sunset" => ThemeColors { light: "#B45309", dark: "#F59E0B", bg_light: "#FFFBF3", bg_dark: "#19140E" },
        "ocean" => ThemeColors { light: "#1D4ED8", dark: "#60A5FA", bg_light: "#F4F8FF", bg_dark: "#0C1424" },
        "rose" => ThemeColors { light: "#BE123C", dark: "#FB7185", bg_light: "#FFF6F8", bg_dark: "#1A1016" },
        _ => ThemeColors { light: "#0067C0", dark: "#60CDFF", bg_light: "#F8F9FC", bg_dark: "#1C1E24" },
    }
}

pub fn is_valid_theme(name: &str) -> bool {
    matches!(name, "fluent" | "teal" | "aurora" | "midnight" | "sunset" | "ocean" | "rose")
}

pub fn is_valid_icon_style(s: &str) -> bool {
    matches!(s, "badge" | "auto" | "white" | "black")
}

pub fn is_valid_prayer_method(m: &str) -> bool {
    matches!(
        m,
        "MWL" | "ISNA" | "Egypt" | "Makkah" | "Karachi" | "Tehran" | "Jafari" | "France" | "Russia" | "Singapore"
    )
}

pub fn is_valid_high_lats(h: &str) -> bool {
    matches!(h, "None" | "NightMiddle" | "OneSeventh" | "AngleBased")
}

pub fn is_valid_rounding(r: &str) -> bool {
    matches!(r, "nearest" | "up" | "down")
}

pub fn is_valid_hex_color(s: &str) -> bool {
    s.len() == 7 && s.starts_with('#') && s[1..].bytes().all(|b| b.is_ascii_hexdigit())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[allow(non_snake_case)]
pub struct AppConfig {
    pub ShowEvents: i32,
    pub ShowPrayer: i32,
    pub ShowHijri: i32,
    pub ShowGregorian: i32,
    pub ShowIranEvents: i32,
    pub ShowAncientEvents: i32,
    pub ShowInternationalEvents: i32,
    pub ShowAfghanistanEvents: i32,
    pub HoverDelayMs: i32,
    pub CityIndex: i32,
    pub PrayerMethod: String,
    pub PrayerAsr: String,
    pub PrayerMidnight: String,
    pub PrayerHighLats: String,
    pub PrayerFormat: String,
    pub PrayerRounding: String,
    pub HijriOffset: i32,
    pub IconStyle: String,
    pub PopupTheme: String,
    pub SyncWinScheme: i32,
    pub SyncWinAccent: i32,
    pub ColorScheme: String,
    pub CustomAccent: String,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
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
            PrayerMethod: "Tehran".to_string(),
            PrayerAsr: "Standard".to_string(),
            PrayerMidnight: "Jafari".to_string(),
            PrayerHighLats: "NightMiddle".to_string(),
            PrayerFormat: "24h".to_string(),
            PrayerRounding: "down".to_string(),
            HijriOffset: 0,
            IconStyle: "auto".to_string(),
            PopupTheme: "fluent".to_string(),
            SyncWinScheme: 1,
            SyncWinAccent: 1,
            ColorScheme: "dark".to_string(),
            CustomAccent: "#0F766E".to_string(),
        }
    }
}

impl AppConfig {
    pub fn load(ini_path: &Path) -> Self {
        let mut cfg = Self::default();
        let ini = read_ini(ini_path);
        let get = |sec: &str, key: &str| ini.get(sec).and_then(|m| m.get(key)).map(|s| s.trim());

        if let Some(v) = get("Display", "ShowEvents") { cfg.ShowEvents = clamp_int(v, 0, 1, 1); }
        if let Some(v) = get("Display", "ShowPrayer") { cfg.ShowPrayer = clamp_int(v, 0, 1, 1); }
        if let Some(v) = get("Display", "ShowHijri") { cfg.ShowHijri = clamp_int(v, 0, 1, 1); }
        if let Some(v) = get("Display", "ShowGregorian") { cfg.ShowGregorian = clamp_int(v, 0, 1, 1); }

        if let Some(v) = get("Events", "ShowIran") { cfg.ShowIranEvents = clamp_int(v, 0, 1, 1); }
        if let Some(v) = get("Events", "ShowAncient") { cfg.ShowAncientEvents = clamp_int(v, 0, 1, 1); }
        if let Some(v) = get("Events", "ShowInternational") { cfg.ShowInternationalEvents = clamp_int(v, 0, 1, 1); }
        if let Some(v) = get("Events", "ShowAfghanistan") { cfg.ShowAfghanistanEvents = clamp_int(v, 0, 1, 0); }

        if let Some(v) = get("Behavior", "HoverDelayMs") { cfg.HoverDelayMs = clamp_int(v, 150, 2000, 500); }

        if let Some(v) = get("Prayer", "CityIndex") {
            cfg.CityIndex = clamp_int(v, 1, CITIES.len() as i32, 1);
        }
        if let Some(v) = get("Prayer", "Method") {
            if is_valid_prayer_method(v) { cfg.PrayerMethod = v.to_string(); }
        }
        if let Some(v) = get("Prayer", "Asr") {
            cfg.PrayerAsr = if v == "Hanafi" { "Hanafi".into() } else { "Standard".into() };
        }
        if let Some(v) = get("Prayer", "Midnight") {
            cfg.PrayerMidnight = if v == "Standard" { "Standard".into() } else { "Jafari".into() };
        }
        if let Some(v) = get("Prayer", "HighLats") {
            if is_valid_high_lats(v) { cfg.PrayerHighLats = v.to_string(); }
        }
        if let Some(v) = get("Prayer", "Format") {
            cfg.PrayerFormat = if v == "12h" { "12h".into() } else { "24h".into() };
        }
        if let Some(v) = get("Prayer", "Rounding") {
            if is_valid_rounding(v) { cfg.PrayerRounding = v.to_string(); }
        }

        if let Some(v) = get("Hijri", "Offset") { cfg.HijriOffset = clamp_int(v, -2, 2, 0); }
        if let Some(v) = get("Icon", "Style") {
            if is_valid_icon_style(v) { cfg.IconStyle = v.to_string(); }
        }
        if let Some(v) = get("Theme", "PopupTheme") {
            if is_valid_theme(v) { cfg.PopupTheme = v.to_string(); }
        }
        if let Some(v) = get("Theme", "SyncWinScheme") { cfg.SyncWinScheme = clamp_int(v, 0, 1, 1); }
        if let Some(v) = get("Theme", "SyncWinAccent") { cfg.SyncWinAccent = clamp_int(v, 0, 1, 1); }
        if let Some(v) = get("Theme", "ColorScheme") {
            cfg.ColorScheme = if v == "light" { "light".into() } else { "dark".into() };
        }
        if let Some(v) = get("Theme", "CustomAccent") {
            if is_valid_hex_color(v) { cfg.CustomAccent = v.to_string(); }
        }

        cfg
    }

    pub fn save(&self, ini_path: &Path) -> std::io::Result<()> {
        let content = format!(
            "[Display]\r\n\
ShowEvents={}\r\n\
ShowPrayer={}\r\n\
ShowHijri={}\r\n\
ShowGregorian={}\r\n\
[Events]\r\n\
ShowIran={}\r\n\
ShowAncient={}\r\n\
ShowInternational={}\r\n\
ShowAfghanistan={}\r\n\
[Behavior]\r\n\
HoverDelayMs={}\r\n\
[Prayer]\r\n\
CityIndex={}\r\n\
Method={}\r\n\
Asr={}\r\n\
Midnight={}\r\n\
HighLats={}\r\n\
Format={}\r\n\
Rounding={}\r\n\
[Hijri]\r\n\
Offset={}\r\n\
[Icon]\r\n\
Style={}\r\n\
[Theme]\r\n\
PopupTheme={}\r\n\
SyncWinScheme={}\r\n\
SyncWinAccent={}\r\n\
ColorScheme={}\r\n\
CustomAccent={}\r\n",
            self.ShowEvents,
            self.ShowPrayer,
            self.ShowHijri,
            self.ShowGregorian,
            self.ShowIranEvents,
            self.ShowAncientEvents,
            self.ShowInternationalEvents,
            self.ShowAfghanistanEvents,
            self.HoverDelayMs,
            self.CityIndex,
            self.PrayerMethod,
            self.PrayerAsr,
            self.PrayerMidnight,
            self.PrayerHighLats,
            self.PrayerFormat,
            self.PrayerRounding,
            self.HijriOffset,
            self.IconStyle,
            self.PopupTheme,
            self.SyncWinScheme,
            self.SyncWinAccent,
            self.ColorScheme,
            self.CustomAccent,
        );
        fs::write(ini_path, content)
    }

    pub fn apply_patch(&mut self, patch: &serde_json::Map<String, serde_json::Value>) {
        let get_int = |k: &str| -> Option<i32> {
            patch.get(k).and_then(|v| v.as_i64().map(|n| n as i32).or_else(|| v.as_str()?.trim().parse().ok()))
        };
        let get_str = |k: &str| -> Option<&str> {
            patch.get(k).and_then(|v| v.as_str()).map(|s| s.trim())
        };

        if let Some(v) = get_int("ShowEvents") { self.ShowEvents = v.clamp(0, 1); }
        if let Some(v) = get_int("ShowPrayer") { self.ShowPrayer = v.clamp(0, 1); }
        if let Some(v) = get_int("ShowHijri") { self.ShowHijri = v.clamp(0, 1); }
        if let Some(v) = get_int("ShowGregorian") { self.ShowGregorian = v.clamp(0, 1); }
        if let Some(v) = get_int("ShowIranEvents") { self.ShowIranEvents = v.clamp(0, 1); }
        if let Some(v) = get_int("ShowAncientEvents") { self.ShowAncientEvents = v.clamp(0, 1); }
        if let Some(v) = get_int("ShowInternationalEvents") { self.ShowInternationalEvents = v.clamp(0, 1); }
        if let Some(v) = get_int("ShowAfghanistanEvents") { self.ShowAfghanistanEvents = v.clamp(0, 1); }
        if let Some(v) = get_int("HoverDelayMs") { self.HoverDelayMs = v.clamp(150, 2000); }
        if let Some(v) = get_int("CityIndex") { self.CityIndex = v.clamp(1, CITIES.len() as i32); }
        if let Some(v) = get_int("HijriOffset") { self.HijriOffset = v.clamp(-2, 2); }
        if let Some(v) = get_int("SyncWinScheme") { self.SyncWinScheme = v.clamp(0, 1); }
        if let Some(v) = get_int("SyncWinAccent") { self.SyncWinAccent = v.clamp(0, 1); }

        if let Some(s) = get_str("PrayerMethod") {
            if is_valid_prayer_method(s) { self.PrayerMethod = s.to_string(); }
        }
        if let Some(s) = get_str("PrayerAsr") {
            self.PrayerAsr = if s == "Hanafi" { "Hanafi".into() } else { "Standard".into() };
        }
        if let Some(s) = get_str("PrayerMidnight") {
            self.PrayerMidnight = if s == "Standard" { "Standard".into() } else { "Jafari".into() };
        }
        if let Some(s) = get_str("PrayerHighLats") {
            if is_valid_high_lats(s) { self.PrayerHighLats = s.to_string(); }
        }
        if let Some(s) = get_str("PrayerFormat") {
            self.PrayerFormat = if s == "12h" { "12h".into() } else { "24h".into() };
        }
        if let Some(s) = get_str("PrayerRounding") {
            if is_valid_rounding(s) { self.PrayerRounding = s.to_string(); }
        }
        if let Some(s) = get_str("IconStyle") {
            if is_valid_icon_style(s) { self.IconStyle = s.to_string(); }
        }
        if let Some(s) = get_str("PopupTheme") {
            if is_valid_theme(s) { self.PopupTheme = s.to_string(); }
        }
        if let Some(s) = get_str("ColorScheme") {
            self.ColorScheme = if s == "light" { "light".into() } else { "dark".into() };
        }
        if let Some(s) = get_str("CustomAccent") {
            if is_valid_hex_color(s) { self.CustomAccent = s.to_string(); }
        }
    }

    pub fn active_scheme(&self, apps_use_light_theme: bool) -> &'static str {
        if self.SyncWinScheme == 1 {
            if apps_use_light_theme { "light" } else { "dark" }
        } else if self.ColorScheme == "light" {
            "light"
        } else {
            "dark"
        }
    }

    pub fn active_accent_hex<'a>(&'a self, apps_use_light_theme: bool, win_accent: &'a str) -> &'a str {
        if self.SyncWinAccent == 1 {
            return win_accent;
        }
        let tc = theme_colors(&self.PopupTheme);
        if self.active_scheme(apps_use_light_theme) == "dark" { tc.dark } else { tc.light }
    }

    pub fn active_base_bg_hex(&self, apps_use_light_theme: bool) -> &'static str {
        let tc = theme_colors(&self.PopupTheme);
        if self.active_scheme(apps_use_light_theme) == "dark" { tc.bg_dark } else { tc.bg_light }
    }
}

pub fn app_dir() -> PathBuf {
    std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.to_path_buf()))
        .unwrap_or_else(|| PathBuf::from("."))
}

pub fn local_data_dir() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(app_dir);
    base.join("ShamsiTray")
}

fn clamp_int(val: &str, min_v: i32, max_v: i32, fallback: i32) -> i32 {
    val.trim().parse::<i32>().map(|n| n.clamp(min_v, max_v)).unwrap_or(fallback)
}

fn read_ini(path: &Path) -> BTreeMap<String, BTreeMap<String, String>> {
    let mut map: BTreeMap<String, BTreeMap<String, String>> = BTreeMap::new();
    let bytes = match fs::read(path) {
        Ok(b) => b,
        Err(_) => return map,
    };

    // Handle UTF-8 (with optional BOM) or UTF-16 LE INI files created by AHK/Windows.
    let text = if bytes.starts_with(&[0xFF, 0xFE]) {
        let u16s: Vec<u16> = bytes[2..]
            .as_chunks::<2>()
            .0
            .iter()
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        String::from_utf16_lossy(&u16s)
    } else {
        let slice = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(&bytes);
        String::from_utf8_lossy(slice).into_owned()
    };

    let mut current_section = String::new();
    for raw_line in text.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with(';') || line.starts_with('#') {
            continue;
        }
        if line.starts_with('[') && line.ends_with(']') && line.len() >= 2 {
            current_section = line[1..line.len() - 1].trim().to_string();
            continue;
        }
        if let Some((k, v)) = line.split_once('=') {
            map.entry(current_section.clone())
                .or_default()
                .insert(k.trim().to_string(), v.trim().to_string());
        }
    }
    map
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_match_spec() {
        let cfg = AppConfig::default();
        assert_eq!(cfg.PrayerRounding, "down");
        assert_eq!(cfg.IconStyle, "auto");
        assert_eq!(cfg.PrayerMethod, "Tehran");
        assert_eq!(cfg.PrayerMidnight, "Jafari");
        assert_eq!(cfg.ShowIranEvents, 1);
        assert_eq!(cfg.ShowAfghanistanEvents, 0);
    }
}
