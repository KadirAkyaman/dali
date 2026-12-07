use std::sync::atomic::{AtomicBool, Ordering};
use serde::Serialize;
use tauri::{
    window::Color, AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, Size, WebviewUrl,
    WebviewWindowBuilder, WindowEvent,
};

pub const MASCOT_WINDOW_LABEL: &str = "mascot";
pub const MASCOT_LOGICAL_WIDTH: f64 = 200.0;
pub const MASCOT_LOGICAL_HEIGHT: f64 = 200.0;

static MASCOT_CREATING: AtomicBool = AtomicBool::new(false);

struct CreatingGuard;
impl Drop for CreatingGuard {
    fn drop(&mut self) {
        MASCOT_CREATING.store(false, Ordering::SeqCst);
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

#[cfg(target_os = "windows")]
fn query_win32_env() -> (i32, i32, i32, i32, i32, i32, u64) {
    #[repr(C)]
    #[derive(Default)]
    struct Rect {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[repr(C)]
    #[derive(Default)]
    struct Point {
        x: i32,
        y: i32,
    }

    #[repr(C)]
    struct LastInputInfo {
        cb_size: u32,
        dw_time: u32,
    }

    #[link(name = "user32")]
    extern "system" {
        fn SystemParametersInfoW(
            ui_action: u32,
            ui_param: u32,
            pv_param: *mut Rect,
            f_win_ini: u32,
        ) -> i32;
        fn GetCursorPos(lp_point: *mut Point) -> i32;
        fn GetLastInputInfo(plii: *mut LastInputInfo) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetTickCount() -> u32;
    }

    const SPI_GETWORKAREA: u32 = 0x0030;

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

#[cfg(not(target_os = "windows"))]
fn query_win32_env() -> (i32, i32, i32, i32, i32, i32, u64) {
    (0, 0, 1920, 1040, 960, 540, 0)
}

#[tauri::command]
pub async fn get_mascot_env(app: AppHandle) -> MascotEnv {
    let (wl, wt, wr, wb, cx, cy, idle_ms) = query_win32_env();
    let (scale_factor, win_x, win_y) = if let Some(win) = app.get_webview_window(MASCOT_WINDOW_LABEL) {
        let scale = win.scale_factor().unwrap_or(1.0);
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
    if let Some(win) = app.get_webview_window(MASCOT_WINDOW_LABEL) {
        let scale = win.scale_factor().unwrap_or(1.0);
        let px = (x * scale).round() as i32;
        let py = (y * scale).round() as i32;
        win.set_position(PhysicalPosition::new(px, py))
            .map_err(|e| e.to_string())?;
    }
    Ok(())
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
    let start_y = ((wb as f64) - (MASCOT_LOGICAL_HEIGHT * scale) + (18.0 * scale)).max(0.0) as i32;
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
) -> Result<(), String> {
    let data = serde_json::json!({
        "roam": roam,
        "bubbles": bubbles,
    });
    let _ = app.emit_to(MASCOT_WINDOW_LABEL, "dali://mascot-config", data);
    Ok(())
}
