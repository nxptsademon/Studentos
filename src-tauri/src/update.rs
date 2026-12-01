//! Update check against GitHub Releases, and installing a downloaded installer.

use serde::Serialize;
use std::io::Read;
use tauri::AppHandle;

const LATEST: &str = "https://api.github.com/repos/nxptsademon/Studentos/releases/latest";

#[derive(Serialize)]
pub struct UpdateInfo { version: String, notes: String, url: String, page: String }

fn parse(v: &str) -> Vec<u64> {
    v.trim_start_matches('v').split(['.', '-']).take(3).map(|x| x.parse().unwrap_or(0)).collect()
}

/// Returns the latest release if it is newer than `current`.
#[tauri::command]
pub async fn check_update(current: String) -> Result<Option<UpdateInfo>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let body: serde_json::Value = ureq::get(LATEST)
            .set("User-Agent", "StudentOS-updater")
            .set("Accept", "application/vnd.github+json")
            .call()
            .map_err(|e| format!("Couldn't reach GitHub: {e}"))?
            .into_json()
            .map_err(|e| e.to_string())?;
        let tag = body["tag_name"].as_str().unwrap_or_default().to_string();
        if tag.is_empty() || parse(&tag) <= parse(&current) {
            return Ok(None);
        }
        let url = body["assets"].as_array().and_then(|a| {
            a.iter().find(|x| x["name"].as_str() == Some("StudentOS-Setup.exe")).and_then(|x| x["browser_download_url"].as_str())
        });
        Ok(url.map(|u| UpdateInfo {
            version: tag.trim_start_matches('v').to_string(),
            notes: body["body"].as_str().unwrap_or_default().chars().take(2000).collect(),
            url: u.to_string(),
            page: body["html_url"].as_str().unwrap_or_default().to_string(),
        }))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Downloads the installer, starts it and quits so it can replace the app.
#[tauri::command]
pub async fn install_update(app: AppHandle, url: String) -> Result<(), String> {
    if !url.starts_with("https://github.com/nxptsademon/Studentos/releases/download/") {
        return Err("Unexpected download address.".into());
    }
    let path = tauri::async_runtime::spawn_blocking(move || -> Result<std::path::PathBuf, String> {
        let resp = ureq::get(&url).set("User-Agent", "StudentOS-updater").call().map_err(|e| format!("Download failed: {e}"))?;
        let mut bytes = Vec::new();
        resp.into_reader().take(300 * 1024 * 1024).read_to_end(&mut bytes).map_err(|e| e.to_string())?;
        if bytes.len() < 100_000 {
            return Err("The download looks incomplete.".into());
        }
        let path = std::env::temp_dir().join("StudentOS-Setup.exe");
        std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
        Ok(path)
    })
    .await
    .map_err(|e| e.to_string())??;
    std::process::Command::new(&path).spawn().map_err(|e| format!("Couldn't start the installer: {e}"))?;
    app.exit(0);
    Ok(())
}
