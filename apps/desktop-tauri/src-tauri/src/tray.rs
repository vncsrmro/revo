use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{
    image::Image,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State,
};

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceTrayState {
    pub in_voice: bool,
    pub speaking: bool,
    pub mic_muted: bool,
    pub sound_muted: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct HotkeyEventPayload {
    action_id: String,
    phase: String,
}

pub struct TrayManager {
    tray: Mutex<Option<TrayIcon>>,
    mute_item: Mutex<Option<MenuItem<tauri::Wry>>>,
    deafen_item: Mutex<Option<MenuItem<tauri::Wry>>>,
    current_state: Mutex<VoiceTrayState>,
}

impl Default for TrayManager {
    fn default() -> Self {
        Self {
            tray: Mutex::new(None),
            mute_item: Mutex::new(None),
            deafen_item: Mutex::new(None),
            current_state: Mutex::new(VoiceTrayState::default()),
        }
    }
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let mute_item = MenuItem::with_id(app, "mute", "Silenciar", true, None::<&str>)?;
    let deafen_item = MenuItem::with_id(app, "deafen", "Desativar áudio", true, None::<&str>)?;
    let voice_settings_item = MenuItem::with_id(
        app,
        "voice_settings",
        "Abrir configurações de voz e vídeo",
        true,
        None::<&str>,
    )?;
    let sep = PredefinedMenuItem::separator(app)?;
    let show_item = MenuItem::with_id(app, "show", "Abrir REVO", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "Sair do REVO", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &mute_item,
            &deafen_item,
            &voice_settings_item,
            &sep,
            &show_item,
            &quit_item,
        ],
    )?;

    let mut tray_builder = TrayIconBuilder::new()
        .tooltip("REVO")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "mute" => {
                let _ = app.emit(
                    "revo://hotkey",
                    HotkeyEventPayload {
                        action_id: "core:toggle-mic".to_string(),
                        phase: "down".to_string(),
                    },
                );
            }
            "deafen" => {
                let _ = app.emit(
                    "revo://hotkey",
                    HotkeyEventPayload {
                        action_id: "core:toggle-sound".to_string(),
                        phase: "down".to_string(),
                    },
                );
            }
            "voice_settings" => {
                show_main_window(app);
                let _ = app.emit("revo://open-voice-settings", ());
            }
            "show" => show_main_window(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        tray_builder = tray_builder.icon(icon.clone());
    }

    let tray = tray_builder.build(app)?;

    let mgr = app.state::<TrayManager>();
    *mgr.tray.lock().unwrap() = Some(tray);
    *mgr.mute_item.lock().unwrap() = Some(mute_item);
    *mgr.deafen_item.lock().unwrap() = Some(deafen_item);

    Ok(())
}

#[tauri::command]
pub fn update_voice_tray_state(
    app: AppHandle,
    mgr: State<'_, TrayManager>,
    state: VoiceTrayState,
) {
    {
        let mut current = mgr.current_state.lock().unwrap();
        if *current == state {
            return;
        }
        *current = state.clone();
    }

    if let Some(mute_item) = mgr.mute_item.lock().unwrap().as_ref() {
        let label = if state.mic_muted {
            "Ativar microfone"
        } else {
            "Silenciar"
        };
        let _ = mute_item.set_text(label);
    }

    if let Some(deafen_item) = mgr.deafen_item.lock().unwrap().as_ref() {
        let label = if state.sound_muted {
            "Ativar áudio"
        } else {
            "Desativar áudio"
        };
        let _ = deafen_item.set_text(label);
    }

    if let Some(tray) = mgr.tray.lock().unwrap().as_ref() {
        let (icon, tooltip) = if !state.in_voice {
            (app.default_window_icon().cloned(), "REVO")
        } else if state.sound_muted {
            (Some(icon_deafened()), "REVO — Áudio desativado")
        } else if state.mic_muted {
            (Some(icon_muted()), "REVO — Microfone silenciado")
        } else if state.speaking {
            (Some(icon_speaking()), "REVO — Falando")
        } else {
            (Some(icon_connected()), "REVO — Em chamada")
        };

        if let Some(img) = icon {
            let _ = tray.set_icon(Some(img));
        }
        let _ = tray.set_tooltip(Some(tooltip));
    }
}

