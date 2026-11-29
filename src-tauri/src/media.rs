use serde::{Deserialize, Serialize};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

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

fn bin_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let dir = data.join("bin");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn tool_exists_on_path(name: &str) -> bool {
    let mut cmd = Command::new(name);
    cmd.arg("--version")
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    apply_no_window(&mut cmd);
    cmd.status().map(|s| s.success()).unwrap_or(false)
}

fn resolve_yt_dlp(app: &AppHandle) -> Option<PathBuf> {
    if let Ok(dir) = bin_dir(app) {
        let local = dir.join(if cfg!(windows) { "yt-dlp.exe" } else { "yt-dlp" });
        if local.exists() {
            return Some(local);
        }
    }
    if tool_exists_on_path("yt-dlp") {
        return Some(PathBuf::from("yt-dlp"));
    }
    None
}

fn resolve_ffmpeg(app: &AppHandle) -> Option<PathBuf> {
    if let Ok(dir) = bin_dir(app) {
        let local = dir.join(if cfg!(windows) { "ffmpeg.exe" } else { "ffmpeg" });
        if local.exists() {
            return Some(local);
        }
    }
    if tool_exists_on_path("ffmpeg") {
        return Some(PathBuf::from("ffmpeg"));
    }
    None
}

fn default_downloads_path(app: &AppHandle) -> String {
    app.path()
        .download_dir()
        .or_else(|_| app.path().app_data_dir().map(|d| d.join("downloads")))
        .unwrap_or_else(|_| PathBuf::from("."))
        .to_string_lossy()
        .to_string()
}

#[derive(Debug, Serialize, Clone)]
pub struct MediaToolsStatus {
    pub yt_dlp_ready: bool,
    pub ffmpeg_ready: bool,
    pub default_download_dir: String,
}

#[derive(Debug, Serialize, Clone)]
pub struct MediaInspectResult {
    pub title: String,
    pub uploader: String,
    pub duration_seconds: Option<f64>,
    pub thumbnail: Option<String>,
    pub platform: String,
    pub webpage_url: String,
    pub available_heights: Vec<u32>,
}

#[derive(Debug, Deserialize)]
pub struct MediaDownloadRequest {
    pub id: String,
    pub url: String,
    pub mode: String, // "video_audio" | "audio_only" | "video_only"
    pub quality: String, // "best" | "2160" | "1440" | "1080" | "720" | "480" | "360" | "320k" | "192k" | "128k"
    pub strip_metadata: bool,
    pub output_dir: Option<String>,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
}

#[derive(Debug, Serialize, Clone)]
pub struct MediaDownloadProgressPayload {
    pub id: String,
    pub percent: f64,
    pub speed: String,
    pub eta: String,
    pub status: String, // "downloading" | "processing" | "done" | "error"
    pub file_path: Option<String>,
    pub error: Option<String>,
}

#[tauri::command]
pub fn check_media_tools(app: AppHandle) -> MediaToolsStatus {
    MediaToolsStatus {
        yt_dlp_ready: resolve_yt_dlp(&app).is_some(),
        ffmpeg_ready: resolve_ffmpeg(&app).is_some(),
        default_download_dir: default_downloads_path(&app),
    }
}

async fn download_to_file(
    client: &reqwest::Client,
    url: &str,
    dest: &Path,
) -> Result<(), String> {
    use std::io::Write;
    let mut resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Bağlantı hatası ({}): {}", url, e))?
        .error_for_status()
        .map_err(|e| format!("Sunucu hatası ({}): {}", url, e))?;

    let mut file = std::fs::File::create(dest)
        .map_err(|e| format!("Dosya oluşturulamadı: {}", e))?;

    while let Some(chunk) = resp
        .chunk()
        .await
        .map_err(|e| format!("Veri akışı kesildi: {}", e))?
    {
        file.write_all(&chunk)
            .map_err(|e| format!("Diske yazılamadı: {}", e))?;
    }
    file.flush().map_err(|e| format!("Dosya kapatılamadı: {}", e))?;
    Ok(())
}

