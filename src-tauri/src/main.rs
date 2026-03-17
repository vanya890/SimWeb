// ==========================================
// EduRoboSim — Tauri Backend
// Handles file I/O and native system integration
// ==========================================

#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]

use std::fs;
use std::path::PathBuf;

/// Read a level YAML file
#[tauri::command]
fn read_level_file(path: String) -> Result<String, String> {
    let full_path = PathBuf::from("assets/levels").join(&path);
    fs::read_to_string(&full_path)
        .map_err(|e| format!("Failed to read level file '{}': {}", path, e))
}

/// Read an instruction markdown file
#[tauri::command]
fn read_instruction_file(path: String) -> Result<String, String> {
    let full_path = PathBuf::from("assets/instructions").join(&path);
    fs::read_to_string(&full_path)
        .map_err(|e| format!("Failed to read instruction file '{}': {}", path, e))
}

/// Save level to YAML file
#[tauri::command]
fn save_level_file(path: String, content: String) -> Result<(), String> {
    let full_path = PathBuf::from("assets/levels").join(&path);
    fs::write(&full_path, &content)
        .map_err(|e| format!("Failed to save level file '{}': {}", path, e))
}

/// List available level files
#[tauri::command]
fn list_level_files() -> Result<Vec<String>, String> {
    let dir = PathBuf::from("assets/levels");
    let entries = fs::read_dir(&dir)
        .map_err(|e| format!("Failed to read levels directory: {}", e))?;

    let mut files = Vec::new();
    for entry in entries {
        if let Ok(entry) = entry {
            if let Some(name) = entry.file_name().to_str() {
                if name.ends_with(".yaml") || name.ends_with(".yml") {
                    files.push(name.to_string());
                }
            }
        }
    }
    files.sort();
    Ok(files)
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            read_level_file,
            read_instruction_file,
            save_level_file,
            list_level_files,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
