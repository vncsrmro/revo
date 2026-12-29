#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod audio_capture;
mod hotkeys;
mod playback;
mod game;
mod process_loopback;
mod settings;
mod tray;

use std::{thread, time::Duration};

use tauri::{webview::PageLoadEvent, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};

const DESKTOP_BRIDGE_JS: &str = r#"
(function () {
  if (window.sharkordDesktop) return;

  var trayState = {
    inVoice: false,
    speaking: false,
    micMuted: false,
    soundMuted: false
  };

  function tauriCore() {
    return window.__TAURI__ && window.__TAURI__.core ? window.__TAURI__.core : null;
  }

  function tauriEvent() {
    return window.__TAURI__ && window.__TAURI__.event ? window.__TAURI__.event : null;
  }

  function pushTrayState(patch) {
    trayState = Object.assign({}, trayState, patch);
    var core = tauriCore();
    if (core) {
      core.invoke('update_voice_tray_state', { state: trayState }).catch(function () {});
    }
  }

  window.__revoDesktop = {
    steamGame: function () { return tauriCore().invoke('steam_game'); },
    gameOverlay: navigator.userAgent.indexOf('Windows') >= 0 ? function (data) { return tauriCore().invoke('game_overlay', { data: data }); } : undefined,
    playbackLevel: function () {
      var core = tauriCore();
      if (!core) return Promise.resolve(null);
      return core.invoke('playback_level');
    },
    updateVoiceTrayState: function (state) {
      pushTrayState(state || {});
    },
    listAudioSources: function () {
      var core = tauriCore();
      if (!core) return Promise.resolve([]);
      return core.invoke('list_audio_sources');
    },
    getAudioSource: function () {
      var core = tauriCore();
      if (!core) return Promise.reject(Error('Desktop indisponível'));
      return core.invoke('get_selected_audio_source');
    },
    setAudioSource: function (sourceId) {
      var core = tauriCore();
      if (!core) return Promise.reject(Error('Desktop indisponível'));
      return core.invoke('set_selected_audio_source', { sourceId: sourceId });
    },
    getDesktopSettings: function () {
      var core = tauriCore();
      if (!core) return Promise.resolve({ autoStart: false, minimizeToTray: true, startMinimized: false });
      return core.invoke('get_desktop_settings');
    },
    setDesktopSettings: function (settings) {
      var core = tauriCore();
      if (!core) return Promise.resolve(settings);
      return core.invoke('set_desktop_settings', { settings: settings });
    }
  };

  var bridge = {
    getServerListVisible: function () { return Promise.resolve(false); },
    onServerListVisibleChange: function () { return function () {}; },
    toggleServerList: function () { return Promise.resolve(); },
    openSettings: function () { return Promise.resolve(); },
    setUnreadState: function () {},
    setConnectionState: function () {},
    setVoiceActive: function (active) {
      pushTrayState({
        inVoice: !!active,
        speaking: active ? trayState.speaking : false
      });
    },
    startSystemAudio: function () { return Promise.resolve(false); },
    stopSystemAudio: function () { return Promise.resolve(); },
    showNotification: function () {},
    setHotkeys: function (bindings) {
      var core = tauriCore();
      if (!core) return Promise.resolve([]);
      return core.invoke('set_hotkeys', { bindings: bindings || [] });
    },
    getHotkeyCapabilities: function () {
      var core = tauriCore();
      if (!core) return Promise.resolve({ keyUp: false, systemManaged: false });
      return core.invoke('get_hotkey_capabilities');
    },
    onHotkey: function (listener) {
      var ev = tauriEvent();
      if (!ev) return function () {};
      var unlistenFn = null;
      var disposed = false;
      ev.listen('revo://hotkey', function (event) {
        if (!disposed && event && event.payload) {
          listener(event.payload.actionId, event.payload.phase);
        }
      }).then(function (fn) {
        if (disposed) fn();
        else unlistenFn = fn;
      }).catch(function () {});
      return function () {
        disposed = true;
        if (unlistenFn) unlistenFn();
      };
    },
    onHotkeyErrors: function () { return function () {}; },
    onNotificationClick: function () { return function () {}; }
  };

  window.sharkordDesktop = {
    version: 1,
    connect: function (clientVersion) {
      if (clientVersion !== 1) return undefined;
      return bridge;
    }
  };

  function openExternalUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    try {
      var parsed = new URL(rawUrl, window.location.href);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      var core = tauriCore();
      if (!core) return false;
      core.invoke('open_external_url', { url: parsed.href }).catch(function () {});
      return true;
    } catch (e) {
      return false;
    }
  }

  var origWindowOpen = window.open;
  window.open = function (url, target, features) {
    if (url && openExternalUrl(String(url))) {
      return null;
    }
    return origWindowOpen ? origWindowOpen.call(window, url, target, features) : null;
  };

  document.addEventListener('click', function (ev) {
    if (ev.defaultPrevented || ev.button !== 0) return;
    var el = ev.target;
    while (el && el.tagName !== 'A') {
      el = el.parentElement;
    }
    if (!el || !el.href) return;
    var href = el.getAttribute('href') || '';
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
    try {
      var parsed = new URL(el.href, window.location.href);
      var isExternalOrigin = parsed.origin !== window.location.origin;
      var isNewTab = el.target === '_blank' || el.hasAttribute('download');
      var isDownloadPath = parsed.pathname.indexOf('/downloads/') === 0 || parsed.pathname.indexOf('/public/') === 0;
      if (isExternalOrigin || isNewTab || isDownloadPath) {
        if (openExternalUrl(parsed.href)) {
          ev.preventDefault();
          ev.stopPropagation();
        }
      }
    } catch (e) {}
  }, true);
})();
"#;

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    open_in_browser(&url)
}