#[tauri::command]
pub async fn install_media_tools(app: AppHandle) -> Result<MediaToolsStatus, String> {
    let dir = bin_dir(&app)?;
    let client = reqwest::Client::builder()
        .http1_only()
        .connect_timeout(Duration::from_secs(20))
        .timeout(Duration::from_secs(600))
        .user_agent("Dali-Desktop/1.3")
        .build()
        .map_err(|e| format!("HTTP istemcisi başlatılamadı: {}", e))?;

    if resolve_yt_dlp(&app).is_none() {
        let _ = app.emit(
            "dali://media-tool-progress",
            serde_json::json!({ "stage": "yt-dlp", "message": "yt-dlp motoru indiriliyor..." }),
        );
        let ytdlp_url = if cfg!(windows) {
            "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe"
        } else {
            "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp"
        };
        let target = dir.join(if cfg!(windows) { "yt-dlp.exe" } else { "yt-dlp" });
        let tmp_target = dir.join("yt-dlp.part");
        download_to_file(&client, ytdlp_url, &tmp_target).await?;
        std::fs::rename(&tmp_target, &target)
            .map_err(|e| format!("yt-dlp kaydedilemedi: {}", e))?;
    }

    if cfg!(windows) && resolve_ffmpeg(&app).is_none() {
        let _ = app.emit(
            "dali://media-tool-progress",
            serde_json::json!({ "stage": "ffmpeg", "message": "FFmpeg (kalite birleştirme & MP3) indiriliyor..." }),
        );
        let temp_zip = dir.join("ffmpeg-temp.zip");
        let temp_extract = dir.join("ffmpeg-extract");
        if temp_extract.exists() {
            let _ = std::fs::remove_dir_all(&temp_extract);
        }

        let btbn_url = "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip";
        let gyan_url = "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip";

        if let Err(primary_err) = download_to_file(&client, btbn_url, &temp_zip).await {
            let _ = app.emit(
                "dali://media-tool-progress",
                serde_json::json!({ "stage": "ffmpeg", "message": "Alternatif sunucudan FFmpeg indiriliyor..." }),
            );
            download_to_file(&client, gyan_url, &temp_zip).await.map_err(|fallback_err| {
                let _ = std::fs::remove_file(&temp_zip);
                format!("FFmpeg indirilemedi: {} / {}", primary_err, fallback_err)
            })?;
        }

        let _ = app.emit(
            "dali://media-tool-progress",
            serde_json::json!({ "stage": "extract", "message": "FFmpeg çıkarılıyor..." }),
        );

        let zip_str = temp_zip.to_string_lossy().replace('\'', "''");
        let ext_str = temp_extract.to_string_lossy().replace('\'', "''");
        let bin_str = dir.to_string_lossy().replace('\'', "''");
        let ps_script = format!(
            "Expand-Archive -Path '{}' -DestinationPath '{}' -Force; \
             $ff = Get-ChildItem -Path '{}' -Recurse -Filter 'ffmpeg.exe' | Select-Object -First 1; \
             if ($ff) {{ Copy-Item -Path $ff.FullName -Destination (Join-Path '{}' 'ffmpeg.exe') -Force }}; \
             $fp = Get-ChildItem -Path '{}' -Recurse -Filter 'ffprobe.exe' | Select-Object -First 1; \
             if ($fp) {{ Copy-Item -Path $fp.FullName -Destination (Join-Path '{}' 'ffprobe.exe') -Force }}",
            zip_str, ext_str, ext_str, bin_str, ext_str, bin_str
        );

        let mut cmd = Command::new("powershell");
        cmd.args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &ps_script]);
        apply_no_window(&mut cmd);
        let status = cmd
            .status()
            .map_err(|e| format!("FFmpeg çıkartma komutu çalıştırılamadı: {}", e))?;

        let _ = std::fs::remove_file(&temp_zip);
        let _ = std::fs::remove_dir_all(&temp_extract);

        if !status.success() {
            return Err("FFmpeg arşivi çıkartılamadı.".to_string());
        }
    }

    let _ = app.emit(
        "dali://media-tool-progress",
        serde_json::json!({ "stage": "done", "message": "Medya indirme altyapısı hazır." }),
    );

    Ok(check_media_tools(app))
}

fn parse_timestamp_seconds(raw: &str) -> Result<f64, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Zaman değeri boş olamaz.".to_string());
    }
    let parts: Vec<&str> = trimmed.split(':').collect();
    if parts.len() > 3 {
        return Err(format!("Geçersiz zaman formatı: '{}'. Örnek: 30 veya 1:15", trimmed));
    }

    let mut total_secs = 0.0_f64;
    for (idx, part) in parts.iter().enumerate() {
        let p = part.trim();
        if p.is_empty() {
            return Err(format!("Geçersiz zaman formatı: '{}'", trimmed));
        }
        let val: f64 = p
            .replace(',', ".")
            .parse()
            .map_err(|_| format!("Geçersiz sayısal zaman değeri: '{}'", trimmed))?;
        if !val.is_finite() || val < 0.0 {
            return Err(format!("Zaman değeri negatif olamaz: '{}'", trimmed));
        }
        if idx > 0 && val >= 60.0 {
            return Err(format!("Dakika/saniye 60'tan küçük olmalıdır: '{}'", trimmed));
        }
        total_secs = total_secs * 60.0 + val;
    }

    Ok(total_secs)
}

