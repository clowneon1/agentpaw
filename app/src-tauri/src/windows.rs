//! One pet window per project. Windows are opened on the main thread, at most one per
//! project per run, and no more than the `max_pet_windows` setting in total. The main window
//! handles sessions that have no project.
//!
//! Each pet remembers where it was left. The user can hide a pet; hidden pets stay closed
//! until the tray's "Show hidden pets" brings them back.

use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::Mutex;

use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder, WindowEvent};

use crate::bridge::{PetState, PetView};
use crate::placement::{self, Area, Spot, Store};

pub const SETTINGS_LABEL: &str = "settings";
const PET_SIZE: f64 = 256.0;
const CELL: f64 = 272.0; // pet size plus a gap
const COLUMNS: usize = 4;
/// Minimized windows report a position far off screen; that is not a place to remember.
const OFF_SCREEN: i32 = -30_000;

/// Project pets that have a window this run, the last views sent (so a window that opens
/// late can ask for them), and the saved placements.
pub struct Pets {
    opened: Mutex<HashSet<String>>,
    last: Mutex<Vec<PetView>>,
    store: Mutex<Store>,
    path: PathBuf,
    /// Monitor layout seen at the last check. None until the first check.
    layout: Mutex<Option<Vec<Area>>>,
}

impl Pets {
    pub fn new(path: PathBuf) -> Self {
        Pets {
            opened: Mutex::new(HashSet::new()),
            last: Mutex::new(Vec::new()),
            store: Mutex::new(placement::load(&path)),
            path,
            layout: Mutex::new(None),
        }
    }

    pub fn remember(&self, views: &[PetView]) {
        *self.last.lock().unwrap() = views.to_vec();
    }

    pub fn last_views(&self) -> Vec<PetView> {
        self.last.lock().unwrap().clone()
    }

