// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

mod bridge;
mod config;
mod settings;
mod windows;

use std::path::PathBuf;
use std::sync::{Arc, Mutex};

/// The settings in use, and the file they are saved to.
pub struct SettingsFile {
    path: PathBuf,
    current: Mutex<settings::Settings>,
}

/// The settings the app is using now.
#[tauri::command]
fn get_settings(file: tauri::State<'_, SettingsFile>) -> settings::Settings {
    file.current.lock().unwrap().clone()
}

/// Checks, saves and applies new settings. Returns what was saved, or the reason it was refused.
#[tauri::command]
fn save_settings(
    app: tauri::AppHandle,
    file: tauri::State<'_, SettingsFile>,
    pet: tauri::State<'_, Arc<bridge::Pet>>,
    settings: settings::Settings,
) -> Result<settings::Settings, String> {
    use tauri::Emitter;
    settings::save(&file.path, &settings)?;
    pet.set_timings(settings.timings.clone());
    *file.current.lock().unwrap() = settings.clone();
    // Every window applies the new values, not only the one that saved them.
    let _ = app.emit("settings-changed", &settings);
    Ok(settings)
}

/// Dev test buttons: applies a state through the bridge, for one project's pet (or the main
/// window when `project` is empty). Refused in release builds.
#[tauri::command]
fn dev_send_state(
    pet: tauri::State<'_, Arc<bridge::Pet>>,
    state: String,
    project: Option<String>,
) -> Result<(), String> {
    if !cfg!(debug_assertions) {
        return Err("dev actions are only available in debug builds".into());
    }
    bridge::dev_apply(&pet, &state, project.as_deref())
}

/// The latest views, so a pet window that opens late shows the right state at once.
#[tauri::command]
fn current_views(pets: tauri::State<'_, windows::Pets>) -> Vec<bridge::PetView> {
    pets.last_views()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // One app at a time: a second copy would take over the hook events from the first.
    if bridge::another_instance_running() {
        eprintln!("agentpaw is already running; this copy will not start.");
        return;
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            greet,
            dev_send_state,
            current_views,
            get_settings,
            save_settings
        ])
        .setup(|app| {
            use tauri::{Emitter, Manager};
            app.manage(windows::Pets::default());

            // Fail open: a missing or broken settings file means the defaults, with a warning.
            let path = bridge::app_dir().map(|dir| dir.join("settings.json")).unwrap_or_default();
            let (loaded, warning) = settings::load(&path);
            if let Some(warning) = warning {
                eprintln!("agentpaw: {warning}");
            }
            app.manage(SettingsFile { path, current: Mutex::new(loaded.clone()) });

            let handle = app.handle().clone();
            // Fail open: if the bridge can't start, the pet still runs.
            match bridge::start_default(move |views| {
                let _ = handle.emit("pet-projects", &views);
                handle.state::<windows::Pets>().remember(&views);
                let main = handle.clone();
                let _ = handle.run_on_main_thread(move || windows::sync(&main, &views));
            }) {
                Ok(pet) => {
                    pet.set_timings(loaded.timings.clone());
                    app.manage(pet);
                }
                Err(e) => eprintln!("pet bridge did not start: {e}"),
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
