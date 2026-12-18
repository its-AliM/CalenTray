//! Custom events.txt loader and persian-calendar/events GitHub updater.

use std::collections::BTreeMap;
use std::fs;
use std::path::Path;
use std::process::Command;
use std::time::Duration;

use chrono::Utc;
use serde_json::{json, Value};

use crate::ipc::EventsMetaPayload;

pub const EVENTS_SOURCE_URL: &str =
    "https://raw.githubusercontent.com/persian-calendar/events/main/events.json";

#[derive(Debug, Clone)]
pub struct EventsState {
    pub custom_map: BTreeMap<String, Vec<String>>,
    pub custom_count: usize,
    pub remote_events: Option<Value>,
    pub source: String,
    pub updated_at: String,
    pub count: usize,
    pub last_error: String,
    pub updating: bool,
}

impl EventsState {
    pub fn load(events_txt: &Path, remote_json: &Path) -> Self {
        let (custom_map, custom_count) = load_custom_events(events_txt);
        let (remote_events, source, updated_at, count) = load_remote_events(remote_json);
        Self {
            custom_map,
            custom_count,
            remote_events,
            source,
            updated_at,
            count,
            last_error: String::new(),
            updating: false,
        }
    }

    pub fn reload_custom(&mut self, events_txt: &Path) {
        let (custom_map, custom_count) = load_custom_events(events_txt);
        self.custom_map = custom_map;
        self.custom_count = custom_count;
    }

    pub fn reload_remote(&mut self, remote_json: &Path) {
        let (remote_events, source, updated_at, count) = load_remote_events(remote_json);
        self.remote_events = remote_events;
        self.source = source;
        self.updated_at = updated_at;
        self.count = count;
    }

    pub fn meta_payload(&self) -> EventsMetaPayload {
        EventsMetaPayload {
            source: self.source.clone(),
            updatedAt: self.updated_at.clone(),
            count: self.count,
            lastError: self.last_error.clone(),
            updating: self.updating,
        }
    }
}

pub fn load_custom_events(path: &Path) -> (BTreeMap<String, Vec<String>>, usize) {
    let mut map: BTreeMap<String, Vec<String>> = BTreeMap::new();
    let mut count = 0usize;

    let content = match fs::read_to_string(path) {
        Ok(c) => c,
        Err(_) => return (map, 0),
    };

    for raw_line in content.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with(';') {
            continue;
        }
        let Some((raw_key, raw_desc)) = line.split_once('=') else {
            continue;
        };
        let key = raw_key.trim();
        let desc = raw_desc.trim();
        if desc.is_empty() {
            continue;
        }
        if let Some(norm_key) = parse_custom_key(key) {
            let entry = map.entry(norm_key).or_default();
            if !entry.iter().any(|existing| existing == desc) {
                entry.push(desc.to_string());
            }
            count += 1;
        }
    }

    (map, count)
}

fn parse_custom_key(key: &str) -> Option<String> {
    let (prefix, rest) = key.split_once(':')?;
    if !matches!(prefix, "S" | "Q" | "G") {
        return None;
    }
    let (m_str, d_str) = rest.split_once('/')?;
    let m: u32 = m_str.parse().ok()?;
    let d: u32 = d_str.parse().ok()?;
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    Some(format!("{prefix}:{m:02}/{d:02}"))
}

pub fn open_events_file(path: &Path) {
    if !path.exists() {
        let sample = "\
; هر خط یک رویداد سفارشی با فرمت زیر:\n\
; S:ماه/روز=توضیح   (شمسی، مثال: S:09/27=سالگرد شخصی)\n\
; Q:ماه/روز=توضیح   (قمری، مثال: Q:01/10=عاشورای حسینی)\n\
; G:ماه/روز=توضیح   (میلادی، مثال: G:01/01=آغاز سال نو میلادی)\n\n";
        let _ = fs::write(path, sample);
    }
    let _ = Command::new("notepad.exe").arg(path).spawn();
}

