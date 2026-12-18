//! Windows Startup folder shortcut management via COM IShellLinkW + IPersistFile.

use std::fs;
use std::path::{Path, PathBuf};

use windows::core::{Interface, HSTRING, PCWSTR};
use windows::Win32::System::Com::{CoCreateInstance, IPersistFile, CLSCTX_INPROC_SERVER};
use windows::Win32::UI::Shell::{IShellLinkW, ShellLink};

pub fn shortcut_path() -> Option<PathBuf> {
    let appdata = std::env::var_os("APPDATA")?;
    Some(
        PathBuf::from(appdata)
            .join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs")
            .join("Startup")
            .join("ShamsiTray.lnk"),
    )
}

pub fn is_enabled() -> bool {
    shortcut_path().map(|p| p.exists()).unwrap_or(false)
}

pub fn toggle() -> bool {
    let Some(lnk) = shortcut_path() else {
        return false;
    };
    if lnk.exists() {
        let _ = fs::remove_file(&lnk);
        false
    } else {
        create_shortcut(&lnk).is_ok()
    }
}

fn create_shortcut(lnk_path: &Path) -> windows::core::Result<()> {
    let exe_path = std::env::current_exe().unwrap_or_else(|_| PathBuf::from("ShamsiTray.exe"));
    let work_dir = exe_path
        .parent()
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));

    unsafe {
        let shell_link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        let exe_h = HSTRING::from(exe_path.as_os_str());
        let dir_h = HSTRING::from(work_dir.as_os_str());
        let desc_h = HSTRING::from("ShamsiTray - Persian Solar Calendar");

        shell_link.SetPath(&exe_h)?;
        shell_link.SetWorkingDirectory(&dir_h)?;
        shell_link.SetDescription(&desc_h)?;

        let persist: IPersistFile = shell_link.cast()?;
        let lnk_h = HSTRING::from(lnk_path.as_os_str());
        persist.Save(PCWSTR(lnk_h.as_ptr()), true)?;
    }
    Ok(())
}