const SIZE: usize = 32;

fn new_canvas() -> Vec<u8> {
    vec![0u8; SIZE * SIZE * 4]
}

fn blend_pixel(buf: &mut [u8], x: i32, y: i32, r: u8, g: u8, b: u8, a: u8) {
    if x < 0 || y < 0 || x >= SIZE as i32 || y >= SIZE as i32 || a == 0 {
        return;
    }
    let idx = ((y as usize) * SIZE + (x as usize)) * 4;
    let src_a = a as f32 / 255.0;
    let dst_a = buf[idx + 3] as f32 / 255.0;
    let out_a = src_a + dst_a * (1.0 - src_a);
    if out_a <= 0.0 {
        return;
    }
    buf[idx] = ((r as f32 * src_a + buf[idx] as f32 * dst_a * (1.0 - src_a)) / out_a) as u8;
    buf[idx + 1] =
        ((g as f32 * src_a + buf[idx + 1] as f32 * dst_a * (1.0 - src_a)) / out_a) as u8;
    buf[idx + 2] =
        ((b as f32 * src_a + buf[idx + 2] as f32 * dst_a * (1.0 - src_a)) / out_a) as u8;
    buf[idx + 3] = (out_a * 255.0) as u8;
}

fn draw_circle(buf: &mut [u8], cx: f32, cy: f32, radius: f32, r: u8, g: u8, b: u8, a: u8) {
    for y in 0..SIZE as i32 {
        for x in 0..SIZE as i32 {
            let dx = x as f32 + 0.5 - cx;
            let dy = y as f32 + 0.5 - cy;
            let dist = (dx * dx + dy * dy).sqrt();
            if dist <= radius + 0.7 {
                let cov = ((radius + 0.5 - dist).clamp(0.0, 1.0) * a as f32) as u8;
                blend_pixel(buf, x, y, r, g, b, cov);
            }
        }
    }
}

fn draw_ring(
    buf: &mut [u8],
    cx: f32,
    cy: f32,
    outer_r: f32,
    inner_r: f32,
    r: u8,
    g: u8,
    b: u8,
    a: u8,
) {
    for y in 0..SIZE as i32 {
        for x in 0..SIZE as i32 {
            let dx = x as f32 + 0.5 - cx;
            let dy = y as f32 + 0.5 - cy;
            let dist = (dx * dx + dy * dy).sqrt();
            let outer_cov = (outer_r + 0.5 - dist).clamp(0.0, 1.0);
            let inner_cov = (dist - (inner_r - 0.5)).clamp(0.0, 1.0);
            let cov = (outer_cov * inner_cov * a as f32) as u8;
            if cov > 0 {
                blend_pixel(buf, x, y, r, g, b, cov);
            }
        }
    }
}

fn draw_rect(buf: &mut [u8], x0: i32, y0: i32, x1: i32, y1: i32, r: u8, g: u8, b: u8, a: u8) {
    for y in y0..=y1 {
        for x in x0..=x1 {
            blend_pixel(buf, x, y, r, g, b, a);
        }
    }
}

fn draw_line(
    buf: &mut [u8],
    x0: f32,
    y0: f32,
    x1: f32,
    y1: f32,
    thickness: f32,
    r: u8,
    g: u8,
    b: u8,
    a: u8,
) {
    let vx = x1 - x0;
    let vy = y1 - y0;
    let len_sq = vx * vx + vy * vy;
    if len_sq == 0.0 {
        return;
    }
    for y in 0..SIZE as i32 {
        for x in 0..SIZE as i32 {
            let px = x as f32 + 0.5;
            let py = y as f32 + 0.5;
            let t = (((px - x0) * vx + (py - y0) * vy) / len_sq).clamp(0.0, 1.0);
            let proj_x = x0 + t * vx;
            let proj_y = y0 + t * vy;
            let dist = ((px - proj_x).powi(2) + (py - proj_y).powi(2)).sqrt();
            let half = thickness * 0.5;
            if dist <= half + 0.7 {
                let cov = ((half + 0.5 - dist).clamp(0.0, 1.0) * a as f32) as u8;
                blend_pixel(buf, x, y, r, g, b, cov);
            }
        }
    }
}

