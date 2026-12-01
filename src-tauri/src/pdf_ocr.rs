use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use image::imageops::FilterType;
use lopdf::content::{Content, Operation};
use lopdf::{dictionary, Bookmark, Document, Object, ObjectId, Stream};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::process::Command;
use tauri::{AppHandle, Manager};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn apply_no_window(cmd: &mut Command) {
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
}

fn default_output_dir(app: &AppHandle) -> PathBuf {
    app.path()
        .download_dir()
        .or_else(|_| app.path().document_dir())
        .or_else(|_| app.path().app_data_dir())
        .unwrap_or_else(|_| PathBuf::from("."))
}

fn sanitize_pdf_filename(raw: &str, fallback: &str) -> String {
    let cleaned: String = raw
        .trim()
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            _ => c,
        })
        .collect();
    let base = if cleaned.is_empty() {
        fallback.to_string()
    } else {
        cleaned
    };
    if base.to_lowercase().ends_with(".pdf") {
        base
    } else {
        format!("{}.pdf", base)
    }
}

#[derive(Debug, Deserialize)]
pub struct PdfImageSource {
    pub path: Option<String>,
    pub base64_data: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ImagesToPdfRequest {
    pub sources: Vec<PdfImageSource>,
    pub file_name: String,
    pub output_dir: Option<String>,
    pub page_mode: String, // "a4" | "fit"
    pub margin_mm: f32,
}

#[derive(Debug, Deserialize)]
pub struct MergePdfsRequest {
    pub input_paths: Vec<String>,
    pub file_name: String,
    pub output_dir: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PdfOperationResult {
    pub file_path: String,
    pub page_count: usize,
    pub size_bytes: u64,
}

#[derive(Debug, Deserialize)]
pub struct OcrRequest {
    pub image_path: Option<String>,
    pub image_base64: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct OcrResult {
    pub text: String,
    pub language: String,
    pub line_count: usize,
}

#[tauri::command]
pub fn get_pdf_default_dir(app: AppHandle) -> String {
    default_output_dir(&app).to_string_lossy().to_string()
}

#[tauri::command]
pub async fn pick_files_dialog(
    title: String,
    filter: String,
    multiselect: bool,
) -> Result<Vec<String>, String> {
    #[cfg(target_os = "windows")]
    {
        tauri::async_runtime::spawn_blocking(move || {
            let t = title.replace('\'', "''");
            let f = filter.replace('\'', "''");
            let multi = if multiselect { "$true" } else { "$false" };
            let script = format!(
                "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; \
                 Add-Type -AssemblyName System.Windows.Forms; \
                 $dlg = New-Object System.Windows.Forms.OpenFileDialog; \
                 $dlg.Title = '{}'; \
                 $dlg.Filter = '{}'; \
                 $dlg.Multiselect = {}; \
                 if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ \
                   $dlg.FileNames | ForEach-Object {{ [Console]::WriteLine($_) }} \
                 }}",
                t, f, multi
            );
            let mut cmd = Command::new("powershell");
            cmd.args(["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-Command", &script]);
            apply_no_window(&mut cmd);
            let out = cmd.output().map_err(|e| format!("Dosya seçici açılamadı: {}", e))?;
            let stdout = String::from_utf8_lossy(&out.stdout);
            let paths: Vec<String> = stdout
                .lines()
                .map(|l| l.trim().to_string())
                .filter(|l| !l.is_empty())
                .collect();
            Ok(paths)
        })
        .await
        .map_err(|e| format!("İşlem hatası: {}", e))?
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (title, filter, multiselect);
        Err("Dosya seçici yalnızca Windows üzerinde desteklenmektedir.".to_string())
    }
}

#[tauri::command]
pub async fn pick_folder_dialog(title: String) -> Result<Option<String>, String> {
    #[cfg(target_os = "windows")]
    {
        tauri::async_runtime::spawn_blocking(move || {
            let t = title.replace('\'', "''");
            let script = format!(
                "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; \
                 Add-Type -AssemblyName System.Windows.Forms; \
                 $dlg = New-Object System.Windows.Forms.FolderBrowserDialog; \
                 $dlg.Description = '{}'; \
                 if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ \
                   [Console]::WriteLine($dlg.SelectedPath) \
                 }}",
                t
            );
            let mut cmd = Command::new("powershell");
            cmd.args(["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-Command", &script]);
            apply_no_window(&mut cmd);
            let out = cmd.output().map_err(|e| format!("Klasör seçici açılamadı: {}", e))?;
            let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if path.is_empty() {
                Ok(None)
            } else {
                Ok(Some(path))
            }
        })
        .await
        .map_err(|e| format!("İşlem hatası: {}", e))?
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = title;
        Err("Klasör seçici yalnızca Windows üzerinde desteklenmektedir.".to_string())
    }
}

#[tauri::command]
pub async fn images_to_pdf(
    app: AppHandle,
    request: ImagesToPdfRequest,
) -> Result<PdfOperationResult, String> {
    if request.sources.is_empty() {
        return Err("PDF oluşturmak için en az bir görsel seçmelisiniz.".to_string());
    }

    let out_dir = request
        .output_dir
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| default_output_dir(&app));
    std::fs::create_dir_all(&out_dir).map_err(|e| format!("Klasör oluşturulamadı: {}", e))?;
    let out_file = out_dir.join(sanitize_pdf_filename(&request.file_name, "Dali-Belgeler"));

