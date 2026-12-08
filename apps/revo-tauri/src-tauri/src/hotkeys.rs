use std::{
    sync::{Arc, Mutex},
    thread,
    time::Duration,
};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopHotkeyBinding {
    pub action_id: String,
    pub combo: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopHotkeyError {
    pub action_id: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopHotkeyCapabilities {
    pub key_up: bool,
    pub system_managed: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct HotkeyEventPayload {
    action_id: String,
    phase: String,
}

#[derive(Debug, Clone)]
struct ActiveBinding {
    action_id: String,
    vk_codes: Vec<i32>,
    pressed: bool,
}

pub struct HotkeyManager {
    bindings: Arc<Mutex<Vec<ActiveBinding>>>,
}

impl Default for HotkeyManager {
    fn default() -> Self {
        Self {
            bindings: Arc::new(Mutex::new(Vec::new())),
        }
    }
}

#[cfg(windows)]
fn is_vk_down(vk: i32) -> bool {
    // SAFETY: GetAsyncKeyState is a standard thread-safe Win32 query.
    let state = unsafe { windows_sys::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState(vk) };
    (state as u16 & 0x8000) != 0
}

#[cfg(not(windows))]
fn is_vk_down(_vk: i32) -> bool {
    false
}

pub fn start_hotkey_listener(app: AppHandle, mgr: &HotkeyManager) {
    let bindings = Arc::clone(&mgr.bindings);
    thread::spawn(move || loop {
        let sleep_ms = {
            let mut guard = bindings.lock().unwrap();
            if guard.is_empty() {
                100
            } else {
                for b in guard.iter_mut() {
                    let all_down =
                        !b.vk_codes.is_empty() && b.vk_codes.iter().all(|&vk| is_vk_down(vk));

                    if all_down && !b.pressed {
                        b.pressed = true;
                        let _ = app.emit(
                            "revo://hotkey",
                            HotkeyEventPayload {
                                action_id: b.action_id.clone(),
                                phase: "down".to_string(),
                            },
                        );
                    } else if !all_down && b.pressed {
                        b.pressed = false;
                        let _ = app.emit(
                            "revo://hotkey",
                            HotkeyEventPayload {
                                action_id: b.action_id.clone(),
                                phase: "up".to_string(),
                            },
                        );
                    }
                }
                10
            }
        };
        thread::sleep(Duration::from_millis(sleep_ms));
    });
}

#[tauri::command]
pub fn get_hotkey_capabilities() -> DesktopHotkeyCapabilities {
    DesktopHotkeyCapabilities {
        key_up: true,
        system_managed: false,
    }
}

#[tauri::command]
pub fn set_hotkeys(
    mgr: State<'_, HotkeyManager>,
    bindings: Vec<DesktopHotkeyBinding>,
) -> Vec<DesktopHotkeyError> {
    let mut active = Vec::new();
    let mut errors = Vec::new();

    for binding in bindings {
        let combo = binding.combo.trim();
        if combo.is_empty() {
            continue;
        }
        match parse_combo(combo) {
            Some(vk_codes) => active.push(ActiveBinding {
                action_id: binding.action_id,
                vk_codes,
                pressed: false,
            }),
            None => errors.push(DesktopHotkeyError {
                action_id: binding.action_id,
                reason: "unsupported".to_string(),
            }),
        }
    }

    *mgr.bindings.lock().unwrap() = active;
    errors
}

fn parse_combo(combo: &str) -> Option<Vec<i32>> {
    let mut codes = Vec::new();
    for part in combo.split('+') {
        let token = part.trim();
        if token.is_empty() {
            return None;
        }
        codes.push(parse_key_token(token)?);
    }
    if codes.is_empty() {
        None
    } else {
        Some(codes)
    }
}

fn parse_key_token(token: &str) -> Option<i32> {
    let lower = token.to_ascii_lowercase();
    match lower.as_str() {
        "ctrl" | "control" | "commandorcontrol" => Some(0x11), // VK_CONTROL
        "shift" => Some(0x10),                                 // VK_SHIFT
        "alt" | "option" => Some(0x12),                        // VK_MENU
        "meta" | "super" | "command" | "win" => Some(0x5B),    // VK_LWIN
        "space" => Some(0x20),
        "enter" | "return" => Some(0x0D),
        "tab" => Some(0x09),
        "escape" | "esc" => Some(0x1B),
        "backspace" => Some(0x08),
        "capslock" => Some(0x14),
        "delete" | "del" => Some(0x2E),
        "insert" | "ins" => Some(0x2D),
        "home" => Some(0x24),
        "end" => Some(0x23),
        "pageup" => Some(0x21),
        "pagedown" => Some(0x22),
        "arrowup" | "up" => Some(0x26),
        "arrowdown" | "down" => Some(0x28),
        "arrowleft" | "left" => Some(0x25),
        "arrowright" | "right" => Some(0x27),
        "backquote" | "`" => Some(0xC0),
        "minus" | "-" => Some(0xBD),
        "equal" | "=" => Some(0xBB),
        "bracketleft" | "[" => Some(0xDB),
        "bracketright" | "]" => Some(0xDD),
        "backslash" | "\\" => Some(0xDC),
        "semicolon" | ";" => Some(0xBA),
        "quote" | "'" => Some(0xDE),
        "comma" | "," => Some(0xBC),
        "period" | "." => Some(0xBE),
        "slash" | "/" => Some(0xBF),
        "mouse3" | "middlemouse" => Some(0x04), // VK_MBUTTON
        "mouse4" | "xbutton1" => Some(0x05),    // VK_XBUTTON1
        "mouse5" | "xbutton2" => Some(0x06),    // VK_XBUTTON2
        _ => {
            if let Some(rest) = lower.strip_prefix("key") {
                if rest.len() == 1 {
                    let b = rest.as_bytes()[0].to_ascii_uppercase();
                    if b.is_ascii_uppercase() {
                        return Some(b as i32);
                    }
                }
            }
            if let Some(rest) = lower.strip_prefix("digit") {
                if rest.len() == 1 {
                    let b = rest.as_bytes()[0];
                    if b.is_ascii_digit() {
                        return Some(b as i32);
                    }
                }
            }
            if let Some(rest) = lower.strip_prefix("numpad") {
                if rest.len() == 1 {
                    let b = rest.as_bytes()[0];
                    if b.is_ascii_digit() {
                        return Some(0x60 + (b - b'0') as i32);
                    }
                }
            }
            if let Some(rest) = lower.strip_prefix('f') {
                if let Ok(n) = rest.parse::<i32>() {
                    if (1..=24).contains(&n) {
                        return Some(0x70 + n - 1);
                    }
                }
            }
            if lower.len() == 1 {
                let b = lower.as_bytes()[0].to_ascii_uppercase();
                if b.is_ascii_alphanumeric() {
                    return Some(b as i32);
                }
            }
            None
        }
    }
}
