use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf, sync::Mutex};
use tauri::{AppHandle, Manager, State};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopSettings {
    pub auto_start: bool,
    pub minimize_to_tray: bool,
    pub start_minimized: bool,
}

impl Default for DesktopSettings {
    fn default() -> Self {
        Self {
            auto_start: false,
            minimize_to_tray: true,
            start_minimized: false,
        }
    }
}

pub struct SettingsManager {
    pub current: Mutex<DesktopSettings>,
}

impl Default for SettingsManager {
    fn default() -> Self {
        Self {
            current: Mutex::new(DesktopSettings::default()),
        }
    }
}

fn settings_file_path(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_data_dir().ok()?;
    let _ = fs::create_dir_all(&dir);
    Some(dir.join("revo-settings.json"))
}

pub fn load_from_disk(app: &AppHandle, mgr: &SettingsManager) -> DesktopSettings {
    let loaded = settings_file_path(app)
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|raw| serde_json::from_str::<DesktopSettings>(&raw).ok())
        .unwrap_or_default();

    if let Ok(mut guard) = mgr.current.lock() {
        *guard = loaded.clone();
    }
    loaded
}

fn save_to_disk(app: &AppHandle, settings: &DesktopSettings) {
    if let Some(path) = settings_file_path(app) {
        if let Ok(raw) = serde_json::to_string_pretty(settings) {
            let _ = fs::write(path, raw);
        }
    }
}

#[cfg(target_os = "windows")]
fn apply_autostart(enabled: bool) {
    use std::os::windows::process::CommandExt;
    use std::process::Command;
    const CREATE_NO_WINDOW: u32 = 0x08000000;

    if enabled {
        if let Ok(exe) = std::env::current_exe() {
            let exe_str = format!("\"{}\"", exe.display());
            let _ = Command::new("reg")
                .args([
                    "add",
                    r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                    "/v",
                    "REVO",
                    "/t",
                    "REG_SZ",
                    "/d",
                    &exe_str,
                    "/f",
                ])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
        }
    } else {
        let _ = Command::new("reg")
            .args([
                "delete",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                "/v",
                "REVO",
                "/f",
            ])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
    }
}

#[cfg(target_os = "macos")]
fn apply_autostart(enabled: bool) {
    let Some(home) = std::env::var_os("HOME") else {
        return;
    };
    let agents_dir = PathBuf::from(home).join("Library/LaunchAgents");
    let plist_path = agents_dir.join("ro.romei.revo.plist");

    if enabled {
        let Ok(exe) = std::env::current_exe() else {
            return;
        };
        let _ = fs::create_dir_all(&agents_dir);
        let plist = format!(
            r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>ro.romei.revo</string>
  <key>ProgramArguments</key>
  <array>
    <string>{}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
"#,
            exe.display()
        );
        let _ = fs::write(plist_path, plist);
    } else {
        let _ = fs::remove_file(plist_path);
    }
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
fn apply_autostart(_enabled: bool) {}

#[tauri::command]
pub fn get_desktop_settings(mgr: State<'_, SettingsManager>) -> DesktopSettings {
    mgr.current
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default()
}

#[tauri::command]
pub fn set_desktop_settings(
    app: AppHandle,
    mgr: State<'_, SettingsManager>,
    settings: DesktopSettings,
) -> DesktopSettings {
    apply_autostart(settings.auto_start);
    save_to_disk(&app, &settings);
    if let Ok(mut guard) = mgr.current.lock() {
        *guard = settings.clone();
    }
    settings
}
