use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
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
}

#[derive(Debug, Clone, Deserialize)]
pub struct WorkspaceLaunchRequest {
    #[serde(default)]
    pub urls: Vec<WorkspaceUrlLaunch>,
    #[serde(default)]
    pub folders: Vec<WorkspacePathLaunch>,
    #[serde(default)]
    pub files: Vec<WorkspacePathLaunch>,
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
fn shell_open_target(target: &str) -> Result<(), String> {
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

    let code = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            op.as_ptr(),
            file.as_ptr(),
            std::ptr::null(),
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
fn shell_open_target(_target: &str) -> Result<(), String> {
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
        shell_open_target(u)?;
    }
    Ok(())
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

        // 3. Open local files (Excel, Word, PDF, etc.) via ShellExecuteW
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
            match shell_open_target(trimmed) {
                Ok(_) => opened_count += 1,
                Err(reason) => failed.push(WorkspaceLaunchFailure {
                    label: file.label,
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
