mod db;

use db::{DbFullState, DbState, MigrationPayload, SnapshotInfo, TaskMutation, TaskRecord};
use std::sync::Mutex;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, LogicalSize, Manager, Size, State, Window,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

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
    // Hide window to system tray instead of destroying process
    window.hide().map_err(|e| e.to_string())
}

#[tauri::command]
fn show_window(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window.show().map_err(|e| e.to_string())?;
        window.set_focus().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn enter_widget_mode(window: Window) -> Result<(), String> {
    let _ = window.unmaximize();
    window
        .set_size(Size::Logical(LogicalSize::new(340.0, 500.0)))
        .map_err(|e| e.to_string())?;
    window.set_resizable(true).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn exit_widget_mode(window: Window) -> Result<(), String> {
    window.set_resizable(true).map_err(|e| e.to_string())?;
    window
        .set_size(Size::Logical(LogicalSize::new(1000.0, 720.0)))
        .map_err(|e| e.to_string())?;
    window.center().map_err(|e| e.to_string())?;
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

#[tauri::command]
fn update_tray_status(app: AppHandle, pending_count: usize, completed_count: usize) -> Result<(), String> {
    if let Some(tray) = app.tray_by_id("main_tray") {
        let tooltip = if pending_count == 0 {
            "Dali — Harika! Tüm görevler tamamlandı ✨".to_string()
        } else {
            format!("Dali — {} bekleyen, {} tamamlanan görev", pending_count, completed_count)
        };
        let _ = tray.set_tooltip(Some(tooltip));
    }
    Ok(())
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
    let _ = app.emit("dali://data-changed", "tasks");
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
        let _ = app.emit("dali://data-changed", "all");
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
    let _ = app.emit("dali://data-changed", "all");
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
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_always_on_top(true);
                            let _ = window.set_focus();
                            let _ = window.set_always_on_top(false);
                            let shortcut_str = shortcut.to_string().to_lowercase();
                            if shortcut_str.contains("space") {
                                let _ = window.emit("trigger-quick-capture", ());
                            }
                        }
                    }
                })
                .build(),
        )
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            let db_path = data_dir.join("dali.db");
            let snapshots_dir = data_dir.join("snapshots");
            let conn = db::init_connection(&db_path).map_err(|e| {
                std::io::Error::new(std::io::ErrorKind::Other, format!("SQLite başlatılamadı: {}", e))
            })?;
            let _ = db::create_snapshot(&conn, &snapshots_dir, false);
            app.manage(DbState {
                conn: Mutex::new(conn),
                snapshots_dir,
            });

            // Global kısayolları güvenle kaydet
            let _ = app.global_shortcut().register("Ctrl+Space");
            let _ = app.global_shortcut().register("CommandOrControl+Space");
            // Sistem tepsisi menüsü oluştur
            let quick_add_item = MenuItem::with_id(app, "quick_add", "⚡ Hızlı Görev Ekle (Ctrl+Space)", true, None::<&str>)?;
            let show_item = MenuItem::with_id(app, "show", "Dali'yi Aç", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Çıkış", true, None::<&str>)?;
            let tray_menu = Menu::with_items(app, &[&quick_add_item, &show_item, &quit_item])?;

            // Sistem tepsisi ikonu oluştur
            let tray_icon = tauri::include_image!("icons/128x128.png");
            let _tray = TrayIconBuilder::with_id("main_tray")
                .icon(tray_icon)
                .menu(&tray_menu)
                .tooltip("Dali — Bugüne yer aç")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "quick_add" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                            let _ = window.emit("trigger-quick-capture", ());
                        }
                    }
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                })
                .build(app)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            minimize_window,
            toggle_maximize,
            close_window,
            show_window,
            enter_widget_mode,
            exit_widget_mode,
            set_widget_size,
            set_always_on_top,
            enter_capture_overlay,
            exit_capture_overlay,
            update_tray_status,
            db_get_state,
            db_save_collection,
            db_mutate_task,
            db_migrate_legacy_json,
            db_create_snapshot,
            db_list_snapshots,
            db_restore_snapshot,
            autostart_set,
            autostart_is_enabled,
            exit_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running dali application");
}
