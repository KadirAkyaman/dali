mod activity_tracker;
mod ai_storage;
mod clipboard_capture;
mod db;
mod mascot;
mod workspace_launcher;
mod media;
mod pdf_ocr;

use chrono::{Local, Timelike};
use db::{DbFullState, DbState, MigrationPayload, SnapshotInfo, TaskMutation, TaskRecord};
use rusqlite::Connection;
use std::collections::HashMap;
use std::collections::HashSet;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    window::{Color, Effect, EffectState, EffectsBuilder},
    AppHandle, Emitter, LogicalSize, Manager, Size, State, WebviewUrl, WebviewWindowBuilder,
    Window, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_notification::NotificationExt;

struct PinLockState(Mutex<bool>);
struct ActiveShortcutState(Mutex<(String, bool)>);
struct AiChatCancellationState(Mutex<HashMap<String, Arc<tokio::sync::Notify>>>);

struct AiChatCancelGuard {
    app: AppHandle,
    request_id: String,
}

impl Drop for AiChatCancelGuard {
    fn drop(&mut self) {
        if let Some(state) = self.app.try_state::<AiChatCancellationState>() {
            if let Ok(mut requests) = state.0.lock() {
                requests.remove(&self.request_id);
            }
        }
    }
}

#[tauri::command]
fn ai_cancel_chat(app: AppHandle, request_id: String) {
    if let Some(state) = app.try_state::<AiChatCancellationState>() {
        if let Ok(requests) = state.0.lock() {
            if let Some(notify) = requests.get(&request_id) {
                notify.notify_one();
            }
        }
    }
}

fn is_pin_locked(app: &AppHandle) -> bool {
    app.try_state::<PinLockState>()
        .and_then(|s| s.0.lock().ok().map(|v| *v))
        .unwrap_or(false)
}

fn apply_window_icon(win: &tauri::WebviewWindow) {
    if let Err(error) = win.set_icon(tauri::include_image!("icons/64x64.png")) {
        eprintln!("Dali pencere ikonu uygulanamadı: {error}");
    }
}

fn hide_capture_window(app: &AppHandle) {
    if let Some(qc) = app.get_webview_window("quick-capture") {
        let _ = qc.hide();
    }
}

fn focus_main_window(app: &AppHandle) {
    hide_capture_window(app);
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

#[tauri::command]
fn set_pin_locked(app: AppHandle, locked: bool) -> Result<(), String> {
    if let Some(state) = app.try_state::<PinLockState>() {
        if let Ok(mut guard) = state.0.lock() {
            *guard = locked;
        }
    }
    if locked {
        if let Some(win) = app.get_webview_window("widget") {
            let _ = win.close();
        }
        if let Some(win) = app.get_webview_window("quick-capture") {
            let _ = win.close();
        }
    }
    Ok(())
}

#[tauri::command]
fn minimize_window(window: Window) -> Result<(), String> {
    window.minimize().map_err(|e| e.to_string())
}

#[tauri::command]
fn toggle_maximize(window: Window) -> Result<bool, String> {
    let is_max = window.is_maximized().map_err(|e| e.to_string())?;
    if is_max {
        window.unmaximize().map_err(|e| e.to_string())?;
        Ok(false)
    } else {
        window.maximize().map_err(|e| e.to_string())?;
        Ok(true)
    }
}

#[tauri::command]
fn close_window(window: Window) -> Result<(), String> {
    window.hide().map_err(|e| e.to_string())
}

#[tauri::command]
fn show_window(app: AppHandle) -> Result<(), String> {
    hide_capture_window(&app);
    if let Some(window) = app.get_webview_window("main") {
        window.show().map_err(|e| e.to_string())?;
        window.unminimize().map_err(|e| e.to_string())?;
        window.set_focus().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn enter_widget_mode(window: Window) -> Result<(), String> {
    let _ = window.unmaximize();
    let _ = window.set_min_size(Some(Size::Logical(LogicalSize::new(260.0, 105.0))));
    window
        .set_size(Size::Logical(LogicalSize::new(340.0, 520.0)))
        .map_err(|e| e.to_string())?;
    window.set_resizable(true).map_err(|e| e.to_string())?;
    let _ = window.set_always_on_top(true);
    if let Ok(Some(monitor)) = window.current_monitor() {
        let area = monitor.work_area();
        let scale = monitor.scale_factor();
        let w_phys = (340.0 * scale) as i32;
        let pad_phys = (24.0 * scale) as i32;
        let target_x = area.position.x + area.size.width as i32 - w_phys - pad_phys;
        let target_y = area.position.y + pad_phys;
        let _ = window.set_position(tauri::Position::Physical(tauri::PhysicalPosition::new(
            target_x.max(area.position.x),
            target_y,
        )));
    }
    let _ = window.set_focus();
    Ok(())
}

#[tauri::command]
fn exit_widget_mode(window: Window) -> Result<(), String> {
    let _ = window.set_always_on_top(false);
    let _ = window.set_min_size(Some(Size::Logical(LogicalSize::new(900.0, 600.0))));
    window.set_resizable(true).map_err(|e| e.to_string())?;
    window
        .set_size(Size::Logical(LogicalSize::new(1080.0, 760.0)))
        .map_err(|e| e.to_string())?;
    window.center().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn open_widget_window(app: AppHandle) -> Result<(), String> {
    if is_pin_locked(&app) {
        focus_main_window(&app);
        return Err("Uygulama PIN ile kilitli. Önce kilidi açın.".to_string());
    }
    if let Some(win) = app.get_webview_window("widget") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_always_on_top(true);
        let _ = win.set_focus();
        return Ok(());
    }

    let win = WebviewWindowBuilder::new(
        &app,
        "widget",
        WebviewUrl::App("index.html?mode=widget".into()),
    )
    .title("Dali Mini Widget")
    .inner_size(340.0, 520.0)
    .center()
    .decorations(false)
    .transparent(true)
    .background_color(Color(0, 0, 0, 0))
    .shadow(false)
    .resizable(true)
    .always_on_top(true)
    .visible(true)
    .focused(true)
    .build()
    .map_err(|e| e.to_string())?;

    let win_for_events = win.clone();
    win.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = win_for_events.hide();
        }
    });
    let _ = win.show();
    let _ = win.set_always_on_top(true);
    let _ = win.set_focus();
    Ok(())
}

