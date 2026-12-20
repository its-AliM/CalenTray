# CalenTray

[![Release](https://img.shields.io/github/v/release/its-AliM/CalenTray?include_prereleases&style=flat-square)](https://github.com/its-AliM/CalenTray/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/its-AliM/CalenTray/ci.yml?branch=main&style=flat-square)](https://github.com/its-AliM/CalenTray/actions/workflows/ci.yml)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%20%2F%2011-0078D4?style=flat-square)](#requirements)
[![License](https://img.shields.io/badge/license-MIT-green?style=flat-square)](LICENSE)

A lightweight Persian (Jalali) calendar for the Windows system tray, built with Rust, Win32, and WebView2.

## Features

- Portable single-file Windows executable with embedded frontend assets
- Dynamic day indicator in the taskbar tray with customizable appearance
- Monthly Jalali calendar popup with Lunar (Hijri) and Gregorian date equivalents
- Daily events powered by [`persian-calendar/events`](https://github.com/persian-calendar/events) and local `events.txt` entries
- Prayer time calculations powered by [`praytime`](https://praytimes.org/docs/manual)
- Theme presets, custom RGBA colors, and live system theme/accent sync

## Requirements

- Windows 10 or Windows 11
- [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) (included by default on Windows 11)

## Installation

1. Download the latest executable or portable `.zip` from the [Releases](https://github.com/its-AliM/CalenTray/releases) page.
2. Run `CalenTray.exe`.
3. Optionally enable **Run at startup** from the tray menu or settings window.

## Configuration

CalenTray creates and reads optional local files beside `CalenTray.exe`:

| Path | Description |
| --- | --- |
| `settings.ini` | User preferences (created automatically on save) |
| `events.txt` | Personal events (`S:MM/DD=Title`, `Q:MM/DD=Title`, or `G:MM/DD=Title`) |
| `%LOCALAPPDATA%\CalenTray\` | Cached remote events database and WebView2 profile data |

## Building from Source

### Prerequisites

- Rust (stable MSVC toolchain) with Visual Studio C++ Build Tools
- Node.js 20+ and npm

### Build & Run

```powershell
# Install frontend dependencies
cd web
npm ci
cd ..

# Build the release executable (builds and embeds web/dist automatically)
cargo build --release --locked

# Run
.\target\release\CalenTray.exe
```

To skip rebuilding the frontend when only modifying Rust code:

```powershell
$env:CALENTRAY_SKIP_WEB_BUILD = "1"
cargo build --release
```

### Checks

```powershell
cargo clippy --all-targets -- -D warnings
cargo test
```

## Releases

Release builds are automated via [GitHub Actions](.github/workflows/release.yml). To publish a release:

1. Update the version in `Cargo.toml`, `web/package.json` (and lockfile), and `web/src/bridge.ts`.
2. Commit the changes to `main`.
3. Create and push a matching tag:

```powershell
git tag vX.Y.Z
git push origin vX.Y.Z
```

The workflow verifies the tag matches `Cargo.toml`, builds the release executable and portable archive, and publishes the GitHub Release as a pre-release by default. Promote it to Latest on GitHub when ready.

## Credits

- [persian-calendar/events](https://github.com/persian-calendar/events) for the events dataset
- [PrayTimes](https://praytimes.org/docs/manual) for prayer time calculations
- [Vazirmatn](https://github.com/rastikerdar/vazirmatn) for Persian typography

## License

Licensed under the [MIT License](LICENSE) — © Ali Mahmoudi ([@its-AliM](https://github.com/its-AliM)).