fn draw_arc_highlight(buf: &mut [u8]) {
    // Subtle top-left highlight arc matching Discord's green indicator
    for y in 0..SIZE as i32 {
        for x in 0..SIZE as i32 {
            let dx = x as f32 + 0.5 - 16.0;
            let dy = y as f32 + 0.5 - 16.0;
            let dist = (dx * dx + dy * dy).sqrt();
            if (7.2..=9.2).contains(&dist) && dx < 1.0 && dy < 1.0 && (dx + dy) < -4.0 {
                blend_pixel(buf, x, y, 255, 255, 255, 160);
            }
        }
    }
}

/// Hollow green ring (in voice, not speaking)
fn icon_connected() -> Image<'static> {
    let mut buf = new_canvas();
    draw_circle(&mut buf, 16.0, 16.0, 11.5, 25, 45, 34, 210);
    draw_ring(&mut buf, 16.0, 16.0, 12.5, 10.2, 35, 165, 90, 255);
    draw_arc_highlight(&mut buf);
    Image::new_owned(buf, SIZE as u32, SIZE as u32)
}

/// Solid green circle (speaking)
fn icon_speaking() -> Image<'static> {
    let mut buf = new_canvas();
    draw_circle(&mut buf, 16.0, 16.0, 12.5, 35, 165, 90, 255);
    draw_arc_highlight(&mut buf);
    Image::new_owned(buf, SIZE as u32, SIZE as u32)
}

/// White microphone with red diagonal slash (mic muted)
fn icon_muted() -> Image<'static> {
    let mut buf = new_canvas();
    // Mic capsule
    draw_circle(&mut buf, 16.0, 10.0, 4.0, 240, 240, 245, 255);
    draw_rect(&mut buf, 12, 10, 19, 16, 240, 240, 245, 255);
    draw_circle(&mut buf, 16.0, 16.0, 4.0, 240, 240, 245, 255);
    // Mic U-cradle
    draw_ring(&mut buf, 16.0, 16.0, 7.5, 5.5, 240, 240, 245, 255);
    // Clear top half of U-cradle
    for y in 4..15 {
        for x in 7..25 {
            let idx = (y * SIZE + x) * 4;
            let dx = x as f32 + 0.5 - 16.0;
            let dy = y as f32 + 0.5 - 16.0;
            let dist = (dx * dx + dy * dy).sqrt();
            if dist >= 5.0 {
                buf[idx + 3] = 0;
            }
        }
    }
    // Mic stand
    draw_rect(&mut buf, 15, 23, 16, 26, 240, 240, 245, 255);
    draw_rect(&mut buf, 12, 26, 19, 27, 240, 240, 245, 255);
    // Red slash
    draw_line(&mut buf, 6.0, 6.0, 26.0, 26.0, 3.2, 242, 63, 66, 255);
    Image::new_owned(buf, SIZE as u32, SIZE as u32)
}

/// White headphones with red diagonal slash (deafened)
fn icon_deafened() -> Image<'static> {
    let mut buf = new_canvas();
    // Headband arc
    draw_ring(&mut buf, 16.0, 16.0, 10.5, 8.0, 240, 240, 245, 255);
    // Clear bottom half of headband
    for y in 17..SIZE {
        for x in 0..SIZE {
            let idx = (y * SIZE + x) * 4;
            buf[idx + 3] = 0;
        }
    }
    // Left and right earcups
    draw_rect(&mut buf, 5, 16, 9, 24, 240, 240, 245, 255);
    draw_rect(&mut buf, 22, 16, 26, 24, 240, 240, 245, 255);
    // Red slash
    draw_line(&mut buf, 6.0, 6.0, 26.0, 26.0, 3.2, 242, 63, 66, 255);
    Image::new_owned(buf, SIZE as u32, SIZE as u32)
}