#[tauri::command]
fn close_widget_window(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("widget") {
        win.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn show_or_create_clipboard_window(app: &AppHandle) -> Result<(), String> {
    if is_pin_locked(app) {
        focus_main_window(app);
        return Err("Uygulama PIN ile kilitli. Önce kilidi açın.".to_string());
    }

    if let Some(win) = app.get_webview_window("clipboard") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_always_on_top(true);
        let _ = win.set_focus();
        let _ = win.emit("dali://clipboard-opened", ());
        return Ok(());
    }

    let win = WebviewWindowBuilder::new(
        app,
        "clipboard",
        WebviewUrl::App("index.html?mode=clipboard".into()),
    )
    .title("Dali Pano Geçmişi")
    .inner_size(760.0, 580.0)
    .center()
    .decorations(false)
    .transparent(true)
    .background_color(Color(0, 0, 0, 0))
    .shadow(false)
    .resizable(true)
    .always_on_top(true)
    .skip_taskbar(true)
    .visible(true)
    .focused(true)
    .build()
    .map_err(|e| e.to_string())?;

    let win_for_events = win.clone();
    win.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = win_for_events.hide();
        }
    });
    let _ = win.show();
    let _ = win.set_focus();
    Ok(())
}

#[tauri::command]
async fn open_clipboard_window(app: AppHandle) -> Result<(), String> {
    show_or_create_clipboard_window(&app)
}

#[tauri::command]
fn close_clipboard_window(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("clipboard") {
        let _ = win.hide();
    }
    Ok(())
}

fn show_or_create_screen_capture_window(app: &AppHandle) -> Result<(), String> {
    if is_pin_locked(app) {
        focus_main_window(app);
        return Err("Uygulama PIN ile kilitli. Önce kilidi açın.".to_string());
    }

    if let Some(existing) = app.get_webview_window("screen-capture") {
        let _ = existing.hide();
        std::thread::sleep(Duration::from_millis(120));
    }

    let pending = clipboard_capture::capture_screen_into_pending()?;

    let monitor = app
        .get_webview_window("main")
        .and_then(|w| w.current_monitor().ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());

    let apply_fullscreen = |win: &tauri::WebviewWindow| {
        if let Some(ref m) = monitor {
            let _ = win.set_position(tauri::Position::Physical(*m.position()));
            let _ = win.set_size(tauri::Size::Physical(*m.size()));
        }
    };

    if let Some(win) = app.get_webview_window("screen-capture") {
        apply_fullscreen(&win);
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_always_on_top(true);
        let _ = win.set_focus();
        let _ = win.emit("dali://screen-captured", &pending);
        return Ok(());
    }

    let win = WebviewWindowBuilder::new(
        app,
        "screen-capture",
        WebviewUrl::App("index.html?mode=screen-capture".into()),
    )
    .title("Dali Ekran Yakalama")
    .decorations(false)
    .transparent(true)
    .background_color(Color(0, 0, 0, 0))
    .shadow(false)
    .resizable(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .visible(false)
    .build()
    .map_err(|e| e.to_string())?;

    let win_for_events = win.clone();
    win.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = win_for_events.hide();
        }
    });

    apply_fullscreen(&win);
    let _ = win.show();
    let _ = win.set_always_on_top(true);
    let _ = win.set_focus();
    let _ = win.emit("dali://screen-captured", &pending);
    Ok(())
}

#[tauri::command]
async fn trigger_screen_capture(app: AppHandle) -> Result<(), String> {
    show_or_create_screen_capture_window(&app)
}

#[tauri::command]
fn close_screen_capture_window(app: AppHandle) -> Result<(), String> {
    clipboard_capture::clear_pending_screen_capture();
    if let Some(win) = app.get_webview_window("screen-capture") {
        let _ = win.hide();
    }
    Ok(())
}

fn show_or_create_capture_window(app: &AppHandle) -> Result<(), String> {
    if is_pin_locked(app) {
        focus_main_window(app);
        return Err("Uygulama PIN ile kilitli. Önce kilidi açın.".to_string());
    }

    let monitor = app
        .get_webview_window("main")
        .and_then(|w| w.current_monitor().ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());

    let apply_fullscreen_blur_geometry = |win: &tauri::WebviewWindow| {
        if let Some(ref m) = monitor {
            let _ = win.set_position(tauri::Position::Physical(*m.position()));
            let _ = win.set_size(tauri::Size::Physical(*m.size()));
        }
        let _ = win.set_effects(
            EffectsBuilder::new()
                .effect(Effect::Acrylic)
                .state(EffectState::Active)
                .color(Color(6, 8, 14, 175))
                .build(),
        );
    };

    if let Some(win) = app.get_webview_window("quick-capture") {
        apply_fullscreen_blur_geometry(&win);
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_always_on_top(true);
        let _ = win.set_focus();
        let _ = win.emit("dali://capture-opened", ());
        return Ok(());
    }

    let built = WebviewWindowBuilder::new(
        app,
        "quick-capture",
        WebviewUrl::App("index.html?mode=capture".into()),
    )
    .title("Dali Hızlı Ekle")
    .decorations(false)
    .transparent(true)
    .background_color(Color(6, 8, 14, 175))
    .shadow(false)
    .resizable(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .visible(false)
    .build();

    let win = match built {
        Ok(w) => w,
        Err(_) => {
            focus_main_window(app);
            let _ = app.emit("trigger-quick-capture", ());
            return Ok(());
        }
    };

    let win_for_events = win.clone();
    win.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = win_for_events.hide();
        }
    });

    apply_fullscreen_blur_geometry(&win);
    let _ = win.show();
    let _ = win.set_always_on_top(true);
    let _ = win.set_focus();
    Ok(())
}

#[tauri::command]
async fn open_quick_capture_window(app: AppHandle) -> Result<(), String> {
    show_or_create_capture_window(&app)
}

#[tauri::command]
fn close_quick_capture_window(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("quick-capture") {
        let _ = win.hide();
    }
    Ok(())
}

