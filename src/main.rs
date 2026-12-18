#![windows_subsystem = "windows"]

mod app;
mod calendar;
mod clipboard;
mod config;
mod events;
mod icon;
mod ipc;
mod startup;
mod theme;
mod webview;

use std::time::Duration;

use windows::core::w;
use windows::Win32::Foundation::{CloseHandle, GetLastError, ERROR_ALREADY_EXISTS};
use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED};
use windows::Win32::System::Threading::{CreateMutexW, OpenMutexW, SYNCHRONIZATION_ACCESS_RIGHTS};

fn acquire_single_instance() -> Option<windows::Win32::Foundation::HANDLE> {
    let wait_restart = std::env::args().any(|a| a == "--wait-restart");
    let name = w!("Local\\ShamsiTray_SingleInstance_v3");

    if wait_restart {
        // Wait briefly for the previous process to release the mutex during restart.
        for _ in 0..30 {
            unsafe {
                match OpenMutexW(SYNCHRONIZATION_ACCESS_RIGHTS(0x0010_0000), false, name) {
                    Ok(h) => {
                        let _ = CloseHandle(h);
                        std::thread::sleep(Duration::from_millis(100));
                    }
                    Err(_) => break,
                }
            }
        }
    }

    unsafe {
        let handle = CreateMutexW(None, true, name).ok()?;
        if GetLastError() == ERROR_ALREADY_EXISTS {
            let _ = CloseHandle(handle);
            return None;
        }
        Some(handle)
    }
}

fn main() {
    let Some(mutex) = acquire_single_instance() else {
        return;
    };

    unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
    }

    app::run();

    unsafe {
        CoUninitialize();
        let _ = CloseHandle(mutex);
    }
}
