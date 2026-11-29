use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use image::{ImageFormat, RgbaImage};
use serde::{Deserialize, Serialize};
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

static LAST_FINGERPRINT: OnceLock<Mutex<u64>> = OnceLock::new();
static PENDING_SCREEN_CAPTURE: OnceLock<Mutex<Option<PendingScreenCapture>>> = OnceLock::new();
static CLIPBOARD_LOCK: OnceLock<Mutex<()>> = OnceLock::new();
static CAPTURE_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

fn last_fp_mutex() -> &'static Mutex<u64> {
    LAST_FINGERPRINT.get_or_init(|| Mutex::new(0))
}

fn pending_capture_mutex() -> &'static Mutex<Option<PendingScreenCapture>> {
    PENDING_SCREEN_CAPTURE.get_or_init(|| Mutex::new(None))
}

fn clipboard_io_lock() -> &'static Mutex<()> {
    CLIPBOARD_LOCK.get_or_init(|| Mutex::new(()))
}

fn capture_io_lock() -> &'static Mutex<()> {
    CAPTURE_LOCK.get_or_init(|| Mutex::new(()))
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ClipboardEntry {
    pub id: String,
    pub kind: String, // "text" | "image"
    pub text: Option<String>,
    pub preview: String,
    pub char_count: usize,
    pub line_count: usize,
    pub image_path: Option<String>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub pinned: bool,
    pub created_at: String,
}

