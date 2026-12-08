#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod audio_capture;
mod hotkeys;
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
})();
"#;

fn main() {
    tauri::Builder::default()
        .manage(tray::TrayManager::default())
        .manage(hotkeys::HotkeyManager::default())
        .manage(audio_capture::AudioCaptureManager::default())
        .manage(settings::SettingsManager::default())
        .invoke_handler(tauri::generate_handler![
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
            settings::set_desktop_settings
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
            .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 REVO-Desktop/0.1.8")
            .initialization_script(DESKTOP_BRIDGE_JS)
            .initialization_script(include_str!("process-audio.js"))
            .on_page_load(move |window, payload| {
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
                    }
                    if let Some(main_win) = fallback_handle.get_webview_window("main") {
                        let _ = main_win.show();
                    }
                });
            }

            tray::setup_tray(app.handle())?;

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
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running REVO");
}
