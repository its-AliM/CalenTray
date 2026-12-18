use std::path::PathBuf;
use std::process::Command;

fn main() {
    let manifest_dir = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").unwrap());
    let web_dir = manifest_dir.join("web");
    let dist_index = web_dir.join("dist").join("index.html");

    // Re-run build.rs when frontend source or build config changes.
    println!("cargo:rerun-if-changed=web/src");
    println!("cargo:rerun-if-changed=web/index.html");
    println!("cargo:rerun-if-changed=web/package.json");
    println!("cargo:rerun-if-changed=web/vite.config.ts");
    println!("cargo:rerun-if-changed=web/scripts/fetch-events.mjs");
    println!("cargo:rerun-if-changed=assets/calentray.manifest");

    // Always rebuild the frontend bundle (prebuild automatically fetches latest events.json).
    let skip_web = std::env::var("CALENTRAY_SKIP_WEB_BUILD").ok().as_deref() == Some("1");
    if !skip_web && web_dir.join("package.json").exists() {
        let npm = if cfg!(windows) { "npm.cmd" } else { "npm" };
        let status = Command::new(npm)
            .args(["run", "build"])
            .current_dir(&web_dir)
            .status();

        match status {
            Ok(s) if s.success() => {}
            Ok(s) => {
                if !dist_index.exists() {
                    panic!("Frontend build failed with status {s} and web/dist/index.html is missing");
                }
                println!("cargo:warning=Frontend build returned {s}; reusing existing web/dist");
            }
            Err(e) => {
                if !dist_index.exists() {
                    panic!("Failed to run `{npm} run build`: {e}");
                }
                println!("cargo:warning=Could not invoke npm ({e}); reusing existing web/dist");
            }
        }
    }

    if !dist_index.exists() {
        panic!("web/dist/index.html not found. Run `cd web && npm run build` first.");
    }

    // Embed Per-Monitor v2 DPI + ComCtl6 manifest directly via MSVC linker.
    if cfg!(target_os = "windows") && std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc") {
        let manifest_path = manifest_dir.join("assets").join("calentray.manifest");
        if manifest_path.exists() {
            println!("cargo:rustc-link-arg-bins=/MANIFEST:EMBED");
            println!(
                "cargo:rustc-link-arg-bins=/MANIFESTINPUT:{}",
                manifest_path.display()
            );
            println!("cargo:rustc-link-arg-bins=/MANIFESTUAC:NO");
        }
    }
}