    tauri::async_runtime::spawn_blocking(move || {
        let mut doc = Document::with_version("1.5");
        let pages_id = doc.new_object_id();
        let mut page_ids: Vec<ObjectId> = Vec::new();
        let margin_pt = (request.margin_mm.max(0.0) * 2.834_645_7) as f32;

        for (idx, src) in request.sources.iter().enumerate() {
            let dyn_img = if let Some(ref p) = src.path {
                image::open(p).map_err(|e| format!("{}. görsel açılamadı ({}): {}", idx + 1, p, e))?
            } else if let Some(ref b64) = src.base64_data {
                let clean = b64.split(',').last().unwrap_or(b64).trim();
                let bytes = BASE64
                    .decode(clean)
                    .map_err(|e| format!("{}. görsel çözümlenemedi: {}", idx + 1, e))?;
                image::load_from_memory(&bytes)
                    .map_err(|e| format!("{}. görsel okunamadı: {}", idx + 1, e))?
            } else {
                return Err(format!("{}. görsel için kaynak belirtilmedi.", idx + 1));
            };

            // Composite transparent PNG/WebP over solid white background so PDF never renders black/corrupted alpha
            let rgba_img = dyn_img.to_rgba8();
            let (img_w, img_h) = rgba_img.dimensions();
            let mut raw_rgb = Vec::with_capacity((img_w * img_h * 3) as usize);
            for px in rgba_img.pixels() {
                let a = px[3] as f32 / 255.0;
                let inv = 1.0 - a;
                let r = (px[0] as f32 * a + 255.0 * inv).round().clamp(0.0, 255.0) as u8;
                let g = (px[1] as f32 * a + 255.0 * inv).round().clamp(0.0, 255.0) as u8;
                let b = (px[2] as f32 * a + 255.0 * inv).round().clamp(0.0, 255.0) as u8;
                raw_rgb.push(r);
                raw_rgb.push(g);
                raw_rgb.push(b);
            }

            let mut img_stream = Stream::new(
                dictionary! {
                    "Type" => "XObject",
                    "Subtype" => "Image",
                    "Width" => img_w as i64,
                    "Height" => img_h as i64,
                    "ColorSpace" => "DeviceRGB",
                    "BitsPerComponent" => 8,
                },
                raw_rgb,
            );
            let _ = img_stream.compress();
            let img_id = doc.add_object(img_stream);

            let (page_w, page_h) = if request.page_mode == "fit" {
                (img_w as f32 * 0.75 + margin_pt * 2.0, img_h as f32 * 0.75 + margin_pt * 2.0)
            } else if img_w > img_h {
                // A4 Landscape
                (841.89_f32, 595.28_f32)
            } else {
                // A4 Portrait
                (595.28_f32, 841.89_f32)
            };

            let avail_w = (page_w - margin_pt * 2.0).max(20.0);
            let avail_h = (page_h - margin_pt * 2.0).max(20.0);
            let scale = (avail_w / img_w as f32).min(avail_h / img_h as f32);
            let draw_w = img_w as f32 * scale;
            let draw_h = img_h as f32 * scale;
            let offset_x = (page_w - draw_w) / 2.0;
            let offset_y = (page_h - draw_h) / 2.0;

            let img_name = format!("Im{}", idx + 1);
            let content = Content {
                operations: vec![
                    Operation::new("q", vec![]),
                    Operation::new(
                        "cm",
                        vec![
                            draw_w.into(),
                            0.into(),
                            0.into(),
                            draw_h.into(),
                            offset_x.into(),
                            offset_y.into(),
                        ],
                    ),
                    Operation::new("Do", vec![Object::Name(img_name.as_bytes().to_vec())]),
                    Operation::new("Q", vec![]),
                ],
            };
            let content_bytes = content.encode().map_err(|e| format!("PDF içeriği kodlanamadı: {}", e))?;
            let content_id = doc.add_object(Stream::new(dictionary! {}, content_bytes));

            let resources_id = doc.add_object(dictionary! {
                "XObject" => dictionary! {
                    img_name.as_str() => img_id,
                },
            });

            let page_id = doc.add_object(dictionary! {
                "Type" => "Page",
                "Parent" => pages_id,
                "MediaBox" => vec![0.into(), 0.into(), page_w.into(), page_h.into()],
                "Resources" => resources_id,
                "Contents" => content_id,
            });
            page_ids.push(page_id);
        }

        let page_count = page_ids.len();
        let pages_dict = dictionary! {
            "Type" => "Pages",
            "Count" => page_count as i64,
            "Kids" => page_ids.into_iter().map(Object::Reference).collect::<Vec<_>>(),
        };
        doc.objects.insert(pages_id, Object::Dictionary(pages_dict));

        let catalog_id = doc.add_object(dictionary! {
            "Type" => "Catalog",
            "Pages" => pages_id,
        });
        doc.trailer.set("Root", catalog_id);
        doc.compress();

        doc.save(&out_file)
            .map_err(|e| format!("PDF dosyası kaydedilemedi: {}", e))?;

        let size_bytes = std::fs::metadata(&out_file).map(|m| m.len()).unwrap_or(0);
        Ok(PdfOperationResult {
            file_path: out_file.to_string_lossy().to_string(),
            page_count,
            size_bytes,
        })
    })
    .await
    .map_err(|e| format!("PDF oluşturma hatası: {}", e))?
}

#[tauri::command]
pub async fn merge_pdfs(
    app: AppHandle,
    request: MergePdfsRequest,
) -> Result<PdfOperationResult, String> {
    if request.input_paths.len() < 2 {
        return Err("Birleştirmek için en az 2 PDF dosyası seçmelisiniz.".to_string());
    }

    let out_dir = request
        .output_dir
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| default_output_dir(&app));
    std::fs::create_dir_all(&out_dir).map_err(|e| format!("Klasör oluşturulamadı: {}", e))?;
    let out_file = out_dir.join(sanitize_pdf_filename(&request.file_name, "Dali-Birlesik"));

