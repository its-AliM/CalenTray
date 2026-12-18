//! Typed JSON IPC payloads shared between Rust host and React WebView2 UI.

use std::collections::BTreeMap;

use serde::Serialize;

use crate::config::AppConfig;

#[derive(Debug, Clone, Serialize)]
pub struct CityPayload {
    pub index: usize,
    pub name: &'static str,
    pub lat: f64,
    pub lon: f64,
    pub tz: f64,
}

#[derive(Debug, Clone, Serialize)]
#[allow(non_snake_case)]
pub struct WindowsThemePayload {
    pub appsUseLightTheme: bool,
    pub systemUsesLightTheme: bool,
    pub transparencyEnabled: bool,
    pub accentColor: String,
    pub accentPalette: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[allow(non_snake_case)]
pub struct ShamsiDatePayload {
    pub year: i32,
    pub month: u32,
    pub day: u32,
    pub monthName: &'static str,
    pub weekdayName: &'static str,
}

#[derive(Debug, Clone, Serialize)]
#[allow(non_snake_case)]
pub struct HijriDatePayload {
    pub year: i32,
    pub month: u32,
    pub day: u32,
    pub monthName: &'static str,
}

#[derive(Debug, Clone, Serialize)]
#[allow(non_snake_case)]
pub struct GregorianDatePayload {
    pub year: i32,
    pub month: u32,
    pub day: u32,
    pub monthName: &'static str,
    pub weekdayName: &'static str,
}

#[derive(Debug, Clone, Serialize)]
#[allow(non_snake_case)]
pub struct CalendarPayload {
    pub gy: i32,
    pub gm: u32,
    pub gd: u32,
    pub wd: u32,
    pub isFriday: bool,
    pub shamsi: ShamsiDatePayload,
    pub hijri: HijriDatePayload,
    pub gregorian: GregorianDatePayload,
}

#[derive(Debug, Clone, Serialize)]
#[allow(non_snake_case)]
pub struct EventsMetaPayload {
    pub source: String,
    pub updatedAt: String,
    pub count: usize,
    pub lastError: String,
    pub updating: bool,
}

#[derive(Debug, Clone, Serialize)]
#[allow(non_snake_case)]
pub struct AppStatePayload {
    pub view: &'static str,
    pub initialTab: String,
    pub appVersion: &'static str,
    pub nowMinutes: u32,
    pub startupEnabled: bool,
    pub customEventsCount: usize,
    pub config: AppConfig,
    pub windowsTheme: WindowsThemePayload,
    pub calendar: CalendarPayload,
    pub customEvents: BTreeMap<String, Vec<String>>,
    pub remoteEvents: Option<serde_json::Value>,
    pub eventsMeta: EventsMetaPayload,
    pub cities: Vec<CityPayload>,
}