pub fn load_remote_events(path: &Path) -> (Option<Value>, String, String, usize) {
    let text = match fs::read_to_string(path) {
        Ok(t) => t,
        Err(_) => return (None, "bundled".to_string(), String::new(), 0),
    };
    let parsed: Value = match serde_json::from_str(&text) {
        Ok(v) => v,
        Err(_) => return (None, "bundled".to_string(), String::new(), 0),
    };
    let count = parsed
        .get("data")
        .and_then(Value::as_array)
        .map(Vec::len)
        .unwrap_or(0);
    if count == 0 {
        return (None, "bundled".to_string(), String::new(), 0);
    }
    let updated_at = parsed
        .get("updatedAt")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    (Some(parsed), "updated".to_string(), updated_at, count)
}

pub fn fetch_and_save_events(dest_path: &Path) -> Result<(Value, String, usize), String> {
    let agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(15)))
        .user_agent(concat!("ShamsiTray/", env!("CARGO_PKG_VERSION")))
        .build()
        .new_agent();

    let mut resp = agent
        .get(EVENTS_SOURCE_URL)
        .call()
        .map_err(|e| format!("خطا در اتصال: {e}"))?;

    let body = resp
        .body_mut()
        .read_to_string()
        .map_err(|e| format!("خطا در خواندن پاسخ: {e}"))?;

    let raw: Value =
        serde_json::from_str(&body).map_err(|e| format!("خطا در پردازش JSON: {e}"))?;

    let items = raw
        .get("data")
        .and_then(Value::as_array)
        .ok_or_else(|| "فرمت فایل events.json نامعتبر است.".to_string())?;

    let mut compact_arr: Vec<Value> = Vec::with_capacity(items.len());
    for e in items {
        let Some(title) = e.get("title").and_then(Value::as_str).map(str::trim) else {
            continue;
        };
        let Some(calendar) = e.get("calendar").and_then(Value::as_str) else {
            continue;
        };
        let Some(rule) = e.get("rule").and_then(Value::as_str) else {
            continue;
        };
        if title.is_empty() {
            continue;
        }
        let mut obj = serde_json::Map::new();
        obj.insert("c".into(), json!(calendar));
        obj.insert("t".into(), json!(e.get("type").and_then(Value::as_str).unwrap_or("Iran")));
        obj.insert("r".into(), json!(rule));
        obj.insert("m".into(), json!(e.get("month").and_then(Value::as_i64).unwrap_or(1)));
        obj.insert("title".into(), json!(title));
        obj.insert("h".into(), json!(e.get("holiday").and_then(Value::as_bool).unwrap_or(false)));
        if let Some(d) = e.get("day").and_then(Value::as_i64) { obj.insert("d".into(), json!(d)); }
        if let Some(y) = e.get("year").and_then(Value::as_i64) { obj.insert("y".into(), json!(y)); }
        if let Some(n) = e.get("nth").and_then(Value::as_i64) { obj.insert("n".into(), json!(n)); }
        if let Some(w) = e.get("weekday").and_then(Value::as_i64) { obj.insert("w".into(), json!(w)); }
        if let Some(o) = e.get("offset").and_then(Value::as_i64) { obj.insert("o".into(), json!(o)); }
        compact_arr.push(Value::Object(obj));
    }

    if compact_arr.is_empty() {
        return Err("هیچ رویداد معتبری در فایل یافت نشد.".to_string());
    }

    let count = compact_arr.len();
    let updated_at = Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string();
    let dataset = json!({
        "source": EVENTS_SOURCE_URL,
        "updatedAt": updated_at,
        "count": count,
        "data": compact_arr,
    });

    if let Some(parent) = dest_path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("خطا در ساخت پوشه: {e}"))?;
    }
    let serialized =
        serde_json::to_string(&dataset).map_err(|e| format!("خطا در ذخیره‌سازی JSON: {e}"))?;
    fs::write(dest_path, serialized).map_err(|e| format!("خطا در نوشتن فایل: {e}"))?;

    Ok((dataset, updated_at, count))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_custom_keys() {
        assert_eq!(parse_custom_key("S:9/5"), Some("S:09/05".to_string()));
        assert_eq!(parse_custom_key("Q:01/10"), Some("Q:01/10".to_string()));
        assert_eq!(parse_custom_key("G:12/25"), Some("G:12/25".to_string()));
        assert_eq!(parse_custom_key("X:01/01"), None);
        assert_eq!(parse_custom_key("S:13/01"), None);
    }
}
