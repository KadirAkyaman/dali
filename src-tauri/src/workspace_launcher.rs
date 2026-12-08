use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};
use std::process::Command;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BrowserProfileInfo {
    pub browser: String,       // "chrome" | "edge"
    pub browser_label: String, // "Google Chrome" | "Microsoft Edge"
    pub directory: String,     // "Default", "Profile 1", ...
    pub name: String,          // Profile display name
    pub email: Option<String>, // Associated account email if available
    pub display_label: String, // Ready-to-show label in dropdown
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstalledAppInfo {
    pub name: String,
    pub path: String,
    pub source: String, // "Başlat Menüsü" | "Uygulama"
}

#[derive(Debug, Clone, Deserialize)]
pub struct WorkspaceUrlLaunch {
    pub label: String,
    pub url: String,
    #[serde(default)]
    pub browser: Option<String>, // "default" | "chrome" | "edge"
    #[serde(default)]
    pub profile_directory: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct WorkspacePathLaunch {
    pub label: String,
    pub path: String,
    #[serde(default)]
    pub args: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct WorkspaceLaunchRequest {
    #[serde(default)]
    pub urls: Vec<WorkspaceUrlLaunch>,
    #[serde(default)]
    pub folders: Vec<WorkspacePathLaunch>,
    #[serde(default)]
    pub files: Vec<WorkspacePathLaunch>,
    #[serde(default)]
    pub apps: Vec<WorkspacePathLaunch>,
    #[serde(default)]
    pub commands: Vec<WorkspacePathLaunch>,
}

#[derive(Debug, Clone, Serialize)]
pub struct WorkspaceLaunchFailure {
    pub label: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct WorkspaceLaunchResult {
    pub opened_count: usize,
    pub failed: Vec<WorkspaceLaunchFailure>,
}

#[cfg(target_os = "windows")]
fn find_browser_exe(browser: &str) -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    let local_app_data = std::env::var("LOCALAPPDATA").ok().map(PathBuf::from);
    let program_files = std::env::var("PROGRAMFILES")
        .ok()
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(r"C:\Program Files"));
    let program_files_x86 = std::env::var("PROGRAMFILES(X86)")
        .ok()
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(r"C:\Program Files (x86)"));

    match browser {
        "chrome" => {
            candidates.push(program_files.join(r"Google\Chrome\Application\chrome.exe"));
            candidates.push(program_files_x86.join(r"Google\Chrome\Application\chrome.exe"));
            if let Some(lad) = local_app_data {
                candidates.push(lad.join(r"Google\Chrome\Application\chrome.exe"));
            }
        }
        "edge" => {
            candidates.push(program_files_x86.join(r"Microsoft\Edge\Application\msedge.exe"));
            candidates.push(program_files.join(r"Microsoft\Edge\Application\msedge.exe"));
            if let Some(lad) = local_app_data {
                candidates.push(lad.join(r"Microsoft\Edge\Application\msedge.exe"));
            }
        }
        _ => {}
    }

    candidates.into_iter().find(|p| p.is_file())
}

#[cfg(not(target_os = "windows"))]
fn find_browser_exe(_browser: &str) -> Option<PathBuf> {
    None
}

fn read_chromium_profiles(
    browser: &str,
    browser_label: &str,
    local_state_path: &Path,
) -> Vec<BrowserProfileInfo> {
    let raw = match std::fs::read_to_string(local_state_path) {
        Ok(s) => s,
        Err(_) => return Vec::new(),
    };
    let json: serde_json::Value = match serde_json::from_str(&raw) {
        Ok(v) => v,
        Err(_) => return Vec::new(),
    };

    let cache = match json
        .get("profile")
        .and_then(|p| p.get("info_cache"))
        .and_then(|c| c.as_object())
    {
        Some(obj) => obj,
        None => return Vec::new(),
    };

    let mut profiles: Vec<BrowserProfileInfo> = Vec::new();
    for (dir, info) in cache {
        if dir.eq_ignore_ascii_case("System Profile") || dir.eq_ignore_ascii_case("Guest Profile") {
            continue;
        }
        let name = info
            .get("name")
            .and_then(|v| v.as_str())
            .filter(|s| !s.trim().is_empty())
            .or_else(|| {
                info.get("shortcut_name")
                    .and_then(|v| v.as_str())
                    .filter(|s| !s.trim().is_empty())
            })
            .or_else(|| {
                info.get("gaia_name")
                    .and_then(|v| v.as_str())
                    .filter(|s| !s.trim().is_empty())
            })
            .unwrap_or(dir)
            .trim()
            .to_string();

        let email = info
            .get("user_name")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let display_label = match &email {
            Some(mail) if !name.eq_ignore_ascii_case(mail) => {
                format!("{} · {} ({})", browser_label, name, mail)
            }
            _ => format!("{} · {}", browser_label, name),
        };

        profiles.push(BrowserProfileInfo {
            browser: browser.to_string(),
            browser_label: browser_label.to_string(),
            directory: dir.clone(),
            name,
            email,
            display_label,
        });
    }

    profiles.sort_by(|a, b| {
        let a_default = a.directory == "Default";
        let b_default = b.directory == "Default";
        b_default
            .cmp(&a_default)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    profiles
}

#[tauri::command]
pub async fn list_browser_profiles() -> Vec<BrowserProfileInfo> {
    #[cfg(target_os = "windows")]
    {
        let mut results = Vec::new();
        if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
            let base = PathBuf::from(local_app_data);
            let chrome_state = base.join(r"Google\Chrome\User Data\Local State");
            if chrome_state.is_file() {
                results.extend(read_chromium_profiles("chrome", "Chrome", &chrome_state));
            }
            let edge_state = base.join(r"Microsoft\Edge\User Data\Local State");
            if edge_state.is_file() {
                results.extend(read_chromium_profiles("edge", "Edge", &edge_state));
            }
        }
        results
    }

    #[cfg(not(target_os = "windows"))]
    {
        Vec::new()
    }
}

#[cfg(target_os = "windows")]
fn collect_lnk_shortcuts(dir: &Path, depth: usize, out: &mut Vec<InstalledAppInfo>) {
    if depth > 3 || !dir.is_dir() {
        return;
    }
    let entries = match std::fs::read_dir(dir) {
        Ok(rd) => rd,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect_lnk_shortcuts(&path, depth + 1, out);
        } else if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
            if ext.eq_ignore_ascii_case("lnk") || ext.eq_ignore_ascii_case("appref-ms") {
                if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                    let lower = stem.to_lowercase();
                    if lower.contains("uninstall")
                        || lower.contains("kaldır")
                        || lower.contains("readme")
                        || lower.contains("help")
                        || lower.contains("yardım")
                        || lower.contains("updater")
                    {
                        continue;
                    }
                    out.push(InstalledAppInfo {
                        name: stem.trim().to_string(),
                        path: path.to_string_lossy().to_string(),
                        source: "Başlat Menüsü".to_string(),
                    });
                }
            }
        }
    }
}

