#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod hotkeys;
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
        .invoke_handler(tauri::generate_handler![
            tray::update_voice_tray_state,
            hotkeys::set_hotkeys,
            hotkeys::get_hotkey_capabilities
        ])
        .setup(|app| {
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

            let server_url = std::env::var("REVO_SERVER_URL")
                .unwrap_or_else(|_| "https://your-revo-server.example.com".to_string());
            WebviewWindowBuilder::new(
                app.handle(),
                "main",
                WebviewUrl::External(server_url.parse().unwrap()),
            )
            .title("REVO")
            .inner_size(1360.0, 840.0)
            .min_inner_size(960.0, 600.0)
            .resizable(true)
            .visible(false)
            .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 REVO-Desktop/0.1.5")
            .initialization_script(DESKTOP_BRIDGE_JS)
            .on_page_load(|window, payload| {
                if payload.event() == PageLoadEvent::Finished {
                    let app_handle = window.app_handle();
                    if let Some(splash) = app_handle.get_webview_window("splash") {
                        let _ = splash.close();
                    }
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            })
            .build()?;

            let fallback_handle = app.handle().clone();
            thread::spawn(move || {
                thread::sleep(Duration::from_secs(10));
                if let Some(splash) = fallback_handle.get_webview_window("splash") {
                    let _ = splash.close();
                }
                if let Some(main_win) = fallback_handle.get_webview_window("main") {
                    let _ = main_win.show();
                }
            });

            tray::setup_tray(app.handle())?;

            let hotkey_mgr = app.state::<hotkeys::HotkeyManager>();
            hotkeys::start_hotkey_listener(app.handle().clone(), &hotkey_mgr);

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running REVO");
}