#[tauri::command]
fn set_widget_size(window: Window, width: f64, height: f64) -> Result<(), String> {
    window
        .set_size(Size::Logical(LogicalSize::new(width, height)))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn set_always_on_top(window: Window, always_on_top: bool) -> Result<(), String> {
    window
        .set_always_on_top(always_on_top)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn enter_capture_overlay(window: Window) -> Result<bool, String> {
    let was_max = window.is_maximized().map_err(|e| e.to_string())?;
    window.set_fullscreen(true).map_err(|e| e.to_string())?;
    Ok(was_max)
}

#[tauri::command]
fn exit_capture_overlay(window: Window, was_maximized: bool) -> Result<(), String> {
    window.set_fullscreen(false).map_err(|e| e.to_string())?;
    if was_maximized {
        let _ = window.maximize();
    }
    Ok(())
}

fn build_tray_menu(app: &AppHandle, conn: &Connection) -> Result<Menu<tauri::Wry>, tauri::Error> {
    let quick_add_item =
        MenuItem::with_id(app, "quick_add", "⚡ Hızlı Görev Ekle", true, None::<&str>)?;
    let widget_item = MenuItem::with_id(
        app,
        "toggle_widget",
        "🪟 Mini Widget Penceresi",
        true,
        None::<&str>,
    )?;
    let sep1 = PredefinedMenuItem::separator(app)?;

    let mut pending_items: Vec<MenuItem<tauri::Wry>> = Vec::new();
    let today = Local::now().format("%Y-%m-%d").to_string();
    if let Ok(state) = db::get_full_state(conn) {
        for task in state
            .tasks
            .into_iter()
            .filter(|t| t.scheduled_date.as_deref() == Some(&today) && t.status != "completed")
            .take(5)
        {
            let truncated: String = task.title.chars().take(42).collect();
            let item = MenuItem::with_id(
                app,
                format!("task:{}", task.id),
                format!("○ {}", truncated),
                true,
                None::<&str>,
            )?;
            pending_items.push(item);
        }
    }

    let empty_item = MenuItem::with_id(
        app,
        "empty_today",
        "Bugün bekleyen görev yok ✨",
        false,
        None::<&str>,
    )?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let show_item = MenuItem::with_id(app, "show", "Dali'yi Aç", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "Çıkış", true, None::<&str>)?;

    let mut refs: Vec<&dyn tauri::menu::IsMenuItem<tauri::Wry>> =
        vec![&quick_add_item, &widget_item, &sep1];
    if pending_items.is_empty() {
        refs.push(&empty_item);
    } else {
        for item in &pending_items {
            refs.push(item);
        }
    }
    refs.push(&sep2);
    refs.push(&show_item);
    refs.push(&quit_item);

    Menu::with_items(app, &refs)
}

fn refresh_tray_from_db(app: &AppHandle) {
    let Some(tray) = app.tray_by_id("main_tray") else {
        return;
    };
    let state = app.state::<DbState>();
    let Ok(conn) = state.conn.lock() else {
        return;
    };

    if let Ok(menu) = build_tray_menu(app, &conn) {
        let _ = tray.set_menu(Some(menu));
    }

    let today = Local::now().format("%Y-%m-%d").to_string();
    if let Ok(full) = db::get_full_state(&conn) {
        let today_tasks: Vec<_> = full
            .tasks
            .into_iter()
            .filter(|t| t.scheduled_date.as_deref() == Some(&today))
            .collect();
        let pending = today_tasks
            .iter()
            .filter(|t| t.status != "completed")
            .count();
        let completed = today_tasks
            .iter()
            .filter(|t| t.status == "completed")
            .count();
        let tooltip = if pending == 0 {
            "Dali — Harika! Tüm görevler tamamlandı ✨".to_string()
        } else {
            format!(
                "Dali — {} bekleyen, {} tamamlanan görev",
                pending, completed
            )
        };
        let _ = tray.set_tooltip(Some(tooltip));
    }
}

#[tauri::command]
fn update_tray_status(
    app: AppHandle,
    pending_count: usize,
    completed_count: usize,
) -> Result<(), String> {
    if let Some(tray) = app.tray_by_id("main_tray") {
        let tooltip = if pending_count == 0 {
            "Dali — Harika! Tüm görevler tamamlandı ✨".to_string()
        } else {
            format!(
                "Dali — {} bekleyen, {} tamamlanan görev",
                pending_count, completed_count
            )
        };
        let _ = tray.set_tooltip(Some(tooltip));
    }
    refresh_tray_from_db(&app);
    Ok(())
}

#[tauri::command]
fn set_global_capture_shortcut(app: AppHandle, shortcut: String) -> Result<String, String> {
    let target = if shortcut.trim().is_empty() {
        "Ctrl+Space".to_string()
    } else {
        shortcut.trim().to_string()
    };

    let (prev, was_reg) = app
        .try_state::<ActiveShortcutState>()
        .and_then(|s| s.0.lock().ok().map(|v| v.clone()))
        .unwrap_or_else(|| ("Ctrl+Space".to_string(), false));

    if target == prev && was_reg {
        return Ok(target);
    }

    let _ = app.global_shortcut().unregister_all();
    let _ = app.global_shortcut().register("Ctrl+Shift+V");
    let _ = app.global_shortcut().register("Ctrl+P");
    if let Err(e) = app.global_shortcut().register(target.as_str()) {
        let restored = app.global_shortcut().register(prev.as_str()).is_ok();
        if let Some(state) = app.try_state::<ActiveShortcutState>() {
            if let Ok(mut guard) = state.0.lock() {
                *guard = (prev, restored);
            }
        }
        return Err(format!("Kısayol kaydedilemedi ({}): {}", target, e));
    }

    if let Some(state) = app.try_state::<ActiveShortcutState>() {
        if let Ok(mut guard) = state.0.lock() {
            *guard = (target.clone(), true);
        }
    }
    Ok(target)
}

#[tauri::command]
fn get_global_shortcut_status(app: AppHandle) -> serde_json::Value {
    let (shortcut, registered) = app
        .try_state::<ActiveShortcutState>()
        .and_then(|s| s.0.lock().ok().map(|v| v.clone()))
        .unwrap_or_else(|| ("Ctrl+Space".to_string(), false));
    serde_json::json!({
        "shortcut": shortcut,
        "registered": registered,
    })
}

#[tauri::command]
fn send_desktop_notification(app: AppHandle, title: String, body: String) -> Result<(), String> {
    app.notification()
        .builder()
        .title(&title)
        .body(&body)
        .show()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn db_get_state(state: State<'_, DbState>) -> Result<DbFullState, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    db::get_full_state(&conn)
}

#[tauri::command]
fn db_save_collection(
    app: AppHandle,
    window: Window,
    state: State<'_, DbState>,
    collection: String,
    payload_json: String,
) -> Result<(), String> {
    {
        let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
        db::save_collection(&mut conn, &collection, &payload_json)?;
    }
    if collection == "tasks" || collection == "dali_tasks" {
        refresh_tray_from_db(&app);
    }
    let _ = app.emit(
        "dali://data-changed",
        serde_json::json!({
            "collection": collection,
            "origin": window.label(),
        }),
    );
    Ok(())
}

#[tauri::command]
fn db_mutate_task(
    app: AppHandle,
    state: State<'_, DbState>,
    mutation: TaskMutation,
) -> Result<TaskRecord, String> {
    let record = {
        let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
        db::mutate_task(&mut conn, mutation)?
    };
    refresh_tray_from_db(&app);
    let _ = app.emit(
        "dali://data-changed",
        serde_json::json!({
            "collection": "tasks",
            "origin": "rust",
        }),
    );
    Ok(record)
}

#[tauri::command]
fn db_migrate_legacy_json(
    app: AppHandle,
    state: State<'_, DbState>,
    payload: MigrationPayload,
) -> Result<bool, String> {
    let migrated = {
        let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
        db::migrate_legacy_json(&mut conn, &payload)?
    };
    if migrated {
        refresh_tray_from_db(&app);
        let _ = app.emit(
            "dali://data-changed",
            serde_json::json!({
                "collection": "all",
                "origin": "migration",
            }),
        );
    }
    Ok(migrated)
}

#[tauri::command]
fn db_create_snapshot(state: State<'_, DbState>) -> Result<Option<SnapshotInfo>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    db::create_snapshot(&conn, &state.snapshots_dir, true)
}

#[tauri::command]
fn db_list_snapshots(state: State<'_, DbState>) -> Result<Vec<SnapshotInfo>, String> {
    db::list_snapshots(&state.snapshots_dir)
}

#[tauri::command]
fn db_restore_snapshot(
    app: AppHandle,
    state: State<'_, DbState>,
    filename: String,
) -> Result<DbFullState, String> {
    let restored = {
        let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
        db::restore_snapshot(&mut conn, &state.snapshots_dir, &filename)?
    };
    refresh_tray_from_db(&app);
    let _ = app.emit(
        "dali://data-changed",
        serde_json::json!({
            "collection": "all",
            "origin": "snapshot",
        }),
    );
    Ok(restored)
}

#[tauri::command]
fn autostart_set(app: AppHandle, enabled: bool) -> Result<bool, String> {
    let manager = app.autolaunch();
    if enabled {
        manager.enable().map_err(|e| e.to_string())?;
    } else {
        manager.disable().map_err(|e| e.to_string())?;
    }
    manager.is_enabled().map_err(|e| e.to_string())
}

#[tauri::command]
fn autostart_is_enabled(app: AppHandle) -> Result<bool, String> {
    app.autolaunch().is_enabled().map_err(|e| e.to_string())
}

#[tauri::command]
fn exit_app(app: AppHandle) {
    app.exit(0);
}

fn parse_hhmm_minutes(s: &str) -> Option<u32> {
    let clean = s.split('T').last().unwrap_or(s);
    let mut parts = clean.split(':');
    let h: u32 = parts.next()?.parse().ok()?;
    let m: u32 = parts.next()?.get(0..2)?.parse().ok()?;
    if h > 23 || m > 59 {
        return None;
    }
    Some(h * 60 + m)
}

fn is_in_quiet_hours(settings: &serde_json::Value, now_minutes: u32) -> bool {
    if !settings
        .get("quiet_hours_enabled")
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
    {
        return false;
    }
    let start = settings
        .get("quiet_hours_start")
        .and_then(|v| v.as_str())
        .and_then(parse_hhmm_minutes)
        .unwrap_or(22 * 60);
    let end = settings
        .get("quiet_hours_end")
        .and_then(|v| v.as_str())
        .and_then(parse_hhmm_minutes)
        .unwrap_or(8 * 60);

    if start <= end {
        now_minutes >= start && now_minutes <= end
    } else {
        now_minutes >= start || now_minutes <= end
    }
}

fn spawn_background_reminder_loop(app: AppHandle) {
    std::thread::spawn(move || {
        let mut sent_keys: HashSet<String> = HashSet::new();
        loop {
            std::thread::sleep(Duration::from_secs(20));

            let main_focused = app
                .get_webview_window("main")
                .map(|w| {
                    w.is_visible().unwrap_or(false)
                        && !w.is_minimized().unwrap_or(false)
                        && w.is_focused().unwrap_or(false)
                })
                .unwrap_or(false);
            if main_focused {
                continue;
            }

            let state = app.state::<DbState>();
            let full_opt = {
                if let Ok(conn) = state.conn.lock() {
                    db::get_full_state(&conn).ok()
                } else {
                    None
                }
            };
            let Some(full) = full_opt else {
                continue;
            };
            let Some(settings) = full.settings.as_ref() else {
                continue;
            };
            if !settings
                .get("notifications_enabled")
                .and_then(|v| v.as_bool())
                .unwrap_or(true)
            {
                continue;
            }

            let now = Local::now();
            let now_minutes = now.hour() * 60 + now.minute();
            if is_in_quiet_hours(settings, now_minutes) {
                continue;
            }

            let today = now.format("%Y-%m-%d").to_string();

            for task in full.tasks {
                if task.status == "completed" || task.scheduled_date.as_deref() != Some(&today) {
                    continue;
                }
                let Some(rem) = task.reminder_at.as_deref() else {
                    continue;
                };
                let Some(rem_mins) = parse_hhmm_minutes(rem) else {
                    continue;
                };
                let lead = task.remind_before_minutes.unwrap_or(0).max(0) as u32;
                let trigger_mins = rem_mins.saturating_sub(lead);
                if now_minutes < trigger_mins || (now_minutes - trigger_mins) > 1 {
                    continue;
                }
                let trigger_hhmm = format!("{:02}:{:02}", trigger_mins / 60, trigger_mins % 60);

                let dedup_key = format!("{}_{}_{}", task.id, today, trigger_hhmm);
                if sent_keys.contains(&dedup_key) {
                    continue;
                }
                sent_keys.insert(dedup_key);

                let priority_tag = match task.priority.as_deref() {
                    Some("high") => " · Yüksek Öncelik",
                    Some("medium") => " · Orta Öncelik",
                    _ => "",
                };
                let title = format!("Dali · Saat {}{}", rem, priority_tag);
                let body = if lead > 0 {
                    format!("{} ({} dk kaldı)", task.title, lead)
                } else {
                    task.title.clone()
                };
                let _ = app
                    .notification()
                    .builder()
                    .title(&title)
                    .body(&body)
                    .show();
            }
        }
    });
}

fn validate_ai_endpoint(provider: &str, endpoint: &str) -> Result<String, String> {
    if provider != "ollama" && provider != "openai_compatible" {
        return Err("Desteklenmeyen AI sağlayıcısı.".to_string());
    }
    let endpoint = endpoint.trim().trim_end_matches('/');
    let parsed = url::Url::parse(endpoint)
        .map_err(|_| "Geçersiz AI uç nokta URL adresi.".to_string())?;
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Güvenlik: Uç nokta URL içinde kimlik bilgisi kullanılamaz.".to_string());
    }
    if parsed.query().is_some() || parsed.fragment().is_some() {
        return Err("Güvenlik: AI uç noktasında sorgu parametresi veya fragment kullanılamaz.".to_string());
    }
    let host = parsed.host_str().unwrap_or_default();
    let local_host = host.eq_ignore_ascii_case("localhost")
        || host.trim_start_matches('[').trim_end_matches(']')
            .parse::<std::net::IpAddr>().is_ok_and(|ip| ip.is_loopback());
    let local_http = parsed.scheme() == "http" && local_host;
    if provider == "ollama" && !local_http {
        return Err("Güvenlik: Ollama sohbet verileri yalnızca bu cihazdaki localhost servisine gönderilir.".to_string());
    }
    if !local_http && parsed.scheme() != "https" {
        return Err("Güvenlik: Uzak AI uç noktaları için HTTPS kullanılmalı.".to_string());
    }
    Ok(endpoint.to_string())
}

#[tauri::command]
async fn ai_chat_completion(
    provider: String,
    endpoint: String,
    model: String,
    api_key: Option<String>,
    thinking_enabled: Option<bool>,
    context_window: Option<u32>,
    keep_alive: Option<String>,
    messages: Vec<serde_json::Value>,
) -> Result<String, String> {
    let trimmed_endpoint = validate_ai_endpoint(&provider, &endpoint)?;

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(45))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "AI HTTP istemcisi başlatılamadı.".to_string())?;

    if provider == "ollama" {
        let url = format!("{}/api/chat", trimmed_endpoint);
        let payload = serde_json::json!({
            "model": model,
            "messages": messages,
            "think": thinking_enabled.unwrap_or(true),
            "keep_alive": match keep_alive.as_deref() { Some("0") => "0", Some("30s") => "30s", _ => "2m" },
            "options": {
                "num_ctx": context_window.unwrap_or(8192).clamp(2048, 32768)
            },
            "stream": false
        });
        let resp = client
            .post(&url)
            .json(&payload)
            .send()
            .await
            .map_err(|_| "Ollama bağlantısı başarısız. Yerel servisin çalıştığını kontrol et.".to_string())?
            .error_for_status()
            .map_err(|e| format!("Ollama isteği başarısız (HTTP {}).", e.status().map_or("bilinmiyor".to_string(), |status| status.as_u16().to_string())))?;
        let data: serde_json::Value = resp
            .json()
            .await
            .map_err(|_| "Ollama yanıtı okunamadı; sunucu beklenen biçimde yanıt vermedi.".to_string())?;
        let text = data["message"]["content"]
            .as_str()
            .or_else(|| data["response"].as_str())
            .unwrap_or("")
            .to_string();
        return Ok(text);
    }

    let url = if trimmed_endpoint.ends_with("/v1") {
        format!("{}/chat/completions", trimmed_endpoint)
    } else {
        format!("{}/v1/chat/completions", trimmed_endpoint)
    };
    let payload = serde_json::json!({
        "model": model,
        "messages": messages,
        "temperature": 0.3
    });
    let mut req = client.post(&url).json(&payload);
    if let Some(key) = api_key.as_deref().map(str::trim).filter(|k| !k.is_empty()) {
        req = req.bearer_auth(key);
    }
    let resp = req
        .send()
        .await
        .map_err(|_| "AI sağlayıcısına bağlanılamadı. Uç nokta ve ağ bağlantısını kontrol et.".to_string())?
        .error_for_status()
        .map_err(|e| format!("AI sağlayıcı isteği başarısız (HTTP {}). API ayarlarını kontrol et.", e.status().map_or("bilinmiyor".to_string(), |status| status.as_u16().to_string())))?;
    let data: serde_json::Value = resp
        .json()
        .await
        .map_err(|_| "AI sağlayıcı yanıtı okunamadı; sunucu beklenen biçimde yanıt vermedi.".to_string())?;
    let text = data["choices"][0]["message"]["content"]
        .as_str()
        .unwrap_or("")
        .to_string();
    Ok(text)
}