#[tauri::command]
pub async fn list_installed_apps() -> Vec<InstalledAppInfo> {
    #[cfg(target_os = "windows")]
    {
        tauri::async_runtime::spawn_blocking(|| {
            let mut raw_apps = Vec::new();
            if let Ok(app_data) = std::env::var("APPDATA") {
                collect_lnk_shortcuts(
                    &PathBuf::from(app_data).join(r"Microsoft\Windows\Start Menu\Programs"),
                    0,
                    &mut raw_apps,
                );
            }
            if let Ok(program_data) = std::env::var("ProgramData") {
                collect_lnk_shortcuts(
                    &PathBuf::from(program_data).join(r"Microsoft\Windows\Start Menu\Programs"),
                    0,
                    &mut raw_apps,
                );
            }

            let mut seen = HashSet::new();
            let mut deduped = Vec::new();
            for item in raw_apps {
                let key = item.name.to_lowercase();
                if seen.insert(key) {
                    deduped.push(item);
                }
            }
            deduped.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
            deduped
        })
        .await
        .unwrap_or_default()
    }

    #[cfg(not(target_os = "windows"))]
    {
        Vec::new()
    }
}

fn normalize_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("URL boş olamaz".to_string());
    }
    let with_scheme = if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        trimmed.to_string()
    } else {
        format!("https://{}", trimmed)
    };
    let parsed = url::Url::parse(&with_scheme).map_err(|_| "Geçersiz web adresi".to_string())?;
    match parsed.scheme() {
        "http" | "https" => Ok(parsed.to_string()),
        _ => Err("Sadece http/https adresleri desteklenir".to_string()),
    }
}

