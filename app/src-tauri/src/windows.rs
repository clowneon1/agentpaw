//! The main pet shows every session. The user can hatch a pet for a project, from the main
//! pet's menu or with `agentpaw hatch` in the project folder; that project's sessions then show
//! on its own pet instead. Releasing the pet hands them back to the main pet.
//!
//! Windows are opened on the main thread, at most one per project, and no more than the
//! `max_pet_windows` setting in total. Each pet remembers where it was left.

use std::collections::{BTreeSet, HashSet};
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

/// Project pets that have a window this run, the last views from the bridge (one per project,
/// before folding), and the saved placements and hatched projects.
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

    /// What the pet windows show: the last views folded onto the main pet and hatched pets.
    pub fn shown(&self) -> Vec<PetView> {
        let hatched = self.store.lock().unwrap().hatched.clone();
        fold(&self.last.lock().unwrap(), &hatched)
    }

    /// Active projects that don't have their own pet yet, in name order.
    pub fn hatchable(&self) -> Vec<String> {
        let store = self.store.lock().unwrap();
        let last = self.last.lock().unwrap();
        last.iter()
            .map(|v| v.project.clone())
            .filter(|p| !p.is_empty() && !store.hatched.contains(p))
            .collect()
    }

    pub fn hatched(&self) -> Vec<String> {
        self.store.lock().unwrap().hatched.iter().cloned().collect()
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

/// Folds per-project views into what the windows show. A hatched project keeps its own view.
/// Every other project goes onto the main pet (project ""), which shows the most urgent of
/// them; a tie keeps the first in name order. No main view when nothing is left for it.
pub fn fold(views: &[PetView], hatched: &BTreeSet<String>) -> Vec<PetView> {
    let mut main: Option<PetView> = None;
    let mut own = Vec::new();
    for view in views {
        if !view.project.is_empty() && hatched.contains(&view.project) {
            own.push(view.clone());
        } else if main.as_ref().is_none_or(|m| view.state > m.state) {
            main = Some(PetView { project: String::new(), ..view.clone() });
        }
    }
    main.into_iter().chain(own).collect()
}

/// Sends the folded views to every window and opens pets that are due. Main thread only.
pub fn publish(app: &AppHandle) {
    use tauri::Emitter;
    let shown = app.state::<Pets>().shown();
    let _ = app.emit("pet-projects", &shown);
    for view in &shown {
        if !view.project.is_empty() {
            ensure_open(app, &view.project);
        }
    }
}

/// Opens a project's pet unless it is open already or the cap is reached. Main thread only.
fn ensure_open(app: &AppHandle, project: &str) {
    let pets = app.state::<Pets>();
    let cap = cap(app);
    let mut opened = pets.opened.lock().unwrap();
    if opened.contains(project) || opened.len() >= cap {
        return;
    }
    let slot = opened.len();
    opened.insert(project.to_string());
    drop(opened);
    open(app, project, slot);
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

/// Gives a project its own pet and opens it at once, even before the project has a session.
/// Main thread only.
pub fn hatch(app: &AppHandle, project: &str) {
    if project.is_empty() {
        return;
    }
    let pets = app.state::<Pets>();
    pets.store.lock().unwrap().hatched.insert(project.to_string());
    pets.save_now();
    ensure_open(app, project);
    publish(app);
}

/// Closes a project's pet and hands its sessions back to the main pet. Main thread only.
pub fn release(app: &AppHandle, project: &str) {
    let pets = app.state::<Pets>();
    pets.store.lock().unwrap().hatched.remove(project);
    pets.save_now();
    if let Some(window) = app.get_webview_window(&label_for(project)) {
        let _ = window.close();
    }
    publish(app);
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

    fn pv(project: &str, state: PetState) -> PetView {
        PetView { project: project.into(), state, text: Some(format!("{project}: x")) }
    }

    #[test]
    fn main_pet_shows_the_most_urgent_unhatched_session() {
        let views = [pv("api", PetState::Work), pv("docs", PetState::Wait), pv("web", PetState::Idle)];
        let shown = fold(&views, &BTreeSet::new());
        assert_eq!(shown, vec![PetView { project: String::new(), ..pv("docs", PetState::Wait) }]);
        assert_eq!(shown[0].text.as_deref(), Some("docs: x"), "the line still names the project");
    }

    #[test]
    fn hatched_projects_keep_their_own_view() {
        let hatched: BTreeSet<String> = ["docs".to_string()].into();
        let views = [pv("api", PetState::Work), pv("docs", PetState::Wait)];
        let shown = fold(&views, &hatched);
        assert_eq!(shown.len(), 2);
        assert_eq!(shown[0].project, "");
        assert_eq!(shown[0].state, PetState::Work, "a hatched pet's state is not on the main pet");
        assert_eq!(shown[1], pv("docs", PetState::Wait));
    }

    #[test]
    fn fold_ties_and_empty_cases() {
        assert!(fold(&[], &BTreeSet::new()).is_empty());
        let tie = [pv("a", PetState::Work), pv("b", PetState::Work)];
        assert_eq!(fold(&tie, &BTreeSet::new())[0].text.as_deref(), Some("a: x"));
        let all: BTreeSet<String> = ["a".to_string(), "b".to_string()].into();
        assert!(fold(&tie, &all).iter().all(|v| !v.project.is_empty()), "no main view left");
        let no_project = [pv("", PetState::Think)];
        assert_eq!(fold(&no_project, &all)[0].state, PetState::Think);
    }

    #[test]
    fn init_script_quotes_the_project_safely() {
        assert_eq!(init_script("app"), "window.__PET_PROJECT__ = \"app\";");
        assert_eq!(init_script("a\"b"), "window.__PET_PROJECT__ = \"a\\\"b\";");
    }
}