    tauri::async_runtime::spawn_blocking(move || {
        let mut max_id = 1;
        let mut documents_pages: BTreeMap<ObjectId, Object> = BTreeMap::new();
        let mut documents_objects: BTreeMap<ObjectId, Object> = BTreeMap::new();
        let mut final_doc = Document::with_version("1.5");

        for path in &request.input_paths {
            let mut doc = Document::load(path)
                .map_err(|e| format!("PDF yüklenemedi ({}): {}", path, e))?;
            doc.renumber_objects_with(max_id);
            max_id = doc.max_id + 1;

            let pages = doc.get_pages();
            for (_page_num, object_id) in pages {
                if let Ok(obj) = doc.get_object(object_id) {
                    documents_pages.insert(object_id, obj.clone());
                }
            }
            for (obj_id, obj) in doc.objects {
                documents_objects.insert(obj_id, obj);
            }
        }

        let mut catalog_object: Option<(ObjectId, Object)> = None;
        let mut pages_object: Option<(ObjectId, Object)> = None;

        for (object_id, object) in documents_objects.iter() {
            match object.type_name().unwrap_or("") {
                "Catalog" => {
                    catalog_object = Some((
                        catalog_object.map(|(id, _)| id).unwrap_or(*object_id),
                        object.clone(),
                    ));
                }
                "Pages" => {
                    if let Ok(dictionary) = object.as_dict() {
                        let mut dictionary = dictionary.clone();
                        if let Some((_, ref existing)) = pages_object {
                            if let Ok(old_dict) = existing.as_dict() {
                                for (k, v) in old_dict.iter() {
                                    if !dictionary.has(k) {
                                        dictionary.set(k.clone(), v.clone());
                                    }
                                }
                            }
                        }
                        pages_object = Some((
                            pages_object.map(|(id, _)| id).unwrap_or(*object_id),
                            Object::Dictionary(dictionary),
                        ));
                    }
                }
                "Page" | "Outlines" | "Outline" => {}
                _ => {
                    final_doc.objects.insert(*object_id, object.clone());
                }
            }
        }

        let (pages_id, pages_obj) = pages_object.ok_or_else(|| "PDF sayfa ağacı bulunamadı.".to_string())?;
        let (catalog_id, catalog_obj) = catalog_object.ok_or_else(|| "PDF katalog kökü bulunamadı.".to_string())?;

        let page_count = documents_pages.len();
        let mut kids: Vec<Object> = Vec::with_capacity(page_count);
        for (object_id, object) in documents_pages {
            if let Ok(dict) = object.as_dict() {
                let mut dict = dict.clone();
                dict.set("Parent", pages_id);
                final_doc.objects.insert(object_id, Object::Dictionary(dict));
                kids.push(Object::Reference(object_id));
            }
        }

        if let Ok(dict) = pages_obj.as_dict() {
            let mut dict = dict.clone();
            dict.set("Count", kids.len() as i64);
            dict.set("Kids", kids);
            final_doc.objects.insert(pages_id, Object::Dictionary(dict));
        }

        if let Ok(dict) = catalog_obj.as_dict() {
            let mut dict = dict.clone();
            dict.set("Pages", pages_id);
            dict.remove(b"Outlines");
            final_doc.objects.insert(catalog_id, Object::Dictionary(dict));
        }

        let _ = Bookmark::new(String::from("Dali"), [0.0, 0.0, 1.0], 0, catalog_id);
        final_doc.trailer.set("Root", catalog_id);
        final_doc.max_id = final_doc.objects.len() as u32 + max_id;
        final_doc.renumber_objects();
        final_doc.adjust_zero_pages();
        final_doc.compress();

        final_doc
            .save(&out_file)
            .map_err(|e| format!("Birleşik PDF kaydedilemedi: {}", e))?;

        let size_bytes = std::fs::metadata(&out_file).map(|m| m.len()).unwrap_or(0);
        Ok(PdfOperationResult {
            file_path: out_file.to_string_lossy().to_string(),
            page_count,
            size_bytes,
        })
    })
    .await
    .map_err(|e| format!("PDF birleştirme hatası: {}", e))?
}

#[tauri::command]
pub async fn run_windows_ocr(app: AppHandle, request: OcrRequest) -> Result<OcrResult, String> {
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, request);
        return Err("Windows yerleşik OCR yalnızca Windows üzerinde desteklenmektedir.".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        let temp_dir = app
            .path()
            .temp_dir()
            .unwrap_or_else(|_| std::env::temp_dir());
        let temp_img_path = temp_dir.join(format!("dali-ocr-{}.png", chrono::Utc::now().timestamp_millis()));

        let dyn_img = if let Some(ref p) = request.image_path {
            image::open(p).map_err(|e| format!("Görsel açılamadı: {}", e))?
        } else if let Some(ref b64) = request.image_base64 {
            let clean = b64.split(',').last().unwrap_or(b64).trim();
            let bytes = BASE64
                .decode(clean)
                .map_err(|e| format!("Görsel çözümlenemedi: {}", e))?;
            image::load_from_memory(&bytes).map_err(|e| format!("Görsel okunamadı: {}", e))?
        } else {
            return Err("OCR için görsel kaynağı bulunamadı.".to_string());
        };

        // Upscale smaller crops for sharp, accurate Windows OCR recognition
        let processed = if dyn_img.width() < 1400 {
            dyn_img.resize(
                dyn_img.width() * 2,
                dyn_img.height() * 2,
                FilterType::Lanczos3,
            )
        } else {
            dyn_img
        };

        processed
            .save(&temp_img_path)
            .map_err(|e| format!("Geçici OCR görseli kaydedilemedi: {}", e))?;

        let temp_path_clone = temp_img_path.clone();
        let res = tauri::async_runtime::spawn_blocking(move || {
            let img_escaped = temp_path_clone.to_string_lossy().replace('\'', "''");
            let ps_script = format!(
                "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; \
                 Add-Type -AssemblyName System.Runtime.WindowsRuntime; \
                 $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {{ $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' }})[0]; \
                 function Await($WinRtTask, $ResultType) {{ \
                   $asTask = $asTaskGeneric.MakeGenericMethod($ResultType); \
                   $netTask = $asTask.Invoke($null, @($WinRtTask)); \
                   $netTask.Wait(-1) | Out-Null; \
                   $netTask.Result \
                 }} \
                 [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime] | Out-Null; \
                 [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null; \
                 [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null; \
                 [Windows.Globalization.Language, Windows.Globalization, ContentType=WindowsRuntime] | Out-Null; \
                 $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync('{}')) ([Windows.Storage.StorageFile]); \
                 $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream]); \
                 $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder]); \
                 $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap]); \
                 $engine = $null; \
                 try {{ \
                   $trLang = New-Object Windows.Globalization.Language('tr-TR'); \
                   if ([Windows.Media.Ocr.OcrEngine]::IsLanguageSupported($trLang)) {{ \
                     $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($trLang); \
                   }} \
                 }} catch {{}} \
                 if ($null -eq $engine) {{ \
                   $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages(); \
                 }} \
                 if ($null -eq $engine) {{ \
                   $langs = [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages; \
                   if ($langs.Count -gt 0) {{ $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($langs[0]); }} \
                 }} \
                 if ($null -eq $engine) {{ throw 'Windows OCR dil paketi bulunamadi.'; }} \
                 $ocr = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult]); \
                 $lines = @($ocr.Lines | ForEach-Object {{ $_.Text }}); \
                 $payload = @{{ language = $engine.RecognizerLanguage.LanguageTag; lines = $lines }} | ConvertTo-Json -Compress; \
                 [Console]::WriteLine($payload); \
                 $stream.Dispose()",
                img_escaped
            );

            let mut cmd = Command::new("powershell");
            cmd.args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &ps_script]);
            apply_no_window(&mut cmd);
            let output = cmd
                .output()
                .map_err(|e| format!("Windows OCR başlatılamadı: {}", e))?;

            let _ = std::fs::remove_file(&temp_path_clone);

            if !output.status.success() {
                let err_txt = String::from_utf8_lossy(&output.stderr);
                return Err(format!(
                    "OCR işlemi başarısız: {}",
                    err_txt.lines().last().unwrap_or("Bilinmeyen hata")
                ));
            }

            let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
            let json: serde_json::Value = serde_json::from_str(&stdout)
                .map_err(|e| format!("OCR çıktısı ayrıştırılamadı: {}", e))?;

            let language = json["language"].as_str().unwrap_or("tr-TR").to_string();
            let lines_vec: Vec<String> = json["lines"]
                .as_array()
                .map(|arr| {
                    arr.iter()
                        .filter_map(|v| v.as_str().map(|s| s.trim().to_string()))
                        .filter(|s| !s.is_empty())
                        .collect()
                })
                .unwrap_or_default();

            let line_count = lines_vec.len();
            let text = lines_vec.join("\n");
            Ok(OcrResult {
                text,
                language,
                line_count,
            })
        })
        .await
        .map_err(|e| format!("OCR iş parçacığı hatası: {}", e))?;

        let _ = std::fs::remove_file(&temp_img_path);
        res
    }
}