#[cfg(target_os = "windows")]
fn shell_open_target_with_args(target: &str, args: Option<&str>) -> Result<(), String> {
    use std::ffi::c_void;
    use std::os::windows::ffi::OsStrExt;

    #[link(name = "shell32")]
    extern "system" {
        fn ShellExecuteW(
            hwnd: *mut c_void,
            lp_operation: *const u16,
            lp_file: *const u16,
            lp_parameters: *const u16,
            lp_directory: *const u16,
            n_show_cmd: i32,
        ) -> isize;
    }

    let op: Vec<u16> = std::ffi::OsStr::new("open")
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let file: Vec<u16> = std::ffi::OsStr::new(target)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let params_vec: Option<Vec<u16>> = args
        .map(|a| a.trim())
        .filter(|a| !a.is_empty())
        .map(|a| {
            std::ffi::OsStr::new(a)
                .encode_wide()
                .chain(std::iter::once(0))
                .collect()
        });

    let params_ptr = params_vec
        .as_ref()
        .map(|v| v.as_ptr())
        .unwrap_or(std::ptr::null());

    let code = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            op.as_ptr(),
            file.as_ptr(),
            params_ptr,
            std::ptr::null(),
            1, // SW_SHOWNORMAL
        )
    };
    if code <= 32 {
        Err(format!("Açılamadı (Windows hata kodu: {})", code))
    } else {
        Ok(())
    }
}

#[cfg(not(target_os = "windows"))]
fn shell_open_target_with_args(_target: &str, _args: Option<&str>) -> Result<(), String> {
    Err("Bu özellik yalnızca Windows'ta desteklenir".to_string())
}

fn spawn_browser_urls(
    browser: &str,
    profile_dir: Option<&str>,
    urls: &[String],
) -> Result<(), String> {
    if urls.is_empty() {
        return Ok(());
    }

    if (browser == "chrome" || browser == "edge") && find_browser_exe(browser).is_some() {
        let exe = find_browser_exe(browser).unwrap();
        let mut cmd = Command::new(exe);
        if let Some(dir) = profile_dir.filter(|d| !d.trim().is_empty()) {
            cmd.arg(format!("--profile-directory={}", dir.trim()));
        }
        for u in urls {
            cmd.arg(u);
        }
        #[cfg(target_os = "windows")]
        {
            cmd.creation_flags(CREATE_NO_WINDOW);
        }
        cmd.spawn()
            .map_err(|e| format!("Tarayıcı başlatılamadı: {}", e))?;
        return Ok(());
    }

    for u in urls {
        shell_open_target_with_args(u, None)?;
    }
    Ok(())
}

fn split_simple_args(args_str: &str) -> Vec<String> {
    let mut result = Vec::new();
    let mut current = String::new();
    let mut in_quotes = false;
    for ch in args_str.chars() {
        if ch == '"' {
            in_quotes = !in_quotes;
        } else if ch.is_whitespace() && !in_quotes {
            if !current.is_empty() {
                result.push(std::mem::take(&mut current));
            }
        } else {
            current.push(ch);
        }
    }
    if !current.is_empty() {
        result.push(current);
    }
    result
}

