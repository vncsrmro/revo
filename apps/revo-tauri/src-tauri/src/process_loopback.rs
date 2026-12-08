use std::{
    sync::{mpsc, Mutex},
    time::{Duration, Instant},
};
use tauri::ipc::{Channel, Response};

struct Session {
    id: String,
    last_seen: Instant,
}

static ACTIVE: Mutex<Option<Session>> = Mutex::new(None);

fn active(id: &str) -> bool {
    ACTIVE
        .lock()
        .unwrap()
        .as_ref()
        .is_some_and(|s| s.id == id && s.last_seen.elapsed() < Duration::from_secs(15))
}

#[tauri::command]
pub fn keep_app_audio(id: String) {
    if let Some(session) = ACTIVE.lock().unwrap().as_mut().filter(|s| s.id == id) {
        session.last_seen = Instant::now();
    }
}

#[tauri::command]
pub fn stop_app_audio(id: String) {
    let mut current = ACTIVE.lock().unwrap();
    if current.as_ref().is_some_and(|s| s.id == id) {
        *current = None;
    }
}

#[cfg(windows)]
fn capture(
    pid: u32,
    id: &str,
    samples: &Channel<Response>,
    ready: &mpsc::SyncSender<Result<(), String>>,
) -> Result<(), Box<dyn std::error::Error>> {
    use wasapi::{AudioClient, DeviceEnumerator, Direction, SampleType, StreamMode, WaveFormat};
    let mut client = if pid == 0 {
        DeviceEnumerator::new()?
            .get_default_device(Direction::Render)?
            .get_iaudioclient()?
    } else {
        AudioClient::new_application_loopback_client(pid, true)?
    };
    let format = WaveFormat::new(16, 16, SampleType::Int, 48000, 2, None);
    let mode = StreamMode::EventsShared {
        autoconvert: true,
        buffer_duration_hns: 0,
    };
    client.initialize_client(&format, Direction::Capture, mode, None)?;
    let event = client.set_get_eventhandle()?;
    let reader = client.get_audiocaptureclient()?;
    client.start_stream()?;
    ready.send(Ok(()))?;
    let mut pcm = std::collections::VecDeque::with_capacity(7680);
    while active(id) {
        let _ = event.wait_for_event(100);
        while active(id) && reader.get_next_packet_size()?.unwrap_or(0) > 0 {
            reader.read_from_device_to_deque(&mut pcm)?;
            if pcm.len() >= 3840 {
                samples.send(Response::new(pcm.drain(..).collect::<Vec<u8>>()))?;
            }
        }
    }
    client.stop_stream()?;
    Ok(())
}

#[tauri::command]
pub async fn start_app_audio(
    pid: u32,
    id: String,
    samples: Channel<Response>,
    mgr: tauri::State<'_, crate::audio_capture::AudioCaptureManager>,
) -> Result<(), String> {
    #[cfg(not(windows))]
    return Err("Captura disponível apenas no Windows".into());

    #[cfg(windows)]
    {
        let process = if pid == 0 {
            None
        } else {
            Some(mgr.selected_process(pid)?)
        };
        *ACTIVE.lock().unwrap() = Some(Session {
            id: id.clone(),
            last_seen: Instant::now(),
        });
        let (tx, rx) = mpsc::sync_channel(1);
        let worker_id = id.clone();
        std::thread::spawn(move || {
            let _process = process;
            let result = wasapi::initialize_mta()
                .ok()
                .map_err(|e| e.to_string())
                .and_then(|_| {
                    let r = capture(pid, &worker_id, &samples, &tx).map_err(|e| e.to_string());
                    unsafe { wasapi::deinitialize() };
                    r
                });
            if let Err(error) = result {
                let _ = tx.try_send(Err(error));
            }
            stop_app_audio(worker_id);
        });
        let result =
            tauri::async_runtime::spawn_blocking(move || rx.recv_timeout(Duration::from_secs(6)))
                .await
                .map_err(|e| e.to_string())?
                .map_err(|e| e.to_string())
                .and_then(|r| r);
        if result.is_err() {
            stop_app_audio(id);
        }
        result
    }
}