#[derive(Debug, Serialize)]
pub struct ImageFileInfo {
    pub size_bytes: u64,
    pub data_url: String,
}

#[derive(Debug, Serialize)]
pub struct ConvertedImageSaveResult {
    pub file_path: String,
    pub size_bytes: u64,
}

#[tauri::command]
pub fn get_image_file_info(path: String) -> Result<ImageFileInfo, String> {
    let p = PathBuf::from(&path);
    let bytes = std::fs::read(&p).map_err(|e| format!("Görsel okunamadı: {}", e))?;
    let size_bytes = bytes.len() as u64;
    let ext = p
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("png")
        .to_lowercase();
    let mime = match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "bmp" => "image/bmp",
        "avif" => "image/avif",
        _ => "image/png",
    };
    let encoded = BASE64.encode(&bytes);
    Ok(ImageFileInfo {
        size_bytes,
        data_url: format!("data:{};base64,{}", mime, encoded),
    })
}

#[tauri::command]
pub fn save_converted_image(
    app: AppHandle,
    output_dir: String,
    file_name: String,
    base64_data: String,
) -> Result<ConvertedImageSaveResult, String> {
    let dir = if output_dir.trim().is_empty() {
        default_output_dir(&app)
    } else {
        PathBuf::from(output_dir.trim())
    };
    std::fs::create_dir_all(&dir).map_err(|e| format!("Klasör oluşturulamadı: {}", e))?;

    let b64 = base64_data
        .split_once(',')
        .map(|(_, rest)| rest)
        .unwrap_or(&base64_data);
    let bytes = BASE64
        .decode(b64.trim())
        .map_err(|e| format!("Görsel verisi çözümlenemedi: {}", e))?;

    let safe_name = file_name
        .trim()
        .replace(['\\', '/', ':', '*', '?', '"', '<', '>', '|'], "-");
    let target_base = PathBuf::from(if safe_name.is_empty() {
        "gorsel.webp".to_string()
    } else {
        safe_name
    });
    let stem = target_base
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("gorsel")
        .to_string();
    let ext = target_base
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("webp")
        .to_string();

    let mut out_path = dir.join(format!("{}.{}", stem, ext));
    let mut counter = 1u32;
    while out_path.exists() {
        out_path = dir.join(format!("{}-{}.{}", stem, counter, ext));
        counter += 1;
    }

    std::fs::write(&out_path, &bytes).map_err(|e| format!("Dosya kaydedilemedi: {}", e))?;
    Ok(ConvertedImageSaveResult {
        file_path: out_path.to_string_lossy().to_string(),
        size_bytes: bytes.len() as u64,
    })
}
