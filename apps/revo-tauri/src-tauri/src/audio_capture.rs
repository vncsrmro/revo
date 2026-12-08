use std::sync::Mutex;

use serde::Serialize;
use tauri::State;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioSourceOption {
    pub id: String,
    pub pid: Option<u32>,
    pub name: String,
    pub title: String,
    pub window_id: Option<String>,
}

pub struct AudioCaptureManager {
    selected_source: Mutex<String>,
    #[cfg(windows)]
    process: Mutex<Option<(u32, std::sync::Arc<std::os::windows::io::OwnedHandle>)>>,
}

impl Default for AudioCaptureManager {
    fn default() -> Self {
        Self {
            selected_source: Mutex::new("system".to_string()),
            #[cfg(windows)]
            process: Mutex::new(None),
        }
    }
}

#[tauri::command]
pub fn get_selected_audio_source(mgr: State<'_, AudioCaptureManager>) -> String {
    mgr.selected_source.lock().unwrap().clone()
}

#[cfg(windows)]
impl AudioCaptureManager {
    pub fn selected_process(
        &self,
        pid: u32,
    ) -> Result<std::sync::Arc<std::os::windows::io::OwnedHandle>, String> {
        use std::os::windows::io::AsRawHandle;
        use windows_sys::Win32::System::Threading::WaitForSingleObject;
        if *self.selected_source.lock().unwrap() != format!("pid:{pid}") {
            return Err("Seleção de áudio alterada".into());
        }
        self.process
            .lock()
            .unwrap()
            .as_ref()
            .filter(|(p, handle)| {
                *p == pid && unsafe { WaitForSingleObject(handle.as_raw_handle(), 0) } == 258
            })
            .map(|(_, handle)| handle.clone())
            .ok_or_else(|| "Aplicativo encerrado".into())
    }
}

#[tauri::command]
pub fn set_selected_audio_source(
    mgr: State<'_, AudioCaptureManager>,
    source_id: String,
) -> Result<(), String> {
    let mut selected = mgr.selected_source.lock().unwrap();
    // Keep even an invalid app request fail-closed until a new choice is made.
    *selected = source_id.clone();
    #[cfg(windows)]
    {
        use std::os::windows::io::{FromRawHandle, OwnedHandle};
        use windows_sys::Win32::System::Threading::{OpenProcess, PROCESS_SYNCHRONIZE};
        let mut process = mgr.process.lock().unwrap();
        *process = None;
        if let Some(raw) = source_id.strip_prefix("pid:") {
            let pid = raw.parse().map_err(|_| "PID inválido")?;
            let handle = unsafe { OpenProcess(PROCESS_SYNCHRONIZE, 0, pid) };
            if handle.is_null() {
                return Err("Aplicativo indisponível".into());
            }
            *process = Some((
                pid,
                std::sync::Arc::new(unsafe { OwnedHandle::from_raw_handle(handle) }),
            ));
        }
    }
    Ok(())
}
#[tauri::command]
pub fn list_audio_sources() -> Vec<AudioSourceOption> {
    let mut sources = vec![
        AudioSourceOption {
            id: "system".to_string(),
            pid: None,
            name: "Áudio do sistema".to_string(),
            title: "Capturar áudio padrão da transmissão".to_string(),
            window_id: None,
        },
        AudioSourceOption {
            id: "none".to_string(),
            pid: None,
            name: "Sem áudio".to_string(),
            title: "Transmitir apenas vídeo (mudo)".to_string(),
            window_id: None,
        },
    ];

    #[cfg(windows)]
    {
        sources.extend(enum_windows_audio_apps());
    }

    sources
}

#[cfg(windows)]
fn enum_windows_audio_apps() -> Vec<AudioSourceOption> {
    use windows_sys::Win32::{
        Foundation::{CloseHandle, BOOL, HWND, LPARAM},
        System::Threading::{
            GetCurrentProcessId, OpenProcess, QueryFullProcessImageNameW,
            PROCESS_QUERY_LIMITED_INFORMATION,
        },
        UI::WindowsAndMessaging::{
            EnumWindows, GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId,
            IsWindowVisible,
        },
    };

    struct CollectCtx {
        self_pid: u32,

        items: Vec<AudioSourceOption>,
    }

    unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam as *mut CollectCtx);
        if IsWindowVisible(hwnd) == 0 {
            return 1;
        }
        let len = GetWindowTextLengthW(hwnd);
        if len <= 0 {
            return 1;
        }

        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 || pid == ctx.self_pid {
            return 1;
        }

        let mut title_buf = vec![0u16; (len + 1) as usize];
        let copied = GetWindowTextW(hwnd, title_buf.as_mut_ptr(), title_buf.len() as i32);
        if copied <= 0 {
            return 1;
        }
        let title = String::from_utf16_lossy(&title_buf[..copied as usize])
            .trim()
            .to_string();
        if title.is_empty() {
            return 1;
        }

        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if handle.is_null() {
            return 1;
        }

        let mut path_buf = vec![0u16; 1024];
        let mut size = path_buf.len() as u32;
        let ok = QueryFullProcessImageNameW(handle, 0, path_buf.as_mut_ptr(), &mut size);
        CloseHandle(handle);

        if ok == 0 || size == 0 {
            return 1;
        }

        let full_path = String::from_utf16_lossy(&path_buf[..size as usize]);
        let exe_name = full_path
            .rsplit('\\')
            .next()
            .unwrap_or(&full_path)
            .to_string();

        let key = exe_name.to_ascii_lowercase();
        if key == "explorer.exe" || key == "applicationframehost.exe" {
            return 1;
        }

        ctx.items.push(AudioSourceOption {
            id: format!("pid:{}", pid),
            pid: Some(pid),
            name: exe_name,
            title,
            window_id: Some((hwnd as usize).to_string()),
        });
        1
    }

    let mut ctx = CollectCtx {
        self_pid: unsafe { GetCurrentProcessId() },

        items: Vec::new(),
    };

    unsafe {
        EnumWindows(Some(enum_proc), &mut ctx as *mut CollectCtx as LPARAM);
    }

    ctx.items
        .sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    ctx.items
}