    /// Writes the placements to disk. A failure is logged; the pets keep working.
    pub fn save_now(&self) {
        let store = self.store.lock().unwrap().clone();
        if let Err(e) = placement::save(&self.path, &store) {
            eprintln!("agentpaw: could not save pet positions: {e}");
        }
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

fn cap(app: &AppHandle) -> usize {
    let file = app.state::<crate::SettingsFile>();
    let max = file.current.lock().unwrap().max_pet_windows;
    max as usize
}

/// Opens a window for each project in `views` that doesn't have one yet and isn't hidden.
/// Main thread only.
pub fn sync(app: &AppHandle, views: &[PetView]) {
    let pets = app.state::<Pets>();
    let cap = cap(app);
    for view in views {
        if view.project.is_empty() {
            continue; // the main window
        }
        if pets.store.lock().unwrap().hidden.contains(&view.project) {
            continue;
        }
        let mut opened = pets.opened.lock().unwrap();
        if opened.contains(&view.project) || opened.len() >= cap {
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
    let window = match built {
        Ok(window) => window,
        Err(e) => {
            eprintln!("could not open the pet window for a project: {e}");
            app.state::<Pets>().opened.lock().unwrap().remove(project);
            return;
        }
    };

    let handle = app.clone();
    let owner = project.to_string();
    window.on_window_event(move |event| match event {
        WindowEvent::Moved(pos) if pos.x > OFF_SCREEN && pos.y > OFF_SCREEN => {
            let pets = handle.state::<Pets>();
            pets.store.lock().unwrap().spots.insert(owner.clone(), Spot { x: pos.x, y: pos.y });
        }
        WindowEvent::Destroyed => {
            let pets = handle.state::<Pets>();
            pets.opened.lock().unwrap().remove(&owner);
            pets.save_now();
        }
        _ => {}
    });

    // Put the pet back where it was, if that spot is still on a monitor.
    let saved = app.state::<Pets>().store.lock().unwrap().spots.get(project).copied();
    if let Some(wanted) = saved {
        let spot = placement::fit(wanted, window_size(&window), &monitor_areas(app));
        let _ = window.set_position(PhysicalPosition::new(spot.x, spot.y));
    }
}

/// Work area of every monitor, in physical pixels.
fn monitor_areas(app: &AppHandle) -> Vec<Area> {
    app.available_monitors()
        .unwrap_or_default()
        .iter()
        .map(|m| {
            let area = m.work_area();
            Area {
                x: area.position.x,
                y: area.position.y,
                w: area.size.width as i32,
                h: area.size.height as i32,
            }
        })
        .collect()
}

fn window_size(window: &tauri::WebviewWindow) -> (i32, i32) {
    window
        .outer_size()
        .map(|s| (s.width as i32, s.height as i32))
        .unwrap_or((256, 256))
}

/// Moves open pets that are no longer on a monitor, but only when the monitor layout has
/// changed since the last check. A pet the user drags to an edge is not pulled back.
/// Main thread only.
pub fn relayout(app: &AppHandle) {
    let pets = app.state::<Pets>();
    let now = monitor_areas(app);
    {
        let mut last = pets.layout.lock().unwrap();
        if last.as_deref() == Some(now.as_slice()) {
            return;
        }
        *last = Some(now.clone());
    }
    let projects: Vec<String> = pets.opened.lock().unwrap().iter().cloned().collect();
    for project in projects {
        let Some(window) = app.get_webview_window(&label_for(&project)) else { continue };
        let Ok(pos) = window.outer_position() else { continue };
        if pos.x <= OFF_SCREEN || pos.y <= OFF_SCREEN {
            continue; // minimized
        }
        let here = Spot { x: pos.x, y: pos.y };
        if let Some(spot) = placement::correction(here, window_size(&window), &now) {
            let _ = window.set_position(PhysicalPosition::new(spot.x, spot.y));
        }
    }
}

/// Projects whose pet the user hid, in name order.
pub fn hidden_projects(app: &AppHandle) -> Vec<String> {
    app.state::<Pets>().store.lock().unwrap().hidden.iter().cloned().collect()
}

/// Shows a hidden project's pet again, if it has a session. Main thread only.
pub fn unhide(app: &AppHandle, project: &str) {
    let pets = app.state::<Pets>();
    pets.store.lock().unwrap().hidden.remove(project);
    pets.save_now();
    let views = pets.last_views();
    sync(app, &views);
}

/// Hides a project's pet: remembers that, and closes its window.
pub fn hide(app: &AppHandle, project: &str) -> Result<(), String> {
    let pets = app.state::<Pets>();
    pets.store.lock().unwrap().hidden.insert(project.to_string());
    pets.save_now();
    match app.get_webview_window(&label_for(project)) {
        Some(window) => window.close().map_err(|e| e.to_string()),
        None => Ok(()),
    }
}

/// Shows every hidden pet again and opens the ones that are due. Main thread only.
pub fn show_hidden(app: &AppHandle) {
    let pets = app.state::<Pets>();
    pets.store.lock().unwrap().hidden.clear();
    pets.save_now();
    let views = pets.last_views();
    sync(app, &views);
}

/// Tray tooltip: what needs you first, then what is busy. "agentpaw: all quiet" otherwise.
pub fn tray_summary(views: &[PetView]) -> String {
    let count = |states: &[PetState]| views.iter().filter(|v| states.contains(&v.state)).count();
    let parts: Vec<String> = [
        (count(&[PetState::Wait]), "waiting for you"),
        (count(&[PetState::Error]), "with an error"),
        (count(&[PetState::Work, PetState::Think]), "working"),
    ]
    .iter()
    .filter(|(n, _)| *n > 0)
    .map(|(n, what)| format!("{n} {what}"))
    .collect();
    if parts.is_empty() {
        "agentpaw: all quiet".to_string()
    } else {
        format!("agentpaw: {}", parts.join(", "))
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

    fn view(state: PetState) -> PetView {
        PetView { project: "p".into(), state, text: None }
    }

    #[test]
    fn tray_summary_puts_what_needs_you_first() {
        assert_eq!(tray_summary(&[]), "agentpaw: all quiet");
        assert_eq!(tray_summary(&[view(PetState::Idle), view(PetState::Sleep)]), "agentpaw: all quiet");
        let views = [view(PetState::Work), view(PetState::Think), view(PetState::Wait), view(PetState::Error)];
        assert_eq!(tray_summary(&views), "agentpaw: 1 waiting for you, 1 with an error, 2 working");
    }

    #[test]
    fn init_script_quotes_the_project_safely() {
        assert_eq!(init_script("app"), "window.__PET_PROJECT__ = \"app\";");
        assert_eq!(init_script("a\"b"), "window.__PET_PROJECT__ = \"a\\\"b\";");
    }
}