#[derive(Debug, Serialize, Clone)]
pub struct PendingScreenCapture {
    pub data_url: String,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ScreenCaptureItem {
    pub id: String,
    pub title: String,
    pub notes: String,
    pub project_id: Option<String>,
    pub section: String,
    pub image_path: String,
    pub width: u32,
    pub height: u32,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
pub struct SaveScreenCaptureRequest {
    pub title: String,
    pub notes: String,
    pub project_id: Option<String>,
    pub section: String,
    pub image_base64: String,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Deserialize)]
pub struct UpdateScreenCaptureRequest {
    pub id: String,
    pub title: String,
    pub notes: String,
    pub project_id: Option<String>,
    pub section: String,
}

fn clipboard_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("clipboard");
    std::fs::create_dir_all(dir.join("images")).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn captures_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("captures");
    std::fs::create_dir_all(dir.join("images")).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn hash_bytes(tag: u8, bytes: &[u8]) -> u64 {
    let mut hasher = DefaultHasher::new();
    tag.hash(&mut hasher);
    bytes.len().hash(&mut hasher);
    if bytes.len() <= 4096 {
        bytes.hash(&mut hasher);
    } else {
        bytes[..2048].hash(&mut hasher);
        bytes[bytes.len() - 2048..].hash(&mut hasher);
    }
    hasher.finish()
}

fn make_text_preview(text: &str) -> String {
    let trimmed = text.trim();
    let mut lines: Vec<&str> = trimmed.lines().take(3).collect();
    let mut joined = lines.join("\n");
    if joined.chars().count() > 220 {
        joined = joined.chars().take(220).collect::<String>() + "...";
    } else if trimmed.lines().count() > 3 {
        joined.push_str("\n...");
    }
    if joined.is_empty() && !lines.is_empty() {
        lines.clear();
    }
    joined
}

fn load_clipboard_list(app: &AppHandle) -> Vec<ClipboardEntry> {
    let Ok(dir) = clipboard_dir(app) else {
        return Vec::new();
    };
    let file = dir.join("history.json");
    let Ok(raw) = std::fs::read_to_string(file) else {
        return Vec::new();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

fn save_clipboard_list(app: &AppHandle, list: &[ClipboardEntry]) -> Result<(), String> {
    let dir = clipboard_dir(app)?;
    let file = dir.join("history.json");
    let json = serde_json::to_string_pretty(list).map_err(|e| e.to_string())?;
    std::fs::write(file, json).map_err(|e| e.to_string())
}

fn load_captures_list(app: &AppHandle) -> Vec<ScreenCaptureItem> {
    let Ok(dir) = captures_dir(app) else {
        return Vec::new();
    };
    let file = dir.join("captures.json");
    let Ok(raw) = std::fs::read_to_string(file) else {
        return Vec::new();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

fn save_captures_list(app: &AppHandle, list: &[ScreenCaptureItem]) -> Result<(), String> {
    let dir = captures_dir(app)?;
    let file = dir.join("captures.json");
    let json = serde_json::to_string_pretty(list).map_err(|e| e.to_string())?;
    std::fs::write(file, json).map_err(|e| e.to_string())
}

fn encode_rgba_to_png_bytes(width: u32, height: u32, rgba: Vec<u8>) -> Result<Vec<u8>, String> {
    let img = RgbaImage::from_raw(width, height, rgba)
        .ok_or_else(|| "Görsel tamponu oluşturulamadı.".to_string())?;
    let mut buf = Cursor::new(Vec::new());
    img.write_to(&mut buf, ImageFormat::Png)
        .map_err(|e| format!("PNG kodlanamadı: {}", e))?;
    Ok(buf.into_inner())
}

fn read_image_file_as_data_url(path: &Path) -> Result<String, String> {
    let bytes = std::fs::read(path).map_err(|e| format!("Görsel okunamadı: {}", e))?;
    Ok(format!("data:image/png;base64,{}", BASE64.encode(bytes)))
}

pub fn start_clipboard_watcher(app: AppHandle) {
    std::thread::spawn(move || {
        // Initialize fingerprint with current clipboard so startup doesn't duplicate old item unexpectedly
        if let Ok(mut cb) = arboard::Clipboard::new() {
            if let Ok(txt) = cb.get_text() {
                if !txt.trim().is_empty() {
                    if let Ok(mut fp) = last_fp_mutex().lock() {
                        *fp = hash_bytes(1, txt.as_bytes());
                    }
                }
            } else if let Ok(img) = cb.get_image() {
                if let Ok(mut fp) = last_fp_mutex().lock() {
                    *fp = hash_bytes(2, &img.bytes);
                }
            }
        }

        loop {
            std::thread::sleep(Duration::from_millis(750));

            let Ok(mut cb) = arboard::Clipboard::new() else {
                continue;
            };

            if let Ok(txt) = cb.get_text() {
                if !txt.trim().is_empty() {
                    let fp = hash_bytes(1, txt.as_bytes());
                    let changed = {
                        let mut guard = last_fp_mutex().lock().unwrap();
                        if *guard == fp {
                            false
                        } else {
                            *guard = fp;
                            true
                        }
                    };
                    if changed {
                        let _lock = clipboard_io_lock().lock().unwrap();
                        let mut list = load_clipboard_list(&app);
                        // Remove existing identical text (unless pinned, keep pinned status)
                        let mut was_pinned = false;
                        list.retain(|item| {
                            if item.kind == "text" && item.text.as_deref() == Some(txt.as_str()) {
                                if item.pinned {
                                    was_pinned = true;
                                }
                                false
                            } else {
                                true
                            }
                        });

                        let entry = ClipboardEntry {
                            id: format!("clip-{}", chrono::Utc::now().timestamp_millis()),
                            kind: "text".to_string(),
                            preview: make_text_preview(&txt),
                            char_count: txt.chars().count(),
                            line_count: txt.lines().count().max(1),
                            text: Some(txt),
                            image_path: None,
                            width: None,
                            height: None,
                            pinned: was_pinned,
                            created_at: chrono::Utc::now().to_rfc3339(),
                        };
                        list.insert(0, entry);
                        prune_clipboard_list(&mut list);
                        let _ = save_clipboard_list(&app, &list);
                        let _ = app.emit("dali://clipboard-updated", ());
                    }
                    continue;
                }
            }

            if let Ok(img) = cb.get_image() {
                if img.width > 0 && img.height > 0 && !img.bytes.is_empty() {
                    let fp = hash_bytes(2, &img.bytes);
                    let changed = {
                        let mut guard = last_fp_mutex().lock().unwrap();
                        if *guard == fp {
                            false
                        } else {
                            *guard = fp;
                            true
                        }
                    };
                    if changed {
                        if let Ok(png_bytes) = encode_rgba_to_png_bytes(
                            img.width as u32,
                            img.height as u32,
                            img.bytes.into_owned(),
                        ) {
                            if let Ok(dir) = clipboard_dir(&app) {
                                let id = format!("clip-img-{}", chrono::Utc::now().timestamp_millis());
                                let img_path = dir.join("images").join(format!("{}.png", id));
                                if std::fs::write(&img_path, png_bytes).is_ok() {
                                    let _lock = clipboard_io_lock().lock().unwrap();
                                    let mut list = load_clipboard_list(&app);
                                    let entry = ClipboardEntry {
                                        id,
                                        kind: "image".to_string(),
                                        text: None,
                                        preview: format!("Görsel ({}×{})", img.width, img.height),
                                        char_count: 0,
                                        line_count: 0,
                                        image_path: Some(img_path.to_string_lossy().to_string()),
                                        width: Some(img.width as u32),
                                        height: Some(img.height as u32),
                                        pinned: false,
                                        created_at: chrono::Utc::now().to_rfc3339(),
                                    };
                                    list.insert(0, entry);
                                    prune_clipboard_list(&mut list);
                                    let _ = save_clipboard_list(&app, &list);
                                    let _ = app.emit("dali://clipboard-updated", ());
                                }
                            }
                        }
                    }
                }
            }
        }
    });
}

fn prune_clipboard_list(list: &mut Vec<ClipboardEntry>) {
    const MAX_UNPINNED: usize = 70;
    let mut unpinned_count = 0usize;
    list.retain(|item| {
        if item.pinned {
            return true;
        }
        unpinned_count += 1;
        if unpinned_count <= MAX_UNPINNED {
            true
        } else {
            if let Some(ref p) = item.image_path {
                let _ = std::fs::remove_file(p);
            }
            false
        }
    });
}

#[tauri::command]
pub fn get_clipboard_history(app: AppHandle) -> Vec<ClipboardEntry> {
    let _lock = clipboard_io_lock().lock().unwrap();
    load_clipboard_list(&app)
}

#[tauri::command]
pub fn get_clipboard_image_data(path: String) -> Result<String, String> {
    read_image_file_as_data_url(Path::new(&path))
}

#[tauri::command]
pub fn copy_clipboard_entry(app: AppHandle, id: String) -> Result<(), String> {
    let entry = {
        let _lock = clipboard_io_lock().lock().unwrap();
        load_clipboard_list(&app)
            .into_iter()
            .find(|e| e.id == id)
            .ok_or_else(|| "Pano öğesi bulunamadı.".to_string())?
    };

    let mut cb = arboard::Clipboard::new().map_err(|e| format!("Pano açılamadı: {}", e))?;
    if entry.kind == "text" {
        let text = entry.text.unwrap_or_default();
        if let Ok(mut fp) = last_fp_mutex().lock() {
            *fp = hash_bytes(1, text.as_bytes());
        }
        cb.set_text(text).map_err(|e| format!("Panoya kopyalanamadı: {}", e))?;
    } else if let Some(ref path) = entry.image_path {
        let dyn_img = image::open(path).map_err(|e| format!("Görsel açılamadı: {}", e))?;
        let rgba = dyn_img.to_rgba8();
        let (w, h) = rgba.dimensions();
        let raw = rgba.into_raw();
        if let Ok(mut fp) = last_fp_mutex().lock() {
            *fp = hash_bytes(2, &raw);
        }
        cb.set_image(arboard::ImageData {
            width: w as usize,
            height: h as usize,
            bytes: std::borrow::Cow::Owned(raw),
        })
        .map_err(|e| format!("Görsel panoya kopyalanamadı: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
pub fn toggle_pin_clipboard_entry(app: AppHandle, id: String) -> Result<Vec<ClipboardEntry>, String> {
    let _lock = clipboard_io_lock().lock().unwrap();
    let mut list = load_clipboard_list(&app);
    for item in &mut list {
        if item.id == id {
            item.pinned = !item.pinned;
            break;
        }
    }
    save_clipboard_list(&app, &list)?;
    let _ = app.emit("dali://clipboard-updated", ());
    Ok(list)
}

#[tauri::command]
pub fn delete_clipboard_entry(app: AppHandle, id: String) -> Result<Vec<ClipboardEntry>, String> {
    let _lock = clipboard_io_lock().lock().unwrap();
    let mut list = load_clipboard_list(&app);
    list.retain(|item| {
        if item.id == id {
            if let Some(ref p) = item.image_path {
                let _ = std::fs::remove_file(p);
            }
            false
        } else {
            true
        }
    });
    save_clipboard_list(&app, &list)?;
    let _ = app.emit("dali://clipboard-updated", ());
    Ok(list)
}

#[tauri::command]
pub fn clear_clipboard_history(app: AppHandle, keep_pinned: bool) -> Result<Vec<ClipboardEntry>, String> {
    let _lock = clipboard_io_lock().lock().unwrap();
    let mut list = load_clipboard_list(&app);
    list.retain(|item| {
        if keep_pinned && item.pinned {
            true
        } else {
            if let Some(ref p) = item.image_path {
                let _ = std::fs::remove_file(p);
            }
            false
        }
    });
    save_clipboard_list(&app, &list)?;
    let _ = app.emit("dali://clipboard-updated", ());
    Ok(list)
}

// ==========================================
// Windows GDI Screen Capture & Archive
// ==========================================

#[cfg(target_os = "windows")]
fn capture_screen_rgba() -> Result<(u32, u32, Vec<u8>), String> {
    use std::ffi::c_void;

    #[repr(C)]
    struct BitmapInfoHeader {
        bi_size: u32,
        bi_width: i32,
        bi_height: i32,
        bi_planes: u16,
        bi_bit_count: u16,
        bi_compression: u32,
        bi_size_image: u32,
        bi_x_pels_per_meter: i32,
        bi_y_pels_per_meter: i32,
        bi_clr_used: u32,
        bi_clr_important: u32,
    }

    #[repr(C)]
    struct BitmapInfo {
        bmi_header: BitmapInfoHeader,
        bmi_colors: [u32; 3],
    }

    #[link(name = "user32")]
    extern "system" {
        fn GetDC(hwnd: *mut c_void) -> *mut c_void;
        fn ReleaseDC(hwnd: *mut c_void, hdc: *mut c_void) -> i32;
        fn GetSystemMetrics(n_index: i32) -> i32;
    }

    #[link(name = "gdi32")]
    extern "system" {
        fn CreateCompatibleDC(hdc: *mut c_void) -> *mut c_void;
        fn DeleteDC(hdc: *mut c_void) -> i32;
        fn CreateCompatibleBitmap(hdc: *mut c_void, cx: i32, cy: i32) -> *mut c_void;
        fn SelectObject(hdc: *mut c_void, h: *mut c_void) -> *mut c_void;
        fn DeleteObject(ho: *mut c_void) -> i32;
        fn BitBlt(
            hdc: *mut c_void,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            hdc_src: *mut c_void,
            x1: i32,
            y1: i32,
            rop: u32,
        ) -> i32;
        fn GetDIBits(
            hdc: *mut c_void,
            hbm: *mut c_void,
            start: u32,
            c_lines: u32,
            lpv_bits: *mut c_void,
            lpbmi: *mut BitmapInfo,
            usage: u32,
        ) -> i32;
    }

    const SM_CXSCREEN: i32 = 0;
    const SM_CYSCREEN: i32 = 1;
    const SRCCOPY: u32 = 0x00CC0020;
    const BI_RGB: u32 = 0;
    const DIB_RGB_COLORS: u32 = 0;

    unsafe {
        let width = GetSystemMetrics(SM_CXSCREEN);
        let height = GetSystemMetrics(SM_CYSCREEN);
        if width <= 0 || height <= 0 {
            return Err("Ekran boyutları alınamadı.".to_string());
        }

        let hdc_screen = GetDC(std::ptr::null_mut());
        if hdc_screen.is_null() {
            return Err("Ekran DC alınamadı.".to_string());
        }

        let hdc_mem = CreateCompatibleDC(hdc_screen);
        let hbm = CreateCompatibleBitmap(hdc_screen, width, height);
        if hdc_mem.is_null() || hbm.is_null() {
            if !hbm.is_null() {
                DeleteObject(hbm);
            }
            if !hdc_mem.is_null() {
                DeleteDC(hdc_mem);
            }
            ReleaseDC(std::ptr::null_mut(), hdc_screen);
            return Err("Bellek bitmap oluşturulamadı.".to_string());
        }

        let old_obj = SelectObject(hdc_mem, hbm);
        let blt_ok = BitBlt(hdc_mem, 0, 0, width, height, hdc_screen, 0, 0, SRCCOPY);
        if blt_ok == 0 {
            SelectObject(hdc_mem, old_obj);
            DeleteObject(hbm);
            DeleteDC(hdc_mem);
            ReleaseDC(std::ptr::null_mut(), hdc_screen);
            return Err("Ekran kopyalanamadı (BitBlt).".to_string());
        }

        let mut bmi = BitmapInfo {
            bmi_header: BitmapInfoHeader {
                bi_size: std::mem::size_of::<BitmapInfoHeader>() as u32,
                bi_width: width,
                bi_height: -height, // top-down
                bi_planes: 1,
                bi_bit_count: 32,
                bi_compression: BI_RGB,
                bi_size_image: 0,
                bi_x_pels_per_meter: 0,
                bi_y_pels_per_meter: 0,
                bi_clr_used: 0,
                bi_clr_important: 0,
            },
            bmi_colors: [0; 3],
        };

        let mut bgra = vec![0u8; (width * height * 4) as usize];
        let lines = GetDIBits(
            hdc_mem,
            hbm,
            0,
            height as u32,
            bgra.as_mut_ptr() as *mut c_void,
            &mut bmi,
            DIB_RGB_COLORS,
        );

        SelectObject(hdc_mem, old_obj);
        DeleteObject(hbm);
        DeleteDC(hdc_mem);
        ReleaseDC(std::ptr::null_mut(), hdc_screen);

        if lines == 0 {
            return Err("Piksel verisi alınamadı (GetDIBits).".to_string());
        }

        // Convert BGRA -> RGBA (alpha = 255)
        for chunk in bgra.chunks_exact_mut(4) {
            let b = chunk[0];
            let r = chunk[2];
            chunk[0] = r;
            chunk[2] = b;
            chunk[3] = 255;
        }

        Ok((width as u32, height as u32, bgra))
    }
}

#[cfg(not(target_os = "windows"))]
fn capture_screen_rgba() -> Result<(u32, u32, Vec<u8>), String> {
    Err("Ekran görüntüsü yakalama şu anda yalnızca Windows üzerinde desteklenmektedir.".to_string())
}

pub fn capture_screen_into_pending() -> Result<PendingScreenCapture, String> {
    let (w, h, rgba) = capture_screen_rgba()?;
    let png_bytes = encode_rgba_to_png_bytes(w, h, rgba)?;
    let data_url = format!("data:image/png;base64,{}", BASE64.encode(png_bytes));
    let pending = PendingScreenCapture {
        data_url,
        width: w,
        height: h,
    };
    if let Ok(mut guard) = pending_capture_mutex().lock() {
        *guard = Some(pending.clone());
    }
    Ok(pending)
}

#[tauri::command]
pub fn get_pending_screen_capture() -> Option<PendingScreenCapture> {
    pending_capture_mutex().lock().ok().and_then(|g| g.clone())
}

#[tauri::command]
pub fn clear_pending_screen_capture() {
    if let Ok(mut g) = pending_capture_mutex().lock() {
        *g = None;
    }
}

#[tauri::command]
pub fn save_screen_capture(
    app: AppHandle,
    request: SaveScreenCaptureRequest,
) -> Result<ScreenCaptureItem, String> {
    let clean_b64 = request
        .image_base64
        .split(',')
        .last()
        .unwrap_or(&request.image_base64)
        .trim();
    let png_bytes = BASE64
        .decode(clean_b64)
        .map_err(|e| format!("Görsel çözümlenemedi: {}", e))?;

    let dir = captures_dir(&app)?;
    let id = format!("cap-{}", chrono::Utc::now().timestamp_millis());
    let img_path = dir.join("images").join(format!("{}.png", id));
    std::fs::write(&img_path, png_bytes).map_err(|e| format!("Görsel kaydedilemedi: {}", e))?;

    let item = ScreenCaptureItem {
        id,
        title: if request.title.trim().is_empty() {
            "Ekran Yakalaması".to_string()
        } else {
            request.title.trim().to_string()
        },
        notes: request.notes.trim().to_string(),
        project_id: request.project_id.filter(|s| !s.trim().is_empty()),
        section: if request.section.trim().is_empty() {
            "Genel".to_string()
        } else {
            request.section.trim().to_string()
        },
        image_path: img_path.to_string_lossy().to_string(),
        width: request.width,
        height: request.height,
        created_at: chrono::Utc::now().to_rfc3339(),
    };

    let _lock = capture_io_lock().lock().unwrap();
    let mut list = load_captures_list(&app);
    list.insert(0, item.clone());
    save_captures_list(&app, &list)?;
    let _ = app.emit("dali://captures-updated", ());
    Ok(item)
}

#[tauri::command]
pub fn get_screen_captures(app: AppHandle) -> Vec<ScreenCaptureItem> {
    let _lock = capture_io_lock().lock().unwrap();
    load_captures_list(&app)
}

#[tauri::command]
pub fn get_capture_image_data(path: String) -> Result<String, String> {
    read_image_file_as_data_url(Path::new(&path))
}

#[tauri::command]
pub fn update_screen_capture(
    app: AppHandle,
    request: UpdateScreenCaptureRequest,
) -> Result<Vec<ScreenCaptureItem>, String> {
    let _lock = capture_io_lock().lock().unwrap();
    let mut list = load_captures_list(&app);
    for item in &mut list {
        if item.id == request.id {
            item.title = if request.title.trim().is_empty() {
                "Ekran Yakalaması".to_string()
            } else {
                request.title.trim().to_string()
            };
            item.notes = request.notes.trim().to_string();
            item.project_id = request.project_id.clone().filter(|s| !s.trim().is_empty());
            item.section = if request.section.trim().is_empty() {
                "Genel".to_string()
            } else {
                request.section.trim().to_string()
            };
            break;
        }
    }
    save_captures_list(&app, &list)?;
    let _ = app.emit("dali://captures-updated", ());
    Ok(list)
}

#[tauri::command]
pub fn delete_screen_capture(app: AppHandle, id: String) -> Result<Vec<ScreenCaptureItem>, String> {
    let _lock = capture_io_lock().lock().unwrap();
    let mut list = load_captures_list(&app);
    list.retain(|item| {
        if item.id == id {
            let _ = std::fs::remove_file(&item.image_path);
            false
        } else {
            true
        }
    });
    save_captures_list(&app, &list)?;
    let _ = app.emit("dali://captures-updated", ());
    Ok(list)
}

#[tauri::command]
pub fn copy_capture_to_clipboard(path: String) -> Result<(), String> {
    let dyn_img = image::open(&path).map_err(|e| format!("Görsel açılamadı: {}", e))?;
    let rgba = dyn_img.to_rgba8();
    let (w, h) = rgba.dimensions();
    let raw = rgba.into_raw();
    if let Ok(mut fp) = last_fp_mutex().lock() {
        *fp = hash_bytes(2, &raw);
    }
    let mut cb = arboard::Clipboard::new().map_err(|e| format!("Pano açılamadı: {}", e))?;
    cb.set_image(arboard::ImageData {
        width: w as usize,
        height: h as usize,
        bytes: std::borrow::Cow::Owned(raw),
    })
    .map_err(|e| format!("Panoya kopyalanamadı: {}", e))?;
    Ok(())
}
