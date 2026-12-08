//! One pet window per project. Windows are opened on the main thread, at most one per
//! project per run, and no more than `MAX_PET_WINDOWS` in total. The main window handles
//! sessions that have no project.

use std::collections::HashSet;
use std::sync::Mutex;

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

use crate::bridge::PetView;
use crate::config::MAX_PET_WINDOWS;

pub const SETTINGS_LABEL: &str = "settings";
const PET_SIZE: f64 = 256.0;
const CELL: f64 = 272.0; // pet size plus a gap
const COLUMNS: usize = 4;

/// Projects that have a window this run, and the last views sent (so a window that opens
/// late can ask for them).
#[derive(Default)]
pub struct Pets {
    opened: Mutex<HashSet<String>>,
    last: Mutex<Vec<PetView>>,
}

impl Pets {
    pub fn remember(&self, views: &[PetView]) {
        *self.last.lock().unwrap() = views.to_vec();
    }

    pub fn last_views(&self) -> Vec<PetView> {
        self.last.lock().unwrap().clone()
    }
}

/// Window label for a project. Stable for the same name, and only letters, digits and dashes.
pub fn label_for(project: &str) -> String {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325; // FNV-1a
    for b in project.bytes() {
        hash ^= u64::from(b);
        hash = hash.wrapping_mul(0x0100_0000_01b3);
    }
    format!("pet-{hash:016x}")
}

/// Script that runs before the page loads and tells it which project it belongs to.
pub fn init_script(project: &str) -> String {
    let value = serde_json::to_string(project).unwrap_or_else(|_| "\"\"".to_string());
    format!("window.__PET_PROJECT__ = {value};")
}

/// Opens a window for each project in `views` that doesn't have one yet. Main thread only.
pub fn sync(app: &AppHandle, views: &[PetView]) {
    let pets = app.state::<Pets>();
    for view in views {
        if view.project.is_empty() {
            continue; // the main window
        }
        let mut opened = pets.opened.lock().unwrap();
        if opened.contains(&view.project) || opened.len() >= MAX_PET_WINDOWS {
            continue;
        }
        let slot = opened.len();
        opened.insert(view.project.clone());
        drop(opened);
        open(app, &view.project, slot);
    }
}

fn open(app: &AppHandle, project: &str, slot: usize) {
    let x = 40.0 + (slot % COLUMNS) as f64 * CELL;
    let y = 40.0 + (slot / COLUMNS) as f64 * CELL;
    let built = WebviewWindowBuilder::new(app, label_for(project), WebviewUrl::App("index.html".into()))
        .title("agentpaw")
        .initialization_script(&init_script(project))
        .inner_size(PET_SIZE, PET_SIZE)
        .position(x, y)
        .resizable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .build();
    if let Err(e) = built {
        eprintln!("could not open the pet window for a project: {e}");
    }
}

/// Opens the settings window, or brings it to the front if it is already open.
pub fn open_settings(app: &AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(SETTINGS_LABEL) {
        let _ = window.unminimize();
        window.show().map_err(|e| e.to_string())?;
        return window.set_focus().map_err(|e| e.to_string());
    }
    WebviewWindowBuilder::new(app, SETTINGS_LABEL, WebviewUrl::App("index.html".into()))
        .title("agentpaw settings")
        .initialization_script("window.__PET_VIEW__ = \"settings\";")
        .inner_size(620.0, 660.0)
        .min_inner_size(520.0, 520.0)
        .resizable(true)
        .build()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn labels_are_stable_distinct_and_valid() {
        assert_eq!(label_for("app"), label_for("app"));
        assert_ne!(label_for("app"), label_for("other"));
        let label = label_for("my app: v2");
        assert!(label.starts_with("pet-"));
        assert!(label.chars().all(|c| c.is_ascii_alphanumeric() || c == '-'), "{label}");
    }

    #[test]
    fn init_script_quotes_the_project_safely() {
        assert_eq!(init_script("app"), "window.__PET_PROJECT__ = \"app\";");
        assert_eq!(init_script("a\"b"), "window.__PET_PROJECT__ = \"a\\\"b\";");
    }
}
