//! Daily backups and file attachments, kept in the app's data folder.

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

use crate::storage::data_dir;

const MAX_ATTACHMENT: u64 = 200 * 1024 * 1024;

fn backup_dir(app: &AppHandle, custom: Option<String>) -> Result<PathBuf, String> {
    let dir = match custom.filter(|s| !s.trim().is_empty()) {
        Some(p) => PathBuf::from(p),
        None => data_dir(app)?.join("backups"),
    };
    fs::create_dir_all(&dir).map_err(|e| format!("Could not create {}: {e}", dir.display()))?;
    Ok(dir)
}

fn modified_ms(p: &Path) -> u64 {
    fs::metadata(p).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0)
}

#[derive(Serialize)]
pub struct BackupInfo { name: String, path: String, size: u64, modified: u64 }

#[tauri::command]
pub fn default_backup_dir(app: AppHandle) -> Result<String, String> {
    Ok(backup_dir(&app, None)?.display().to_string())
}

/// Copies the current workspace to `<dir>/studentos-<date>.json` and keeps the newest `keep` backups.
#[tauri::command]
pub fn backup_now(app: AppHandle, dir: Option<String>, date: String, keep: usize) -> Result<String, String> {
    let src = data_dir(&app)?.join("workspace.json");
    if !src.exists() {
        return Err("There is nothing to back up yet.".into());
    }
    let safe: String = date.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').collect();
    let dir = backup_dir(&app, dir)?;
    let dest = dir.join(format!("studentos-{safe}.json"));
    fs::copy(&src, &dest).map_err(|e| format!("Could not write {}: {e}", dest.display()))?;
    let mut all: Vec<PathBuf> = fs::read_dir(&dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("studentos-") && n.ends_with(".json")))
        .collect();
    all.sort_by_key(|p| std::cmp::Reverse(modified_ms(p)));
    for old in all.into_iter().skip(keep.max(1)) {
        let _ = fs::remove_file(old);
    }
    Ok(dest.display().to_string())
}

#[tauri::command]
pub fn list_backups(app: AppHandle, dir: Option<String>) -> Result<Vec<BackupInfo>, String> {
    let dir = backup_dir(&app, dir)?;
    let mut out: Vec<BackupInfo> = fs::read_dir(&dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .filter_map(|e| {
            let p = e.path();
            let name = p.file_name()?.to_str()?.to_string();
            if !(name.starts_with("studentos-") && name.ends_with(".json")) {
                return None;
            }
            Some(BackupInfo { size: e.metadata().map(|m| m.len()).unwrap_or(0), modified: modified_ms(&p), path: p.display().to_string(), name })
        })
        .collect();
    out.sort_by(|a, b| b.modified.cmp(&a.modified));
    Ok(out)
}

/// Reads a backup file (JSON only) so the UI can validate and restore it.
#[tauri::command]
pub fn read_backup(path: String) -> Result<String, String> {
    let p = PathBuf::from(&path);
    if p.extension().and_then(|e| e.to_str()) != Some("json") {
        return Err("Only .json backups can be restored.".into());
    }
    if fs::metadata(&p).map(|m| m.len()).unwrap_or(u64::MAX) > 64 * 1024 * 1024 {
        return Err("That file is too large to be a StudentOS backup.".into());
    }
    fs::read_to_string(&p).map_err(|e| format!("Could not read {}: {e}", p.display()))
}

#[derive(Serialize)]
pub struct Attachment { id: String, name: String, size: u64 }

fn files_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = data_dir(app)?.join("files");
    fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

fn attachment(app: &AppHandle, id: &str) -> Result<PathBuf, String> {
    if id.contains(['/', '\\']) || id.contains("..") || id.is_empty() {
        return Err("Invalid attachment.".into());
    }
    Ok(files_dir(app)?.join(id))
}

/// Copies a file into StudentOS's own folder so it stays available even if the original moves.
#[tauri::command]
pub fn attach_file(app: AppHandle, src: String) -> Result<Attachment, String> {
    let src = PathBuf::from(src);
    let meta = fs::metadata(&src).map_err(|e| format!("Could not read {}: {e}", src.display()))?;
    if !meta.is_file() {
        return Err("Choose a file, not a folder.".into());
    }
    if meta.len() > MAX_ATTACHMENT {
        return Err("Files over 200 MB can't be attached.".into());
    }
    let name = src.file_name().and_then(|n| n.to_str()).unwrap_or("file").to_string();
    let clean: String = name.chars().map(|c| if c.is_alphanumeric() || ".-_ ()".contains(c) { c } else { '_' }).collect();
    let stamp = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    let id = format!("{stamp:x}-{clean}");
    fs::copy(&src, files_dir(&app)?.join(&id)).map_err(|e| format!("Could not copy the file: {e}"))?;
    Ok(Attachment { id, name, size: meta.len() })
}

#[tauri::command]
pub fn attachment_path(app: AppHandle, id: String) -> Result<String, String> {
    Ok(attachment(&app, &id)?.display().to_string())
}

#[tauri::command]
pub fn open_attachment(app: AppHandle, id: String) -> Result<(), String> {
    let p = attachment(&app, &id)?;
    app.opener().open_path(p.display().to_string(), None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn remove_attachment(app: AppHandle, id: String) -> Result<(), String> {
    let p = attachment(&app, &id)?;
    if p.exists() {
        fs::remove_file(p).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn open_folder(app: AppHandle, path: String) -> Result<(), String> {
    app.opener().open_path(path, None::<&str>).map_err(|e| e.to_string())
}
