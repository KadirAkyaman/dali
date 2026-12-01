use chrono::{Local, Timelike};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

static ACTIVITY_LOCK: OnceLock<Mutex<()>> = OnceLock::new();
static CURRENT_DAY_CACHE: OnceLock<Mutex<Option<DailyActivityLog>>> = OnceLock::new();

fn activity_io_lock() -> &'static Mutex<()> {
    ACTIVITY_LOCK.get_or_init(|| Mutex::new(()))
}

fn day_cache() -> &'static Mutex<Option<DailyActivityLog>> {
    CURRENT_DAY_CACHE.get_or_init(|| Mutex::new(None))
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AppUsageEntry {
    pub app_name: String,
    pub display_name: String,
    pub seconds: u64,
    pub last_title: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct WindowUsageEntry {
    pub app_name: String,
    pub title: String,
    pub seconds: u64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DailyActivityLog {
    pub date: String,
    pub total_active_seconds: u64,
    pub apps: HashMap<String, AppUsageEntry>,
    pub windows: HashMap<String, WindowUsageEntry>,
    pub hourly_seconds: [u64; 24],
}

#[derive(Debug, Serialize, Clone)]
pub struct DailyActivitySummary {
    pub date: String,
    pub total_active_seconds: u64,
    pub apps: Vec<AppUsageEntry>,
    pub windows: Vec<WindowUsageEntry>,
    pub hourly_seconds: Vec<u64>,
}

impl DailyActivityLog {
    fn new(date: String) -> Self {
        Self {
            date,
            total_active_seconds: 0,
            apps: HashMap::new(),
            windows: HashMap::new(),
            hourly_seconds: [0; 24],
        }
    }

    fn to_summary(&self) -> DailyActivitySummary {
        let mut apps: Vec<AppUsageEntry> = self.apps.values().cloned().collect();
        apps.sort_by(|a, b| b.seconds.cmp(&a.seconds));

        let mut windows: Vec<WindowUsageEntry> = self.windows.values().cloned().collect();
        windows.sort_by(|a, b| b.seconds.cmp(&a.seconds));
        windows.truncate(40);

        DailyActivitySummary {
            date: self.date.clone(),
            total_active_seconds: self.total_active_seconds,
            apps,
            windows,
            hourly_seconds: self.hourly_seconds.to_vec(),
        }
    }
}

fn activity_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("activity");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn load_day_log(app: &AppHandle, date: &str) -> DailyActivityLog {
    let Ok(dir) = activity_dir(app) else {
        return DailyActivityLog::new(date.to_string());
    };
    let file = dir.join(format!("{}.json", date));
    let Ok(raw) = std::fs::read_to_string(file) else {
        return DailyActivityLog::new(date.to_string());
    };
    serde_json::from_str(&raw).unwrap_or_else(|_| DailyActivityLog::new(date.to_string()))
}

fn save_day_log(app: &AppHandle, log: &DailyActivityLog) {
    let Ok(dir) = activity_dir(app) else {
        return;
    };
    let file = dir.join(format!("{}.json", log.date));
    if let Ok(json) = serde_json::to_string(log) {
        let _ = std::fs::write(file, json);
    }
}

fn prettify_app_name(exe_name: &str) -> String {
    let base = exe_name
        .strip_suffix(".exe")
        .or_else(|| exe_name.strip_suffix(".EXE"))
        .unwrap_or(exe_name);
    match base.to_lowercase().as_str() {
        "chrome" => "Google Chrome".to_string(),
        "msedge" => "Microsoft Edge".to_string(),
        "firefox" => "Mozilla Firefox".to_string(),
        "brave" => "Brave Browser".to_string(),
        "code" => "Visual Studio Code".to_string(),
        "excel" => "Microsoft Excel".to_string(),
        "winword" => "Microsoft Word".to_string(),
        "powerpnt" => "Microsoft PowerPoint".to_string(),
        "explorer" => "Dosya Gezgini".to_string(),
        "dali" => "Dali".to_string(),
        "whatsapp" => "WhatsApp".to_string(),
        "telegram" => "Telegram".to_string(),
        "discord" => "Discord".to_string(),
        "acrord32" | "acrobat" => "Adobe Acrobat".to_string(),
        _ => {
            let mut chars = base.chars();
            match chars.next() {
                None => "Bilinmeyen".to_string(),
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
            }
        }
    }
}

fn is_browser_exe(exe_name: &str) -> bool {
    let base = exe_name
        .strip_suffix(".exe")
        .or_else(|| exe_name.strip_suffix(".EXE"))
        .unwrap_or(exe_name)
        .to_lowercase();
    matches!(
        base.as_str(),
        "chrome"
            | "msedge"
            | "firefox"
            | "brave"
            | "opera"
            | "opera_gx"
            | "vivaldi"
            | "chromium"
            | "zen"
            | "waterfox"
            | "librewolf"
            | "browser"
            | "yandex"
            | "arc"
            | "thorium"
    )
}

fn is_private_browser_window(exe_name: &str, title: &str) -> bool {
    if !is_browser_exe(exe_name) {
        return false;
    }
    let lower = title.to_lowercase();
    lower.contains("(gizli)")
        || lower.contains("(incognito)")
        || lower.contains("[inprivate]")
        || lower.contains("(private browsing)")
        || lower.contains("(gizli gezinti)")
        || lower.contains("gizli gezinti")
        || lower.contains("gizli pencere")
        || lower.contains("gizli mod")
        || lower.contains("private browsing")
        || lower.contains("inprivate")
        || lower.ends_with(" gizli")
        || lower.ends_with(" incognito")
        || lower.ends_with("(private)")
}

#[cfg(target_os = "windows")]
fn sample_active_window() -> Option<(String, String)> {
    use std::ffi::c_void;

    #[repr(C)]
    struct LastInputInfo {
        cb_size: u32,
        dw_time: u32,
    }

    #[link(name = "user32")]
    extern "system" {
        fn GetForegroundWindow() -> *mut c_void;
        fn GetWindowTextW(hwnd: *mut c_void, lp_string: *mut u16, n_max_count: i32) -> i32;
        fn GetWindowThreadProcessId(hwnd: *mut c_void, lpdw_process_id: *mut u32) -> u32;
        fn GetLastInputInfo(plii: *mut LastInputInfo) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetTickCount() -> u32;
        fn OpenProcess(dw_desired_access: u32, b_inherit_handle: i32, dw_process_id: u32) -> *mut c_void;
        fn CloseHandle(h_object: *mut c_void) -> i32;
        fn QueryFullProcessImageNameW(
            h_process: *mut c_void,
            dw_flags: u32,
            lp_exe_name: *mut u16,
            lpdw_size: *mut u32,
        ) -> i32;
    }

    const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;
    const IDLE_THRESHOLD_MS: u32 = 180_000; // 3 minutes idle threshold

    unsafe {
        let mut lii = LastInputInfo {
            cb_size: std::mem::size_of::<LastInputInfo>() as u32,
            dw_time: 0,
        };
        if GetLastInputInfo(&mut lii) != 0 {
            let now_ticks = GetTickCount();
            let idle_ms = now_ticks.wrapping_sub(lii.dw_time);
            if idle_ms > IDLE_THRESHOLD_MS {
                return None;
            }
        }

        let hwnd = GetForegroundWindow();
        if hwnd.is_null() {
            return None;
        }

        let mut title_buf = vec![0u16; 512];
        let title_len = GetWindowTextW(hwnd, title_buf.as_mut_ptr(), title_buf.len() as i32);
        let title = if title_len > 0 {
            String::from_utf16_lossy(&title_buf[..title_len as usize])
                .trim()
                .to_string()
        } else {
            String::new()
        };

        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 {
            return None;
        }

        let h_proc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if h_proc.is_null() {
            return None;
        }

        let mut path_buf = vec![0u16; 512];
        let mut size = path_buf.len() as u32;
        let ok = QueryFullProcessImageNameW(h_proc, 0, path_buf.as_mut_ptr(), &mut size);
        CloseHandle(h_proc);

        if ok == 0 || size == 0 {
            return None;
        }

        let full_path = String::from_utf16_lossy(&path_buf[..size as usize]);
        let exe_name = PathBuf::from(&full_path)
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "unknown.exe".to_string());

        Some((exe_name, title))
    }
}

#[cfg(not(target_os = "windows"))]
fn sample_active_window() -> Option<(String, String)> {
    None
}

pub fn start_activity_tracker(app: AppHandle) {
    std::thread::spawn(move || {
        const POLL_SECS: u64 = 5;
        let mut ticks_since_flush: u64 = 0;

        loop {
            std::thread::sleep(Duration::from_secs(POLL_SECS));

            let Some((exe_name, title)) = sample_active_window() else {
                continue;
            };

            if is_private_browser_window(&exe_name, &title) {
                continue;
            }

            let now = Local::now();
            let today = now.format("%Y-%m-%d").to_string();
            let hour = (now.hour() as usize).min(23);
            let display_name = prettify_app_name(&exe_name);
            let clean_title = if title.is_empty() {
                display_name.clone()
            } else {
                title
            };

            {
                let mut cache_guard = day_cache().lock().unwrap();
                let need_load = cache_guard
                    .as_ref()
                    .map(|l| l.date != today)
                    .unwrap_or(true);

                if need_load {
                    if let Some(ref prev) = *cache_guard {
                        let _lock = activity_io_lock().lock().unwrap();
                        save_day_log(&app, prev);
                    }
                    let _lock = activity_io_lock().lock().unwrap();
                    *cache_guard = Some(load_day_log(&app, &today));
                }

                if let Some(ref mut log) = *cache_guard {
                    log.total_active_seconds += POLL_SECS;
                    log.hourly_seconds[hour] += POLL_SECS;

                    let app_key = exe_name.to_lowercase();
                    log.apps
                        .entry(app_key)
                        .and_modify(|entry| {
                            entry.seconds += POLL_SECS;
                            entry.last_title = clean_title.clone();
                        })
                        .or_insert_with(|| AppUsageEntry {
                            app_name: exe_name.clone(),
                            display_name: display_name.clone(),
                            seconds: POLL_SECS,
                            last_title: clean_title.clone(),
                        });

                    let win_key = format!("{}||{}", display_name, clean_title);
                    log.windows
                        .entry(win_key)
                        .and_modify(|entry| {
                            entry.seconds += POLL_SECS;
                        })
                        .or_insert_with(|| WindowUsageEntry {
                            app_name: display_name,
                            title: clean_title,
                            seconds: POLL_SECS,
                        });
                }

                ticks_since_flush += 1;
                if ticks_since_flush >= 6 {
                    // Flush every 30 seconds
                    ticks_since_flush = 0;
                    if let Some(ref log) = *cache_guard {
                        let _lock = activity_io_lock().lock().unwrap();
                        save_day_log(&app, log);
                    }
                    let _ = app.emit("dali://activity-updated", ());
                }
            }
        }
    });
}

#[tauri::command]
pub fn get_activity_summary(app: AppHandle, date: String) -> DailyActivitySummary {
    let today = Local::now().format("%Y-%m-%d").to_string();
    if date == today {
        let mut cache_guard = day_cache().lock().unwrap();
        if let Some(ref log) = *cache_guard {
            if log.date == today {
                return log.to_summary();
            }
        }
        let _lock = activity_io_lock().lock().unwrap();
        let loaded = load_day_log(&app, &today);
        let summary = loaded.to_summary();
        *cache_guard = Some(loaded);
        return summary;
    }

    let _lock = activity_io_lock().lock().unwrap();
    load_day_log(&app, &date).to_summary()
}

#[tauri::command]
pub fn get_activity_dates(app: AppHandle) -> Vec<String> {
    let Ok(dir) = activity_dir(&app) else {
        return Vec::new();
    };
    let Ok(entries) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut dates: Vec<String> = entries
        .filter_map(|e| e.ok())
        .filter_map(|e| {
            e.path()
                .file_stem()
                .map(|s| s.to_string_lossy().to_string())
        })
        .collect();
    dates.sort_by(|a, b| b.cmp(a));
    dates
}

#[tauri::command]
pub fn clear_activity_day(app: AppHandle, date: String) -> Result<(), String> {
    let today = Local::now().format("%Y-%m-%d").to_string();
    if date == today {
        let mut cache_guard = day_cache().lock().unwrap();
        *cache_guard = Some(DailyActivityLog::new(today.clone()));
    }
    let _lock = activity_io_lock().lock().unwrap();
    let dir = activity_dir(&app)?;
    let file = dir.join(format!("{}.json", date));
    if file.exists() {
        std::fs::remove_file(file).map_err(|e| e.to_string())?;
    }
    let _ = app.emit("dali://activity-updated", ());
    Ok(())
}