fn format_section_seconds(secs: f64) -> String {
    if (secs - secs.round()).abs() < 0.001 {
        format!("{}", secs.round() as u64)
    } else {
        format!("{:.2}", secs)
    }
}

fn format_section_label(secs: f64) -> String {
    let total = secs.round() as u64;
    let m = total / 60;
    let s = total % 60;
    if m > 0 {
        format!("{}m{:02}s", m, s)
    } else {
        format!("{}s", s)
    }
}

fn validate_media_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Lütfen geçerli bir video bağlantısı girin.".to_string());
    }
    let parsed = url::Url::parse(trimmed).map_err(|_| "Geçersiz URL formatı.".to_string())?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err("Yalnızca http:// veya https:// bağlantıları desteklenir.".to_string());
    }
    Ok(trimmed.to_string())
}

#[tauri::command]
pub async fn inspect_media_url(app: AppHandle, url: String) -> Result<MediaInspectResult, String> {
    let clean_url = validate_media_url(&url)?;
    let yt_dlp = resolve_yt_dlp(&app)
        .ok_or_else(|| "yt-dlp bulunamadı. Önce 'Altyapıyı Kur' butonuna basın.".to_string())?;

    let bin_path = bin_dir(&app).ok();
    tauri::async_runtime::spawn_blocking(move || {
        let mut cmd = Command::new(&yt_dlp);
        cmd.args(["--dump-single-json", "--no-playlist", "--no-warnings"]);
        if let Some(ref b) = bin_path {
            cmd.arg("--ffmpeg-location").arg(b);
        }
        cmd.arg(&clean_url);
        apply_no_window(&mut cmd);

        let output = cmd
            .output()
            .map_err(|e| format!("yt-dlp çalıştırılamadı: {}", e))?;

        if !output.status.success() {
            let err_txt = String::from_utf8_lossy(&output.stderr);
            return Err(format!(
                "Bağlantı çözümlenemedi: {}",
                err_txt.lines().last().unwrap_or("Bilinmeyen hata")
            ));
        }

        let json: serde_json::Value = serde_json::from_slice(&output.stdout)
            .map_err(|e| format!("Medya bilgisi ayrıştırılamadı: {}", e))?;

        let title = json["title"].as_str().unwrap_or("Başlıksız Medya").to_string();
        let uploader = json["uploader"]
            .as_str()
            .or_else(|| json["channel"].as_str())
            .unwrap_or("Bilinmeyen Kaynak")
            .to_string();
        let duration_seconds = json["duration"].as_f64();
        let thumbnail = json["thumbnail"].as_str().map(|s| s.to_string());
        let platform = json["extractor_key"]
            .as_str()
            .unwrap_or("Web")
            .to_string();
        let webpage_url = json["webpage_url"]
            .as_str()
            .unwrap_or(&clean_url)
            .to_string();

        let mut heights: Vec<u32> = Vec::new();
        if let Some(formats) = json["formats"].as_array() {
            for f in formats {
                let vcodec = f["vcodec"].as_str().unwrap_or("");
                if vcodec == "none" {
                    continue;
                }
                if let Some(h) = f["height"].as_u64() {
                    let effective = match f["width"].as_u64() {
                        Some(w) if w > 0 => std::cmp::min(w, h) as u32,
                        _ => h as u32,
                    };
                    if effective >= 240 && !heights.contains(&effective) {
                        heights.push(effective);
                    }
                }
            }
        }
        heights.sort_unstable_by(|a, b| b.cmp(a));

        Ok(MediaInspectResult {
            title,
            uploader,
            duration_seconds,
            thumbnail,
            platform,
            webpage_url,
            available_heights: heights,
        })
    })
    .await
    .map_err(|e| format!("İşlem hatası: {}", e))?
}

