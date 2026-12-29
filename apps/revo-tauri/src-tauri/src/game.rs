use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder};

#[tauri::command]
pub fn steam_game() -> u32 {
    #[cfg(windows)]
    {
        use windows_sys::Win32::System::Registry::{
            RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_DWORD,
        };
        let mut id = 0u32;
        let mut bytes = 4u32;
        let key: Vec<u16> = "Software\\Valve\\Steam\0".encode_utf16().collect();
        let name: Vec<u16> = "RunningAppID\0".encode_utf16().collect();
        let status = unsafe {
            RegGetValueW(
                HKEY_CURRENT_USER,
                key.as_ptr(),
                name.as_ptr(),
                RRF_RT_REG_DWORD,
                std::ptr::null_mut(),
                (&mut id as *mut u32).cast(),
                &mut bytes,
            )
        };
        if status == 0 {
            return id;
        }
    }
    0
}

#[derive(Deserialize, Serialize)]
pub struct Overlay {
    corner: u8,
    scale: u8,
    opacity: u8,
    #[serde(default)]
    background: u8,
    muted: bool,
    mic: String,
    speakers: String,
    notice: String,
    music: String,
}

#[tauri::command]
pub async fn game_overlay(app: AppHandle, data: Option<Overlay>) -> Result<(), String> {
    #[cfg(not(windows))]
    {
        let _ = (app, data);
        return Err("Windows only".into());
    }
    #[cfg(windows)]
    {
        let existing = app.get_webview_window("game-overlay");
        let Some(mut state) = data else {
            if let Some(win) = existing {
                win.destroy().map_err(|e| e.to_string())?;
            }
            return Ok(());
        };
        state.background = state.background.min(100);
        state.opacity = state.opacity.clamp(25, 100);
        state.scale = state.scale.clamp(75, 150);
        let payload = serde_json::to_string(&state).map_err(|e| e.to_string())?;
        if payload.len() > 4096 {
            return Err("Overlay data too large".into());
        }
        let display = app
            .primary_monitor()
            .map_err(|e| e.to_string())?
            .ok_or("No display")?;
        let k = display.scale_factor() * f64::from(state.scale) / 100.0;
        let w = (288.0 * k).round() as u32;
        let h = (130.0 * k).round() as u32;
        let area = display.work_area();
        let x = area.position.x
            + if state.corner % 2 == 1 {
                area.size.width.saturating_sub(w + 18) as i32
            } else {
                18
            };
        let y = area.position.y
            + if state.corner >= 2 {
                area.size.height.saturating_sub(h + 18) as i32
            } else {
                18
            };
        let fresh = existing.is_none();
        let win = match existing {
            Some(w) => w,
            None => WebviewWindowBuilder::new(
                &app,
                "game-overlay",
                WebviewUrl::App("overlay.html".into()),
            )
            .title("REVO Overlay")
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .focused(false)
            .focusable(false)
            .resizable(false)
            .visible(false)
            .initialization_script(format!("window.initialOverlay={payload};"))
            .build()
            .map_err(|e| e.to_string())?,
        };
        if fresh {
            win.set_ignore_cursor_events(true)
                .map_err(|e| e.to_string())?;
        }
        let size = PhysicalSize::new(w, h);
        if win.inner_size().ok() != Some(size) {
            win.set_size(size).map_err(|e| e.to_string())?;
        }
        let pos = PhysicalPosition::new(x, y);
        if win.outer_position().ok() != Some(pos) {
            win.set_position(pos).map_err(|e| e.to_string())?;
        }
        win.eval(format!(
            "window.initialOverlay={payload};window.renderOverlay?.(window.initialOverlay);"
        ))
        .map_err(|e| e.to_string())?;
        if fresh {
            use windows_sys::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_SHOWNOACTIVATE};
            let hwnd = win.hwnd().map_err(|e| e.to_string())?;
            // Tauri's normal show can still activate the window on Windows.
            // SAFETY: this HWND belongs to the live overlay we just created.
            unsafe {
                ShowWindow(hwnd.0.cast(), SW_SHOWNOACTIVATE);
            }
        }
        Ok(())
    }
}
