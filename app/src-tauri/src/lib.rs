// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

mod bridge;
mod config;

use std::sync::Arc;

/// Dev test buttons: applies a state through the bridge. Refused in release builds.
#[tauri::command]
fn dev_send_state(pet: tauri::State<'_, Arc<bridge::Pet>>, state: String) -> Result<(), String> {
    if !cfg!(debug_assertions) {
        return Err("dev actions are only available in debug builds".into());
    }
    bridge::dev_apply(&pet, &state)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![greet, dev_send_state])
        .setup(|app| {
            use tauri::{Emitter, Manager};
            let handle = app.handle().clone();
            // Fail open: if the bridge can't start, the pet still runs.
            match bridge::start_default(move |state| {
                let _ = handle.emit("pet-state", state);
            }) {
                Ok(pet) => {
                    app.manage(pet);
                }
                Err(e) => eprintln!("pet bridge did not start: {e}"),
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