#[tauri::command]
pub async fn download_media(
    app: AppHandle,
    request: MediaDownloadRequest,
) -> Result<MediaDownloadProgressPayload, String> {
    let clean_url = validate_media_url(&request.url)?;
    let yt_dlp = resolve_yt_dlp(&app)
        .ok_or_else(|| "yt-dlp bulunamadı. Önce 'Altyapıyı Kur' butonuna basın.".to_string())?;
    let has_ffmpeg = resolve_ffmpeg(&app).is_some();
    let bin_path = bin_dir(&app).ok();

    let out_dir = request
        .output_dir
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(default_downloads_path(&app)));
    std::fs::create_dir_all(&out_dir).map_err(|e| format!("Klasör oluşturulamadı: {}", e))?;

    let start_opt = request
        .start_time
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(parse_timestamp_seconds)
        .transpose()?;
    let end_opt = request
        .end_time
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(parse_timestamp_seconds)
        .transpose()?;

    if let (Some(s), Some(e)) = (start_opt, end_opt) {
        if e <= s {
            return Err("Bitiş zamanı başlangıç zamanından büyük olmalıdır.".to_string());
        }
    }

    let section_spec: Option<(String, String)> = if start_opt.is_some() || end_opt.is_some() {
        if !has_ffmpeg {
            return Err("Belirli saniye aralığını indirmek için FFmpeg gereklidir. Lütfen 'Altyapıyı Otomatik Kur' ile kurun.".to_string());
        }
        let s_val = start_opt.unwrap_or(0.0);
        let section_arg = match end_opt {
            Some(e_val) => format!("*{}-{}", format_section_seconds(s_val), format_section_seconds(e_val)),
            None => format!("*{}-inf", format_section_seconds(s_val)),
        };
        let label = match end_opt {
            Some(e_val) => format!("[{}-{}]", format_section_label(s_val), format_section_label(e_val)),
            None => format!("[{}-son]", format_section_label(s_val)),
        };
        Some((section_arg, label))
    } else {
        None
    };

    let app_clone = app.clone();
    let req_id = request.id.clone();

    tauri::async_runtime::spawn_blocking(move || {
        let output_template = match &section_spec {
            Some((_, label)) => format!("%(title).115B {}.%(ext)s", label),
            None => "%(title).140B.%(ext)s".to_string(),
        };

        let mut args: Vec<String> = vec![
            "--no-playlist".to_string(),
            "--newline".to_string(),
            "--progress".to_string(),
            "--progress-template".to_string(),
            "download:DALI_PROG|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s".to_string(),
            "--print".to_string(),
            "after_move:DALI_FILE|%(filepath)s".to_string(),
            "-P".to_string(),
            out_dir.to_string_lossy().to_string(),
            "-o".to_string(),
            output_template,
        ];

        if let Some((ref section_arg, _)) = section_spec {
            args.push("--download-sections".to_string());
            args.push(section_arg.clone());
            args.push("--force-keyframes-at-cuts".to_string());
        }

        if let Some(ref b) = bin_path {
            args.push("--ffmpeg-location".to_string());
            args.push(b.to_string_lossy().to_string());
        }

        match request.mode.as_str() {
            "audio_only" => {
                args.push("-x".to_string());
                if has_ffmpeg {
                    args.push("--audio-format".to_string());
                    args.push("mp3".to_string());
                    let q = match request.quality.as_str() {
                        "320k" => "0",
                        "192k" => "2",
                        "128k" => "5",
                        _ => "0",
                    };
                    args.push("--audio-quality".to_string());
                    args.push(q.to_string());
                }
            }
            "video_only" => {
                let fmt = match request.quality.as_str() {
                    "2160" | "1440" | "1080" | "720" | "480" | "360" => {
                        format!("bestvideo[height<={}][ext=mp4]/bestvideo[height<={}]/bestvideo", request.quality, request.quality)
                    }
                    _ => "bestvideo[ext=mp4]/bestvideo".to_string(),
                };
                args.push("-f".to_string());
                args.push(fmt);
            }
            _ => {
                // video_audio
                let fmt = match request.quality.as_str() {
                    "2160" | "1440" | "1080" | "720" | "480" | "360" => {
                        if has_ffmpeg {
                            format!(
                                "bestvideo[height<={}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<={}]+bestaudio/best[height<={}]",
                                request.quality, request.quality, request.quality
                            )
                        } else {
                            format!("best[height<={}][ext=mp4]/best[height<={}]", request.quality, request.quality)
                        }
                    }
                    _ => {
                        if has_ffmpeg {
                            "bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best".to_string()
                        } else {
                            "best[ext=mp4]/best".to_string()
                        }
                    }
                };
                args.push("-f".to_string());
                args.push(fmt);
                if has_ffmpeg {
                    args.push("--merge-output-format".to_string());
                    args.push("mp4".to_string());
                }
            }
        }

        if request.strip_metadata {
            args.push("--no-embed-metadata".to_string());
            args.push("--no-embed-chapters".to_string());
            args.push("--no-embed-thumbnail".to_string());
            args.push("--no-write-info-json".to_string());
            args.push("--no-write-description".to_string());
            if has_ffmpeg {
                args.push("--postprocessor-args".to_string());
                args.push("ffmpeg:-map_metadata -1 -map_chapters -1".to_string());
            }
        }

        args.push(clean_url);

        let mut cmd = Command::new(&yt_dlp);
        cmd.args(&args)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        apply_no_window(&mut cmd);

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("İndirme başlatılamadı: {}", e))?;

        let mut final_file: Option<String> = None;
        if let Some(stdout) = child.stdout.take() {
            let reader = BufReader::new(stdout);
            for line in reader.lines().map_while(Result::ok) {
                if let Some(rest) = line.strip_prefix("DALI_PROG|") {
                    let parts: Vec<&str> = rest.split('|').collect();
                    let pct = parts
                        .first()
                        .unwrap_or(&"0")
                        .trim()
                        .trim_end_matches('%')
                        .parse::<f64>()
                        .unwrap_or(0.0);
                    let speed = parts.get(1).unwrap_or(&"").trim().to_string();
                    let eta = parts.get(2).unwrap_or(&"").trim().to_string();

                    let payload = MediaDownloadProgressPayload {
                        id: req_id.clone(),
                        percent: pct,
                        speed,
                        eta,
                        status: if pct >= 99.5 { "processing".to_string() } else { "downloading".to_string() },
                        file_path: None,
                        error: None,
                    };
                    let _ = app_clone.emit("dali://media-download-progress", &payload);
                } else if let Some(path_str) = line.strip_prefix("DALI_FILE|") {
                    final_file = Some(path_str.trim().to_string());
                }
            }
        }

        let status = child.wait().map_err(|e| format!("İndirme beklenemedi: {}", e))?;
        if !status.success() {
            let mut err_msg = String::new();
            if let Some(mut stderr) = child.stderr.take() {
                use std::io::Read;
                let _ = stderr.read_to_string(&mut err_msg);
            }
            let last_line = err_msg.lines().last().unwrap_or("İndirme başarısız.").to_string();
            let fail_payload = MediaDownloadProgressPayload {
                id: req_id.clone(),
                percent: 0.0,
                speed: String::new(),
                eta: String::new(),
                status: "error".to_string(),
                file_path: None,
                error: Some(last_line.clone()),
            };
            let _ = app_clone.emit("dali://media-download-progress", &fail_payload);
            return Err(last_line);
        }

        let done_payload = MediaDownloadProgressPayload {
            id: req_id,
            percent: 100.0,
            speed: String::new(),
            eta: String::new(),
            status: "done".to_string(),
            file_path: final_file,
            error: None,
        };
        let _ = app_clone.emit("dali://media-download-progress", &done_payload);
        Ok(done_payload)
    })
    .await
    .map_err(|e| format!("İndirme iş parçacığı hatası: {}", e))?
}

#[tauri::command]
pub fn open_media_path(path: String, reveal: bool) -> Result<(), String> {
    let target = Path::new(path.trim());
    if !target.exists() {
        return Err("Dosya veya klasör bulunamadı.".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new("explorer.exe");
        if reveal && target.is_file() {
            cmd.arg(format!("/select,{}", target.to_string_lossy()));
        } else {
            cmd.arg(target);
        }
        cmd.spawn().map_err(|e| e.to_string())?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = reveal;
        Command::new("xdg-open")
            .arg(target)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_valid_timestamps() {
        assert_eq!(parse_timestamp_seconds("30").unwrap(), 30.0);
        assert_eq!(parse_timestamp_seconds("1:15").unwrap(), 75.0);
        assert_eq!(parse_timestamp_seconds("01:02:03").unwrap(), 3723.0);
        assert!((parse_timestamp_seconds("30.5").unwrap() - 30.5).abs() < 1e-6);
    }

    #[test]
    fn rejects_invalid_timestamps() {
        assert!(parse_timestamp_seconds("").is_err());
        assert!(parse_timestamp_seconds("-5").is_err());
        assert!(parse_timestamp_seconds("1:65").is_err());
        assert!(parse_timestamp_seconds("abc").is_err());
    }
}
