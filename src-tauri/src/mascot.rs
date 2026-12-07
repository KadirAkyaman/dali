use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};
use serde::Serialize;
use tauri::{
    window::Color, AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, Size, WebviewUrl,
    WebviewWindowBuilder, WindowEvent,
};

pub const MASCOT_WINDOW_LABEL: &str = "mascot";
pub const MASCOT_LOGICAL_WIDTH: f64 = 220.0;
pub const MASCOT_LOGICAL_HEIGHT: f64 = 270.0;
const MASCOT_FOOT_OFFSET: f64 = 24.0;
const MAX_THROW_SPEED: f64 = 1750.0;

static MASCOT_CREATING: AtomicBool = AtomicBool::new(false);
static MASCOT_DRAGGING: AtomicBool = AtomicBool::new(false);

struct CreatingGuard;
impl Drop for CreatingGuard {
    fn drop(&mut self) {
        MASCOT_CREATING.store(false, Ordering::SeqCst);
    }
}

struct DraggingGuard;
impl Drop for DraggingGuard {
    fn drop(&mut self) {
        MASCOT_DRAGGING.store(false, Ordering::SeqCst);
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct MascotEnv {
    pub work_left: f64,
    pub work_top: f64,
    pub work_right: f64,
    pub work_bottom: f64,
    pub cursor_x: f64,
    pub cursor_y: f64,
    pub idle_ms: u64,
    pub scale_factor: f64,
    pub win_x: f64,
    pub win_y: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct MascotDragResult {
    pub moved: bool,
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
}

#[cfg(target_os = "windows")]
mod win32 {
    use std::ffi::c_void;

    #[repr(C)]
    #[derive(Default, Clone, Copy)]
    pub struct Rect {
        pub left: i32,
        pub top: i32,
        pub right: i32,
        pub bottom: i32,
    }

    #[repr(C)]
    #[derive(Default, Clone, Copy)]
    pub struct Point {
        pub x: i32,
        pub y: i32,
    }

    #[repr(C)]
    pub struct LastInputInfo {
        pub cb_size: u32,
        pub dw_time: u32,
    }

    pub const SPI_GETWORKAREA: u32 = 0x0030;
    pub const SWP_NOSIZE: u32 = 0x0001;
    pub const SWP_NOZORDER: u32 = 0x0004;
    pub const SWP_NOACTIVATE: u32 = 0x0010;
    pub const SWP_ASYNCWINDOWPOS: u32 = 0x4000;
    pub const VK_LBUTTON: i32 = 0x01;

    #[link(name = "user32")]
    extern "system" {
        pub fn SystemParametersInfoW(
            ui_action: u32,
            ui_param: u32,
            pv_param: *mut Rect,
            f_win_ini: u32,
        ) -> i32;
        pub fn GetCursorPos(lp_point: *mut Point) -> i32;
        pub fn GetLastInputInfo(plii: *mut LastInputInfo) -> i32;
        pub fn GetWindowRect(hwnd: *mut c_void, lp_rect: *mut Rect) -> i32;
        pub fn SetWindowPos(
            hwnd: *mut c_void,
            hwnd_insert_after: *mut c_void,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            u_flags: u32,
        ) -> i32;
        pub fn GetAsyncKeyState(v_key: i32) -> i16;
    }

    #[link(name = "kernel32")]
    extern "system" {
        pub fn GetTickCount() -> u32;
    }

    pub fn query_env() -> (i32, i32, i32, i32, i32, i32, u64) {
        unsafe {
            let mut rect = Rect::default();
            if SystemParametersInfoW(SPI_GETWORKAREA, 0, &mut rect, 0) == 0 {
                rect = Rect {
                    left: 0,
                    top: 0,
                    right: 1920,
                    bottom: 1040,
                };
            }

            let mut pt = Point::default();
            let _ = GetCursorPos(&mut pt);

            let mut lii = LastInputInfo {
                cb_size: std::mem::size_of::<LastInputInfo>() as u32,
                dw_time: 0,
            };
            let idle_ms = if GetLastInputInfo(&mut lii) != 0 {
                GetTickCount().wrapping_sub(lii.dw_time) as u64
            } else {
                0
            };

            (rect.left, rect.top, rect.right, rect.bottom, pt.x, pt.y, idle_ms)
        }
    }

    pub fn move_hwnd_fast(hwnd_raw: isize, px: i32, py: i32) {
        if hwnd_raw == 0 {
            return;
        }
        unsafe {
            let _ = SetWindowPos(
                hwnd_raw as *mut c_void,
                std::ptr::null_mut(),
                px,
                py,
                0,
                0,
                SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS,
            );
        }
    }

    pub fn get_window_pos(hwnd_raw: isize) -> Option<(i32, i32)> {
        if hwnd_raw == 0 {
            return None;
        }
        unsafe {
            let mut rect = Rect::default();
            if GetWindowRect(hwnd_raw as *mut c_void, &mut rect) != 0 {
                Some((rect.left, rect.top))
            } else {
                None
            }
        }
    }

    pub fn get_cursor_pos() -> (i32, i32) {
        unsafe {
            let mut pt = Point::default();
            let _ = GetCursorPos(&mut pt);
            (pt.x, pt.y)
        }
    }

    pub fn is_left_button_down() -> bool {
        unsafe { (GetAsyncKeyState(VK_LBUTTON) as u16 & 0x8000) != 0 }
    }
}

#[cfg(not(target_os = "windows"))]
fn query_win32_env() -> (i32, i32, i32, i32, i32, i32, u64) {
    (0, 0, 1920, 1040, 960, 540, 0)
}

#[cfg(target_os = "windows")]
fn query_win32_env() -> (i32, i32, i32, i32, i32, i32, u64) {
    win32::query_env()
}

#[tauri::command]
pub async fn get_mascot_env(app: AppHandle) -> MascotEnv {
    let (wl, wt, wr, wb, cx, cy, idle_ms) = query_win32_env();
    let (scale_factor, win_x, win_y) = if let Some(win) = app.get_webview_window(MASCOT_WINDOW_LABEL) {
        let scale = win.scale_factor().unwrap_or(1.0);
        #[cfg(target_os = "windows")]
        let pos = win
            .hwnd()
            .ok()
            .and_then(|h| win32::get_window_pos(h.0 as isize))
            .map(|(x, y)| (x as f64 / scale, y as f64 / scale))
            .unwrap_or_else(|| {
                win.outer_position()
                    .map(|p| (p.x as f64 / scale, p.y as f64 / scale))
                    .unwrap_or((
                        (wr as f64 / scale) - MASCOT_LOGICAL_WIDTH - 48.0,
                        (wb as f64 / scale) - MASCOT_LOGICAL_HEIGHT,
                    ))
            });
        #[cfg(not(target_os = "windows"))]
        let pos = win
            .outer_position()
            .map(|p| (p.x as f64 / scale, p.y as f64 / scale))
            .unwrap_or((
                (wr as f64 / scale) - MASCOT_LOGICAL_WIDTH - 48.0,
                (wb as f64 / scale) - MASCOT_LOGICAL_HEIGHT,
            ));
        (scale, pos.0, pos.1)
    } else {
        (
            1.0,
            (wr as f64) - MASCOT_LOGICAL_WIDTH - 48.0,
            (wb as f64) - MASCOT_LOGICAL_HEIGHT,
        )
    };

    MascotEnv {
        work_left: wl as f64 / scale_factor,
        work_top: wt as f64 / scale_factor,
        work_right: wr as f64 / scale_factor,
        work_bottom: wb as f64 / scale_factor,
        cursor_x: cx as f64 / scale_factor,
        cursor_y: cy as f64 / scale_factor,
        idle_ms,
        scale_factor,
        win_x,
        win_y,
    }
}

#[tauri::command]
pub async fn set_mascot_position(app: AppHandle, x: f64, y: f64) -> Result<(), String> {
    if MASCOT_DRAGGING.load(Ordering::SeqCst) {
        return Ok(());
    }
    if let Some(win) = app.get_webview_window(MASCOT_WINDOW_LABEL) {
        let scale = win.scale_factor().unwrap_or(1.0);
        let px = (x * scale).round() as i32;
        let py = (y * scale).round() as i32;

        #[cfg(target_os = "windows")]
        {
            if let Ok(hwnd) = win.hwnd() {
                win32::move_hwnd_fast(hwnd.0 as isize, px, py);
                return Ok(());
            }
        }

        win.set_position(PhysicalPosition::new(px, py))
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Native 125Hz Win32 drag loop — locks window 1:1 to cursor with zero JS/IPC jitter
/// and returns exact release coordinates + throw velocity when mouse button is released.
#[tauri::command]
pub async fn start_mascot_drag(app: AppHandle) -> Result<MascotDragResult, String> {
    if MASCOT_DRAGGING
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Err("Maskot zaten sürükleniyor".to_string());
    }

    let win = match app.get_webview_window(MASCOT_WINDOW_LABEL) {
        Some(w) => w,
        None => {
            MASCOT_DRAGGING.store(false, Ordering::SeqCst);
            return Err("Maskot penceresi bulunamadı".to_string());
        }
    };

    let scale = win.scale_factor().unwrap_or(1.0);

    #[cfg(target_os = "windows")]
    {
        let hwnd_raw = match win.hwnd() {
            Ok(h) => h.0 as isize,
            Err(e) => {
                MASCOT_DRAGGING.store(false, Ordering::SeqCst);
                return Err(e.to_string());
            }
        };

        let app_clone = app.clone();
        let res = tauri::async_runtime::spawn_blocking(move || {
            let _guard = DraggingGuard;

            let (wl, wt, wr, wb, _, _, _) = win32::query_env();
            let (start_cx, start_cy) = win32::get_cursor_pos();
            let (start_wx, start_wy) = win32::get_window_pos(hwnd_raw).unwrap_or((
                (start_cx as f64 - 100.0 * scale).round() as i32,
                (start_cy as f64 - 120.0 * scale).round() as i32,
            ));

            let grab_dx = start_cx - start_wx;
            let grab_dy = start_cy - start_wy;

            let min_px = wl - (24.0 * scale).round() as i32;
            let max_px = (wr - (MASCOT_LOGICAL_WIDTH * scale).round() as i32 + (24.0 * scale).round() as i32).max(min_px);
            let min_py = wt - (20.0 * scale).round() as i32;
            let floor_py = (wb as f64 - (MASCOT_LOGICAL_HEIGHT - MASCOT_FOOT_OFFSET) * scale).round() as i32;
            let max_py = floor_py.max(min_py);

            let mut moved = false;
            let mut last_px = start_wx;
            let mut last_py = start_wy;
            let mut samples: Vec<(f64, f64, Instant)> = Vec::with_capacity(24);
            samples.push((start_wx as f64 / scale, start_wy as f64 / scale, Instant::now()));

            while win32::is_left_button_down() {
                let (cx, cy) = win32::get_cursor_pos();
                if !moved {
                    let dist = (((cx - start_cx) as f64).hypot((cy - start_cy) as f64)) / scale;
                    if dist >= 6.0 {
                        moved = true;
                        let _ = app_clone.emit_to(
                            MASCOT_WINDOW_LABEL,
                            "dali://mascot-drag-start",
                            serde_json::json!({}),
                        );
                    }
                }

                if moved {
                    let target_px = (cx - grab_dx).clamp(min_px, max_px);
                    let target_py = (cy - grab_dy).clamp(min_py, max_py);
                    if target_px != last_px || target_py != last_py {
                        win32::move_hwnd_fast(hwnd_raw, target_px, target_py);
                        last_px = target_px;
                        last_py = target_py;
                    }
                    let now = Instant::now();
                    samples.push((last_px as f64 / scale, last_py as f64 / scale, now));
                    if samples.len() > 20 {
                        samples.remove(0);
                    }
                }

                std::thread::sleep(Duration::from_millis(8));
            }

            let final_x = last_px as f64 / scale;
            let final_y = last_py as f64 / scale;

            let (vx, vy) = if moved && samples.len() >= 2 {
                let last = samples[samples.len() - 1];
                let cutoff = Duration::from_millis(105);
                let first = samples
                    .iter()
                    .find(|s| last.2.saturating_duration_since(s.2) <= cutoff)
                    .copied()
                    .unwrap_or(samples[0]);
                let dt = last.2.saturating_duration_since(first.2).as_secs_f64();
                if dt > 0.008 {
                    let raw_vx = ((last.0 - first.0) / dt).clamp(-MAX_THROW_SPEED, MAX_THROW_SPEED);
                    let raw_vy = ((last.1 - first.1) / dt).clamp(-MAX_THROW_SPEED, MAX_THROW_SPEED);
                    (raw_vx, raw_vy)
                } else {
                    (0.0, 0.0)
                }
            } else {
                (0.0, 0.0)
            };

            MascotDragResult {
                moved,
                x: final_x,
                y: final_y,
                vx,
                vy,
            }
        })
        .await
        .map_err(|e| e.to_string())?;

        return Ok(res);
    }

    #[cfg(not(target_os = "windows"))]
    {
        MASCOT_DRAGGING.store(false, Ordering::SeqCst);
        let pos = win
            .outer_position()
            .map(|p| (p.x as f64 / scale, p.y as f64 / scale))
            .unwrap_or((100.0, 100.0));
        Ok(MascotDragResult {
            moved: false,
            x: pos.0,
            y: pos.1,
            vx: 0.0,
            vy: 0.0,
        })
    }
}

#[tauri::command]
pub async fn show_mascot_window(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(MASCOT_WINDOW_LABEL) {
        let _ = win.set_always_on_top(true);
        let _ = win.show();
        return Ok(());
    }

    if MASCOT_CREATING
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Ok(());
    }
    let _guard = CreatingGuard;

    if let Some(win) = app.get_webview_window(MASCOT_WINDOW_LABEL) {
        let _ = win.set_always_on_top(true);
        let _ = win.show();
        return Ok(());
    }

    let (_, _, wr, wb, _, _, _) = query_win32_env();
    let built = WebviewWindowBuilder::new(
        &app,
        MASCOT_WINDOW_LABEL,
        WebviewUrl::App("index.html?mode=mascot".into()),
    )
    .title("Dali Maskot")
    .inner_size(MASCOT_LOGICAL_WIDTH, MASCOT_LOGICAL_HEIGHT)
    .decorations(false)
    .transparent(true)
    .background_color(Color(0, 0, 0, 0))
    .shadow(false)
    .resizable(false)
    .skip_taskbar(true)
    .always_on_top(true)
    .focused(false)
    .visible(false)
    .build()
    .map_err(|e| format!("Maskot penceresi oluşturulamadı: {}", e))?;

    let win_for_events = built.clone();
    built.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = win_for_events.hide();
        }
    });

