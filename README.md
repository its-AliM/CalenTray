# ShamsiTray

A lightweight Windows system tray Persian (Jalali) calendar application written in **Rust** with an embedded **WebView2** UI (**React 19 + Tailwind CSS v4 + Vite**).

## Features

- **Single portable executable** (`ShamsiTray.exe`, ~2.5 MB) with the frontend bundle, Persian variable font (`Vazirmatn`), events database, and static WebView2 loader embedded directly inside.
- **Dynamic tray icon** displaying the Persian day number rendered in-memory via GDI+ vector auto-fit (`auto`, `badge`, `white`, `black`).
- **Interactive monthly Jalali calendar** popup with prev/next month navigation, quick jump to today, holiday/event dots, and written + numeric **Solar (Shamsi)**, **Lunar (Hijri)**, and **Gregorian** dates.
- **Official events database** powered by [`persian-calendar/events`](https://github.com/persian-calendar/events) (auto-downloaded at build time, updatable from GitHub inside the app) with category toggles (`Iran`, `AncientIran`, `International`, `Afghanistan`) and custom `events.txt` support.
- **Official prayer times** powered by [`praytime`](https://praytimes.org/docs/manual) v3.2 (all 8 prayer times, 10 calculation methods, 24h/12h format, and collapsible advanced parameters defaulting to floor/down rounding).
- **Popup themes & Windows sync** with 7 curated themes, inline quick theme switcher, and live syncing with Windows color scheme & DWM accent color.
- **Lightweight host**: native Win32 tray host with Per-Monitor v2 DPI awareness, single shared WebView2 environment, and `LOW` memory target when the popup is hidden.

## Prerequisites

- Windows 10/11 with **Microsoft Edge WebView2 Runtime** (preinstalled on Windows 11)
- **Rust** (stable `x86_64-pc-windows-msvc` toolchain) + **Visual Studio C++ Build Tools**
- **Node.js** (18+) & npm

## Build

`cargo build --release` automatically invokes `npm run build` in `web/` (via `build.rs`), which downloads the latest `persian-calendar/events` dataset, builds the React/Tailwind bundle, and embeds `web/dist/` into `target/release/ShamsiTray.exe`.

```powershell
# Install frontend dependencies (first time only)
cd web
npm install
cd ..

# Build single release binary
cargo build --release
```

To skip rebuilding the frontend when only changing Rust code:

```powershell
$env:SHAMSITRAY_SKIP_WEB_BUILD = "1"
cargo build --release
```

## Run & Test

```powershell
# Run unit tests
cargo test

# Lint
cargo clippy --all-targets -- -D warnings

# Run release executable
.\target\release\ShamsiTray.exe
```

## Configuration

- `settings.ini` (placed beside `ShamsiTray.exe`, created automatically on save) stores display, theme, prayer, Hijri offset, hover delay, and icon preferences.
- `events.txt` (placed beside `ShamsiTray.exe`) supports custom events:
  - `S:MM/DD=Description` (Solar/Jalali)
  - `Q:MM/DD=Description` (Lunar/Hijri)
  - `G:MM/DD=Description` (Gregorian)
- Runtime-updated `events.json` and WebView2 profile data are stored under `%LOCALAPPDATA%\ShamsiTray\`.
