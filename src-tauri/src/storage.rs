//! Workspace persistence: one JSON document in the app's data folder.
//!
//! Writes are atomic (write to a temp file, flush, then rename over the old file)
//! and the previous version is kept as `workspace.backup.json`, so a crash or power
//! loss can never leave the user with a half-written workspace.

use std::fs;
use std::io::Write;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

const FILE: &str = "workspace.json";
const BACKUP: &str = "workspace.backup.json";
const MAX_BYTES: usize = 64 * 1024 * 1024;

pub(crate) fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Could not locate the app data folder: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Could not create {}: {e}", dir.display()))?;
    Ok(dir)
}

/// Returns the saved workspace JSON, or `None` on first launch.
/// Falls back to the backup copy if the main file is unreadable or corrupt.
#[tauri::command]
pub fn load_workspace(app: AppHandle) -> Result<Option<String>, String> {
    let dir = data_dir(&app)?;
    for name in [FILE, BACKUP] {
        let path = dir.join(name);
        match fs::read_to_string(&path) {
            Ok(text) if serde_json::from_str::<serde_json::Value>(&text).is_ok() => return Ok(Some(text)),
            Ok(_) => eprintln!("[storage] {} is not valid JSON, trying the backup", path.display()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => return Err(format!("Could not read {}: {e}", path.display())),
        }
    }
    Ok(None)
}

/// Atomically replaces the workspace file with `json`.
#[tauri::command]
pub fn save_workspace(app: AppHandle, json: String) -> Result<(), String> {
    if json.len() > MAX_BYTES {
        return Err("The workspace is larger than 64 MB and was not saved.".into());
    }
    serde_json::from_str::<serde_json::Value>(&json).map_err(|e| format!("Refusing to save invalid JSON: {e}"))?;
    let dir = data_dir(&app)?;
    let path = dir.join(FILE);
    let tmp = dir.join("workspace.json.tmp");
    {
        let mut f = fs::File::create(&tmp).map_err(|e| format!("Could not write {}: {e}", tmp.display()))?;
        f.write_all(json.as_bytes()).map_err(|e| format!("Could not write the workspace: {e}"))?;
        f.sync_all().map_err(|e| format!("Could not flush the workspace to disk: {e}"))?;
    }
    if path.exists() {
        let _ = fs::copy(&path, dir.join(BACKUP));
    }
    fs::rename(&tmp, &path).map_err(|e| format!("Could not replace the workspace file: {e}"))?;
    Ok(())
}

/// Absolute path of the data folder, shown in Settings so users can find their data.
#[tauri::command]
pub fn workspace_location(app: AppHandle) -> Result<String, String> {
    Ok(data_dir(&app)?.join(FILE).display().to_string())
}
