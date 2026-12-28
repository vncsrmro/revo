#[cfg(windows)]
mod mixer {
    use std::mem::size_of;
    use windows::{
        core::{Interface, Result},
        Win32::{
            Foundation::CloseHandle,
            Media::Audio::{
                eRender, AudioSessionStateActive, IAudioSessionControl2, IAudioSessionManager2,
                IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
            },
            System::{
                Com::{CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED},
                Diagnostics::ToolHelp::{
                    CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
                    TH32CS_SNAPPROCESS,
                },
            },
        },
    };

    // WebView2 audio runs in a subprocess. Never report another app's mixer level.
    unsafe fn playback_processes() -> Result<Vec<u32>> {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)?;
        let mut entry = PROCESSENTRY32W {
            dwSize: size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        let mut children = Vec::new();
        let mut next = Process32FirstW(snapshot, &mut entry);
        while next.is_ok() {
            let name = entry.szExeFile.split(|c| *c == 0).next().unwrap_or_default();
            if String::from_utf16_lossy(name).eq_ignore_ascii_case("msedgewebview2.exe") {
                children.push((entry.th32ProcessID, entry.th32ParentProcessID));
            }
            next = Process32NextW(snapshot, &mut entry);
        }
        CloseHandle(snapshot)?;
        let mut ids = vec![std::process::id()];
        let mut index = 0;
        while index < ids.len() {
            for &(pid, parent) in &children {
                if parent == ids[index] && !ids.contains(&pid) {
                    ids.push(pid);
                }
            }
            index += 1;
        }
        Ok(ids)
    }

    unsafe fn read() -> Result<Option<u32>> {
        let ids = playback_processes()?;
        let devices: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
        let outputs = devices.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)?;
        let mut lowest = None;
        for i in 0..outputs.GetCount()? {
            let Ok(device) = outputs.Item(i) else { continue };
            let Ok(manager) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else { continue };
            let Ok(sessions) = manager.GetSessionEnumerator() else { continue };
            for j in 0..sessions.GetCount()? {
                let Ok(session) = sessions.GetSession(j) else { continue };
                let control: IAudioSessionControl2 = session.cast()?;
                if control.GetState()? != AudioSessionStateActive || !ids.contains(&control.GetProcessId()?) {
                    continue;
                }
                let volume: ISimpleAudioVolume = session.cast()?;
                let percent = if volume.GetMute()?.as_bool() {
                    0
                } else {
                    (volume.GetMasterVolume()? * 100.0).round() as u32
                };
                lowest = Some(percent.min(lowest.unwrap_or(100)));
            }
        }
        Ok(lowest)
    }

    pub fn level() -> Option<u32> {
        unsafe {
            CoInitializeEx(None, COINIT_MULTITHREADED).ok().ok()?;
            let result = read();
            CoUninitialize();
            result.ok().flatten()
        }
    }
}

#[tauri::command]
pub async fn playback_level() -> Option<u32> {
    #[cfg(windows)]
    return tauri::async_runtime::spawn_blocking(mixer::level).await.ok().flatten();
    #[cfg(not(windows))]
    None
}