#[tauri::command]
async fn ai_chat_stream(
    app: AppHandle,
    request_id: String,
    provider: String,
    endpoint: String,
    model: String,
    api_key: Option<String>,
    thinking_enabled: Option<bool>,
    context_window: Option<u32>,
    keep_alive: Option<String>,
    messages: Vec<serde_json::Value>,
) -> Result<(), String> {
    let trimmed_endpoint = validate_ai_endpoint(&provider, &endpoint)?;

    let cancellation = Arc::new(tokio::sync::Notify::new());
    let cancel_state = app
        .try_state::<AiChatCancellationState>()
        .ok_or_else(|| "AI iptal durumu başlatılmadı.".to_string())?;
    cancel_state
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .insert(request_id.clone(), cancellation.clone());
    let _cancel_guard = AiChatCancelGuard {
        app: app.clone(),
        request_id: request_id.clone(),
    };

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(300))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "AI HTTP istemcisi başlatılamadı.".to_string())?;
    let mut buffer = Vec::<u8>::new();

    if provider == "ollama" {
        let response = tokio::select! {
            _ = cancellation.notified() => return Ok(()),
            result = client
            .post(format!("{trimmed_endpoint}/api/chat"))
            .json(&serde_json::json!({
                "model": model,
                "messages": messages,
                "think": thinking_enabled.unwrap_or(true),
                "keep_alive": match keep_alive.as_deref() { Some("0") => "0", Some("30s") => "30s", _ => "2m" },
                "options": { "num_ctx": context_window.unwrap_or(8192).clamp(2048, 32768) },
                "stream": true
            }))
            .send() => result.map_err(|_| "Ollama bağlantısı başarısız. Yerel servisin çalıştığını kontrol et.".to_string())?,
        }
            .error_for_status()
            .map_err(|e| format!("Ollama isteği başarısız (HTTP {}).", e.status().map_or("bilinmiyor".to_string(), |status| status.as_u16().to_string())))?;
        let mut response = response;
        loop {
            let next_chunk = tokio::select! {
                _ = cancellation.notified() => return Ok(()),
                result = response.chunk() => result.map_err(|_| "Ollama yanıt akışı kesildi.".to_string())?,
            };
            let Some(chunk) = next_chunk else { break };
            buffer.extend_from_slice(&chunk);
            while let Some(newline) = buffer.iter().position(|byte| *byte == b'\n') {
                let line: Vec<u8> = buffer.drain(..=newline).collect();
                let Ok(line) = std::str::from_utf8(&line) else {
                    continue;
                };
                let Ok(data) = serde_json::from_str::<serde_json::Value>(line.trim()) else {
                    continue;
                };
                let content = data["message"]["content"].as_str().unwrap_or_default();
                if !content.is_empty() {
                    app.emit(
                        "dali://ai-chat-chunk",
                        serde_json::json!({ "request_id": request_id.clone(), "content": content }),
                    )
                    .map_err(|e| format!("AI yanıtı arayüze aktarılamadı: {e}"))?;
                }
                if data["done"].as_bool() == Some(true) {
                    return Ok(());
                }
            }
        }
    } else {
        let url = if trimmed_endpoint.ends_with("/v1") {
            format!("{trimmed_endpoint}/chat/completions")
        } else {
            format!("{trimmed_endpoint}/v1/chat/completions")
        };
        let mut request = client.post(url).json(&serde_json::json!({
            "model": model,
            "messages": messages,
            "temperature": 0.3,
            "stream": true
        }));
        if let Some(key) = api_key
            .as_deref()
            .map(str::trim)
            .filter(|key| !key.is_empty())
        {
            request = request.bearer_auth(key);
        }
        let response = tokio::select! {
            _ = cancellation.notified() => return Ok(()),
            result = request.send() => result.map_err(|_| "AI sağlayıcısına bağlanılamadı. Uç nokta ve ağ bağlantısını kontrol et.".to_string())?,
        }
            .error_for_status()
            .map_err(|e| format!("AI sağlayıcı isteği başarısız (HTTP {}). API ayarlarını kontrol et.", e.status().map_or("bilinmiyor".to_string(), |status| status.as_u16().to_string())))?;
        let mut response = response;
        loop {
            let next_chunk = tokio::select! {
                _ = cancellation.notified() => return Ok(()),
                result = response.chunk() => result.map_err(|_| "AI sağlayıcı yanıt akışı kesildi.".to_string())?,
            };
            let Some(chunk) = next_chunk else { break };
            buffer.extend_from_slice(&chunk);
            while let Some(newline) = buffer.iter().position(|byte| *byte == b'\n') {
                let line: Vec<u8> = buffer.drain(..=newline).collect();
                let Ok(line) = std::str::from_utf8(&line) else {
                    continue;
                };
                let line = line.trim();
                let Some(data_line) = line.strip_prefix("data:") else {
                    continue;
                };
                let data_line = data_line.trim();
                if data_line == "[DONE]" {
                    return Ok(());
                }
                let Ok(data) = serde_json::from_str::<serde_json::Value>(data_line) else {
                    continue;
                };
                let content = data["choices"][0]["delta"]["content"]
                    .as_str()
                    .unwrap_or_default();
                if !content.is_empty() {
                    app.emit(
                        "dali://ai-chat-chunk",
                        serde_json::json!({ "request_id": request_id.clone(), "content": content }),
                    )
                    .map_err(|e| format!("AI yanıtı arayüze aktarılamadı: {e}"))?;
                }
            }
        }
    }
    Ok(())
}