    let scale = built.scale_factor().unwrap_or(1.0);
    let _ = built.set_size(Size::Logical(LogicalSize::new(
        MASCOT_LOGICAL_WIDTH,
        MASCOT_LOGICAL_HEIGHT,
    )));
    let start_x = ((wr as f64) - (MASCOT_LOGICAL_WIDTH * scale) - (42.0 * scale)).max(0.0) as i32;
    let start_y = ((wb as f64) - (MASCOT_LOGICAL_HEIGHT * scale) + (MASCOT_FOOT_OFFSET * scale)).max(0.0) as i32;
    let _ = built.set_position(PhysicalPosition::new(start_x, start_y));
    let _ = built.show();
    Ok(())
}

#[tauri::command]
pub async fn hide_mascot_window(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(MASCOT_WINDOW_LABEL) {
        let _ = win.hide();
    }
    Ok(())
}

#[tauri::command]
pub async fn set_mascot_ignore_cursor(app: AppHandle, ignore: bool) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(MASCOT_WINDOW_LABEL) {
        let _ = win.set_ignore_cursor_events(ignore);
    }
    Ok(())
}

#[tauri::command]
pub async fn notify_mascot_hidden_by_user(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window(MASCOT_WINDOW_LABEL) {
        let _ = win.hide();
    }
    let _ = app.emit_to("main", "dali://mascot-hidden-by-user", serde_json::json!({}));
    Ok(())
}

#[tauri::command]
pub async fn emit_mascot_event(
    app: AppHandle,
    event_type: String,
    payload: Option<String>,
) -> Result<(), String> {
    let data = serde_json::json!({
        "type": event_type,
        "payload": payload,
    });
    let _ = app.emit_to(MASCOT_WINDOW_LABEL, "dali://mascot-event", data);
    Ok(())
}

#[tauri::command]
pub async fn emit_mascot_config(
    app: AppHandle,
    roam: bool,
    bubbles: bool,
    scale: Option<f64>,
    outfit: Option<String>,
) -> Result<(), String> {
    let data = serde_json::json!({
        "roam": roam,
        "bubbles": bubbles,
        "scale": scale.unwrap_or(0.85),
        "outfit": outfit.unwrap_or_else(|| "artist".to_string()),
    });
    let _ = app.emit_to(MASCOT_WINDOW_LABEL, "dali://mascot-config", data);
    Ok(())
}