fn open_in_browser(url: &str) -> Result<(), String> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("URL inválida".into());
    }
    let url = url.to_string();
    // rundll32 hands the url straight to the default browser; going through
    // `cmd /C start` broke every link with `&` in the query string
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", &url])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&url)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&url)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

// checks the server for a newer signed installer and applies it on its own,
// so people never have to download a setup file again after this version
async fn keep_app_updated(app: tauri::AppHandle) {
    use tauri_plugin_updater::UpdaterExt;

    loop {
        if let Ok(updater) = app.updater() {
            if let Ok(Some(update)) = updater.check().await {
                if update.download_and_install(|_, _| {}, || {}).await.is_ok() {
                    app.restart();
                }
            }
        }
        tokio_sleep(Duration::from_secs(6 * 60 * 60)).await;
    }
}

async fn tokio_sleep(duration: Duration) {
    let _ = tauri::async_runtime::spawn_blocking(move || thread::sleep(duration)).await;
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            tray::show_main_window(app);
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(tray::TrayManager::default())
        .manage(hotkeys::HotkeyManager::default())
        .manage(audio_capture::AudioCaptureManager::default())
        .manage(settings::SettingsManager::default())
        .invoke_handler(tauri::generate_handler![
            game::steam_game,
            game::game_overlay,
            playback::playback_level,
            tray::update_voice_tray_state,
            hotkeys::set_hotkeys,
            hotkeys::get_hotkey_capabilities,
            audio_capture::list_audio_sources,
            audio_capture::get_selected_audio_source,
            audio_capture::set_selected_audio_source,
            process_loopback::start_app_audio,
            process_loopback::keep_app_audio,
            process_loopback::stop_app_audio,
            settings::get_desktop_settings,
            settings::set_desktop_settings,
            open_external_url
        ])
        .setup(|app| {
            let initial_settings = {
                let mgr = app.state::<settings::SettingsManager>();
                settings::load_from_disk(app.handle(), &mgr)
            };
            let start_minimized = initial_settings.start_minimized;

            if !start_minimized {
                let _splash = WebviewWindowBuilder::new(
                    app.handle(),
                    "splash",
                    WebviewUrl::App("index.html".into()),
                )
                .title("REVO")
                .inner_size(340.0, 360.0)
                .decorations(false)
                .resizable(false)
                .center()
                .always_on_top(true)
                .build()?;
            }

            WebviewWindowBuilder::new(
                app.handle(),
                "main",
                WebviewUrl::External("https://revo.romei.ro".parse().unwrap()),
            )
            .title("REVO")
            .inner_size(1360.0, 840.0)
            .min_inner_size(960.0, 600.0)
            .resizable(true)
            .visible(false)
            .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 REVO-Desktop/0.1.11")
            .initialization_script(DESKTOP_BRIDGE_JS)
            .initialization_script(include_str!("process-audio.js"))
            // links with target=_blank (chat links, attachments) must open in
            // the user's browser even when the injected bridge is unavailable
            .on_new_window(|url, _features| {
                let _ = open_in_browser(url.as_str());
                tauri::webview::NewWindowResponse::Deny
            })
            .on_page_load(move |window, payload| {
                if payload.event() == PageLoadEvent::Started {
                    if let Some(overlay) = window.app_handle().get_webview_window("game-overlay") {
                        let _ = overlay.destroy();
                    }
                }
                if payload.event() == PageLoadEvent::Finished {
                    let app_handle = window.app_handle();
                    if let Some(splash) = app_handle.get_webview_window("splash") {
                        let _ = splash.close();
                    }
                    if !start_minimized {
                        let _ = window.show();
                        let _ = window.set_focus();
                    }
                }
            })
            .build()?;

            let fallback_handle = app.handle().clone();
            if !start_minimized {
                thread::spawn(move || {
                    thread::sleep(Duration::from_secs(10));
                    if let Some(splash) = fallback_handle.get_webview_window("splash") {
                        let _ = splash.close();
                    } else {
                        return;
                    }
                    if let Some(main_win) = fallback_handle.get_webview_window("main") {
                        let _ = main_win.show();
                    }
                });
            }

            tray::setup_tray(app.handle())?;

            tauri::async_runtime::spawn(keep_app_updated(app.handle().clone()));

            let hotkey_mgr = app.state::<hotkeys::HotkeyManager>();
            hotkeys::start_hotkey_listener(app.handle().clone(), &hotkey_mgr);

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    let minimize_to_tray = window
                        .app_handle()
                        .state::<settings::SettingsManager>()
                        .current
                        .lock()
                        .map(|g| g.minimize_to_tray)
                        .unwrap_or(true);
                    if minimize_to_tray {
                        api.prevent_close();
                        let _ = window.hide();
                    } else if let Some(overlay) = window.app_handle().get_webview_window("game-overlay") {
                        let _ = overlay.destroy();
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running REVO");
}