#[tauri::command]
pub async fn launch_workspace_pack(
    request: WorkspaceLaunchRequest,
) -> Result<WorkspaceLaunchResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut opened_count: usize = 0;
        let mut failed: Vec<WorkspaceLaunchFailure> = Vec::new();

        // 1. Group URLs by (browser, profile_directory) so tabs for the same Chrome user open together!
        let mut url_groups: BTreeMap<(String, String), Vec<(String, String)>> = BTreeMap::new();
        for item in request.urls {
            match normalize_url(&item.url) {
                Ok(clean_url) => {
                    let browser = item
                        .browser
                        .unwrap_or_else(|| "default".to_string())
                        .to_lowercase();
                    let profile = item.profile_directory.unwrap_or_default().trim().to_string();
                    url_groups
                        .entry((browser, profile))
                        .or_default()
                        .push((item.label, clean_url));
                }
                Err(reason) => {
                    failed.push(WorkspaceLaunchFailure {
                        label: item.label,
                        reason,
                    });
                }
            }
        }

        for ((browser, profile), entries) in url_groups {
            let urls: Vec<String> = entries.iter().map(|(_, u)| u.clone()).collect();
            let profile_opt = if profile.is_empty() {
                None
            } else {
                Some(profile.as_str())
            };
            match spawn_browser_urls(&browser, profile_opt, &urls) {
                Ok(_) => opened_count += urls.len(),
                Err(reason) => {
                    for (label, _) in entries {
                        failed.push(WorkspaceLaunchFailure {
                            label,
                            reason: reason.clone(),
                        });
                    }
                }
            }
        }

        // 2. Open local folders in Windows Explorer
        for folder in request.folders {
            let trimmed = folder.path.trim();
            let path = Path::new(trimmed);
            if trimmed.is_empty() || !path.exists() {
                failed.push(WorkspaceLaunchFailure {
                    label: folder.label,
                    reason: "Klasör bulunamadı".to_string(),
                });
                continue;
            }
            #[cfg(target_os = "windows")]
            {
                let mut cmd = Command::new("explorer.exe");
                cmd.arg(trimmed);
                match cmd.spawn() {
                    Ok(_) => opened_count += 1,
                    Err(e) => failed.push(WorkspaceLaunchFailure {
                        label: folder.label,
                        reason: e.to_string(),
                    }),
                }
            }
            #[cfg(not(target_os = "windows"))]
            {
                failed.push(WorkspaceLaunchFailure {
                    label: folder.label,
                    reason: "Desteklenmiyor".to_string(),
                });
            }
        }

        // 3. Open local files & PC notes via ShellExecuteW (or with custom editor if args holds app path)
        for file in request.files {
            let trimmed = file.path.trim();
            let path = Path::new(trimmed);
            if trimmed.is_empty() || !path.exists() {
                failed.push(WorkspaceLaunchFailure {
                    label: file.label,
                    reason: "Dosya bulunamadı".to_string(),
                });
                continue;
            }
            match shell_open_target_with_args(trimmed, file.args.as_deref()) {
                Ok(_) => opened_count += 1,
                Err(reason) => failed.push(WorkspaceLaunchFailure {
                    label: file.label,
                    reason,
                }),
            }
        }

        // 4. Launch Desktop Applications (.exe, .lnk, .bat, etc.)
        for app in request.apps {
            let trimmed = app.path.trim();
            if trimmed.is_empty() {
                failed.push(WorkspaceLaunchFailure {
                    label: app.label,
                    reason: "Uygulama yolu boş".to_string(),
                });
                continue;
            }
            let path = Path::new(trimmed);
            let ext = path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.to_lowercase())
                .unwrap_or_default();

            if path.is_file() && ext == "exe" {
                let mut cmd = Command::new(trimmed);
                if let Some(arg_str) = app.args.as_deref().map(|s| s.trim()).filter(|s| !s.is_empty()) {
                    for arg in split_simple_args(arg_str) {
                        cmd.arg(arg);
                    }
                }
                #[cfg(target_os = "windows")]
                {
                    cmd.creation_flags(CREATE_NO_WINDOW);
                }
                match cmd.spawn() {
                    Ok(_) => opened_count += 1,
                    Err(e) => failed.push(WorkspaceLaunchFailure {
                        label: app.label,
                        reason: e.to_string(),
                    }),
                }
            } else {
                match shell_open_target_with_args(trimmed, app.args.as_deref()) {
                    Ok(_) => opened_count += 1,
                    Err(reason) => failed.push(WorkspaceLaunchFailure {
                        label: app.label,
                        reason,
                    }),
                }
            }
        }

        // 5. Custom URIs (obsidian://, vscode://, mailto:, etc.) or shell targets
        for cmd_item in request.commands {
            let trimmed = cmd_item.path.trim();
            if trimmed.is_empty() {
                continue;
            }
            match shell_open_target_with_args(trimmed, cmd_item.args.as_deref()) {
                Ok(_) => opened_count += 1,
                Err(reason) => failed.push(WorkspaceLaunchFailure {
                    label: cmd_item.label,
                    reason,
                }),
            }
        }

        WorkspaceLaunchResult {
            opened_count,
            failed,
        }
    })
    .await
    .map_err(|e| e.to_string())
}