#[derive(serde::Serialize)]
struct AiOllamaStatus {
    available: bool,
    model_installed: bool,
    embedding_model_installed: bool,
    models: Vec<String>,
    error: Option<String>,
}

#[tauri::command]
async fn ai_ollama_status(
    endpoint: String,
    model: String,
    embedding_model: Option<String>,
) -> AiOllamaStatus {
    let endpoint = endpoint.trim().trim_end_matches('/');
    let parsed = match url::Url::parse(endpoint) {
        Ok(url) => url,
        Err(_) => {
            return AiOllamaStatus {
                available: false,
                model_installed: false,
                embedding_model_installed: false,
                models: Vec::new(),
                error: Some("Ollama adresi geçerli değil.".to_string()),
            }
        }
    };
    let is_loopback = parsed.scheme() == "http"
        && matches!(
            parsed.host_str(),
            Some("localhost") | Some("127.0.0.1") | Some("::1")
        );
    if !is_loopback {
        return AiOllamaStatus {
            available: false,
            model_installed: false,
            embedding_model_installed: false,
            models: Vec::new(),
            error: Some("Yerel Ollama için localhost adresi kullanılmalı.".to_string()),
        };
    }

    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(4))
        .build()
    {
        Ok(client) => client,
        Err(_) => {
            return AiOllamaStatus {
                available: false,
                model_installed: false,
                embedding_model_installed: false,
                models: Vec::new(),
                error: Some("Ollama bağlantı istemcisi başlatılamadı.".to_string()),
            }
        }
    };
    let response = match client.get(format!("{endpoint}/api/tags")).send().await {
        Ok(response) if response.status().is_success() => response,
        _ => {
            return AiOllamaStatus {
                available: false,
                model_installed: false,
                embedding_model_installed: false,
                models: Vec::new(),
                error: Some("Ollama çalışmıyor. Ollama'yı başlatıp tekrar kontrol et.".to_string()),
            }
        }
    };
    let data: serde_json::Value = match response.json().await {
        Ok(data) => data,
        Err(_) => {
            return AiOllamaStatus {
                available: false,
                model_installed: false,
                embedding_model_installed: false,
                models: Vec::new(),
                error: Some("Ollama model listesi okunamadı.".to_string()),
            }
        }
    };
    let mut models: Vec<String> = data["models"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|entry| {
            entry["name"]
                .as_str()
                .or_else(|| entry["model"].as_str())
                .map(str::to_string)
        })
        .collect();
    models.sort();
    let is_installed = |name: &str| {
        models
            .iter()
            .any(|installed| installed == name || installed == &format!("{name}:latest"))
    };
    let model_installed = is_installed(&model);
    let embedding_model_installed = embedding_model
        .as_deref()
        .map(is_installed)
        .unwrap_or(false);
    AiOllamaStatus {
        available: true,
        model_installed,
        embedding_model_installed,
        models,
        error: None,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        if is_pin_locked(app) {
                            focus_main_window(app);
                            return;
                        }
                        let clip_sc: Result<tauri_plugin_global_shortcut::Shortcut, _> =
                            "Ctrl+Shift+V".parse();
                        let cap_sc: Result<tauri_plugin_global_shortcut::Shortcut, _> =
                            "Ctrl+P".parse();

                        if clip_sc.map(|s| s == *shortcut).unwrap_or(false) {
                            if let Some(cw) = app.get_webview_window("clipboard") {
                                if cw.is_visible().unwrap_or(false) {
                                    let _ = cw.hide();
                                    return;
                                }
                            }
                            let handle = app.clone();
                            tauri::async_runtime::spawn(async move {
                                let _ = show_or_create_clipboard_window(&handle);
                            });
                            return;
                        }

                        if cap_sc.map(|s| s == *shortcut).unwrap_or(false) {
                            let handle = app.clone();
                            tauri::async_runtime::spawn(async move {
                                let _ = show_or_create_screen_capture_window(&handle);
                            });
                            return;
                        }

                        if let Some(qc) = app.get_webview_window("quick-capture") {
                            if qc.is_visible().unwrap_or(false) {
                                let _ = qc.hide();
                                return;
                            }
                        }
                        let handle = app.clone();
                        tauri::async_runtime::spawn(async move {
                            let _ = show_or_create_capture_window(&handle);
                        });
                    }
                })
                .build(),
        )
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            let db_path = data_dir.join("dali.db");
            let snapshots_dir = data_dir.join("snapshots");
            let conn = db::init_connection(&db_path).map_err(|e| {
                std::io::Error::new(
                    std::io::ErrorKind::Other,
                    format!("SQLite başlatılamadı: {}", e),
                )
            })?;
            let _ = db::create_snapshot(&conn, &snapshots_dir, false);

            let full_initial = db::get_full_state(&conn).ok();
            let initial_locked = full_initial
                .as_ref()
                .and_then(|s| s.settings.as_ref())
                .map(|v| {
                    let enabled = v
                        .get("pin_lock_enabled")
                        .and_then(|b| b.as_bool())
                        .unwrap_or(false);
                    let has_hash = v
                        .get("pin_hash")
                        .and_then(|h| h.as_str())
                        .map(|s| !s.is_empty())
                        .unwrap_or(false);
                    enabled && has_hash
                })
                .unwrap_or(false);

            let initial_shortcut = full_initial
                .as_ref()
                .and_then(|s| s.settings.as_ref())
                .and_then(|v| {
                    v.get("global_capture_shortcut")
                        .and_then(|sc| sc.as_str().map(|s| s.to_string()))
                })
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| "Ctrl+Space".to_string());

            let tray_menu = build_tray_menu(app.handle(), &conn)?;

            app.manage(DbState {
                conn: Mutex::new(conn),
                snapshots_dir,
            });
            app.manage(PinLockState(Mutex::new(initial_locked)));
            app.manage(AiChatCancellationState(Mutex::new(HashMap::new())));

            let mut active_shortcut = initial_shortcut.clone();
            let mut shortcut_registered = app
                .global_shortcut()
                .register(initial_shortcut.as_str())
                .is_ok();
            if !shortcut_registered && initial_shortcut != "Ctrl+Space" {
                shortcut_registered = app.global_shortcut().register("Ctrl+Space").is_ok();
                if shortcut_registered {
                    active_shortcut = "Ctrl+Space".to_string();
                }
            }
            let _ = app.global_shortcut().register("Ctrl+Shift+V");
            let _ = app.global_shortcut().register("Ctrl+P");
            app.manage(ActiveShortcutState(Mutex::new((
                active_shortcut,
                shortcut_registered,
            ))));

            let tray_icon = tauri::include_image!("icons/128x128@2x.png");
            let _tray = TrayIconBuilder::with_id("main_tray")
                .icon(tray_icon)
                .menu(&tray_menu)
                .tooltip("Dali — Bugüne yer aç")
                .on_menu_event(|app, event| {
                    let id = event.id.as_ref();
                    if id.starts_with("task:") || id == "quick_add" || id == "toggle_widget" {
                        if is_pin_locked(app) {
                            focus_main_window(app);
                            return;
                        }
                    }
                    if let Some(task_id) = id.strip_prefix("task:") {
                        let now_iso = Local::now().to_rfc3339();
                        let updated = {
                            let state = app.state::<DbState>();
                            let res = if let Ok(mut conn) = state.conn.lock() {
                                db::mutate_task(
                                    &mut conn,
                                    TaskMutation::Toggle {
                                        task_id: task_id.to_string(),
                                        now_iso,
                                    },
                                )
                                .is_ok()
                            } else {
                                false
                            };
                            res
                        };
                        if updated {
                            refresh_tray_from_db(app);
                            let _ = app.emit(
                                "dali://data-changed",
                                serde_json::json!({
                                    "collection": "tasks",
                                    "origin": "tray",
                                }),
                            );
                        }
                        return;
                    }

                    match id {
                        "quick_add" => {
                            let handle = app.clone();
                            tauri::async_runtime::spawn(async move {
                                let _ = show_or_create_capture_window(&handle);
                            });
                        }
                        "toggle_widget" => {
                            focus_main_window(app);
                            let _ = app.emit("dali://toggle-widget-mode", ());
                        }
                        "show" => {
                            focus_main_window(app);
                        }
                        "quit" => {
                            app.exit(0);
                        }
                        _ => {}
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        focus_main_window(tray.app_handle());
                    }
                })
                .build(app)?;

            spawn_background_reminder_loop(app.handle().clone());
            clipboard_capture::start_clipboard_watcher(app.handle().clone());
            activity_tracker::start_activity_tracker(app.handle().clone());

            if let Some(main_win) = app.get_webview_window("main") {
                apply_window_icon(&main_win);
                let main_app = app.handle().clone();
                main_win.on_window_event(move |event| {
                    if let WindowEvent::Focused(true) = event {
                        hide_capture_window(&main_app);
                    }
                });
            }

            // Pre-warm quick-capture webview silently in the background so Ctrl+Space is instant
            let warm_app = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(1400));
                let wa = warm_app.clone();
                tauri::async_runtime::spawn(async move {
                    if wa.get_webview_window("quick-capture").is_none() {
                        if let Ok(win) = WebviewWindowBuilder::new(
                            &wa,
                            "quick-capture",
                            WebviewUrl::App("index.html?mode=capture".into()),
                        )
                        .title("Dali Hızlı Ekle")
                        .decorations(false)
                        .transparent(true)
                        .background_color(Color(6, 8, 14, 175))
                        .shadow(false)
                        .resizable(false)
                        .always_on_top(true)
                        .skip_taskbar(true)
                        .visible(false)
                        .build()
                        {
                            let win_for_events = win.clone();
                            win.on_window_event(move |event| {
                                if let WindowEvent::CloseRequested { api, .. } = event {
                                    api.prevent_close();
                                    let _ = win_for_events.hide();
                                }
                            });
                        }
                    }
                });
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            minimize_window,
            toggle_maximize,
            close_window,
            show_window,
            enter_widget_mode,
            exit_widget_mode,
            open_widget_window,
            close_widget_window,
            open_quick_capture_window,
            close_quick_capture_window,
            open_clipboard_window,
            close_clipboard_window,
            trigger_screen_capture,
            close_screen_capture_window,
            clipboard_capture::get_clipboard_history,
            clipboard_capture::get_clipboard_image_data,
            clipboard_capture::copy_text_to_clipboard,
            clipboard_capture::copy_clipboard_entry,
            clipboard_capture::toggle_pin_clipboard_entry,
            clipboard_capture::delete_clipboard_entry,
            clipboard_capture::clear_clipboard_history,
            clipboard_capture::get_pending_screen_capture,
            clipboard_capture::clear_pending_screen_capture,
            clipboard_capture::save_screen_capture,
            clipboard_capture::get_screen_captures,
            clipboard_capture::get_capture_image_data,
            clipboard_capture::update_screen_capture,
            clipboard_capture::delete_screen_capture,
            clipboard_capture::copy_capture_to_clipboard,
            set_widget_size,
            set_always_on_top,
            enter_capture_overlay,
            exit_capture_overlay,
            update_tray_status,
            set_global_capture_shortcut,
            get_global_shortcut_status,
            send_desktop_notification,
            db_get_state,
            db_save_collection,
            db_mutate_task,
            db_migrate_legacy_json,
            db_create_snapshot,
            db_list_snapshots,
            db_restore_snapshot,
            autostart_set,
            autostart_is_enabled,
            set_pin_locked,
            ai_chat_completion,
            ai_chat_stream,
            ai_cancel_chat,
            ai_ollama_status,
            ai_storage::ai_list_conversations,
            ai_storage::ai_search_conversations,
            ai_storage::ai_create_conversation,
            ai_storage::ai_update_conversation_summary,
            ai_storage::ai_rename_conversation,
            ai_storage::ai_delete_conversation,
            ai_storage::ai_list_messages,
            ai_storage::ai_save_message,
            ai_storage::ai_reindex_documents,
            ai_storage::ai_index_stats,
            ai_storage::ai_clear_search_index,
            ai_storage::ai_search_context,
            ai_storage::ai_list_memories,
            ai_storage::ai_save_memory,
            ai_storage::ai_delete_memory,
            ai_storage::ai_index_memory,
            ai_storage::ai_reindex_memories,
            ai_storage::ai_import_backup_state,
            media::check_media_tools,
            media::install_media_tools,
            media::inspect_media_url,
            media::download_media,
            media::open_media_path,
            pdf_ocr::get_pdf_default_dir,
            pdf_ocr::pick_files_dialog,
            pdf_ocr::pick_folder_dialog,
            pdf_ocr::images_to_pdf,
            pdf_ocr::merge_pdfs,
            pdf_ocr::run_windows_ocr,
            pdf_ocr::get_image_file_info,
            pdf_ocr::save_converted_image,
            activity_tracker::get_activity_summary,
            activity_tracker::get_activity_dates,
            activity_tracker::clear_activity_day,
            mascot::get_mascot_env,
            mascot::set_mascot_position,
            mascot::start_mascot_drag,
            mascot::show_mascot_window,
            mascot::hide_mascot_window,
            mascot::set_mascot_ignore_cursor,
            mascot::notify_mascot_hidden_by_user,
            mascot::emit_mascot_event,
            mascot::emit_mascot_config,
            workspace_launcher::list_browser_profiles,
            workspace_launcher::list_installed_apps,
            workspace_launcher::launch_workspace_pack,
            exit_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running dali application");
}
