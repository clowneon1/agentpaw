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
        let store = self.store.lock().unwrap().clone();
        fold(&self.last.lock().unwrap(), &store)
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

    /// Every pet with its name: the main pet first (project ""), then hatched pets.
    pub fn named(&self) -> Vec<NamedPet> {
        let store = self.store.lock().unwrap();
        std::iter::once(String::new())
            .chain(store.hatched.iter().cloned())
            .map(|project| NamedPet {
                name: name_of(&store, &project),
                avatar: store.avatars.get(&project).cloned(),
                project,
            })
            .collect()
    }

    /// Writes the placements to disk. A failure is logged; the pets keep working.
    pub fn save_now(&self) {
        let store = self.store.lock().unwrap().clone();
        if let Err(e) = placement::save(&self.path, &store) {
            eprintln!("agentpaw: could not save pet positions: {e}");
        }
    }
}

/// A pet and its name, for the Settings list. `project` is "" for the main pet.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct NamedPet {
    pub project: String,
    pub name: String,
    /// The pet's own avatar; None uses the avatar setting.
    pub avatar: Option<String>,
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

/// Folds per-project views into what the windows show, and names each pet. A hatched project
/// keeps its own view. Every other project goes onto the main pet (project ""), which shows the
/// most urgent of them; a tie keeps the first in name order. When the main pet covers more than
/// one project, its line says which one ("editing App.tsx in api"). The main pet and every
/// hatched pet always get a view, asleep when they have no sessions, so each knows its name.
pub fn fold(views: &[PetView], store: &Store) -> Vec<PetView> {
    let mut main: Option<&PetView> = None;
    let mut main_projects = 0;
    let mut own = Vec::new();
    for view in views {
        if !view.project.is_empty() && store.hatched.contains(&view.project) {
            own.push(PetView {
                name: Some(name_of(store, &view.project)),
                avatar: store.avatars.get(&view.project).cloned(),
                ..view.clone()
            });
            continue;
        }
        if !view.project.is_empty() {
            main_projects += 1;
        }
        if main.is_none_or(|m| view.state > m.state) {
            main = Some(view);
        }
    }
    let asleep = |project: &str| PetView {
        project: project.to_string(),
        state: PetState::Sleep,
        text: None,
        name: Some(name_of(store, project)),
        avatar: store.avatars.get(project).cloned(),
    };
    let main = match main {
        Some(view) => {
            let text = match &view.text {
                Some(line) if main_projects > 1 && !view.project.is_empty() => {
                    Some(format!("{line} in {}", view.project))
                }
                other => other.clone(),
            };
            PetView { project: String::new(), state: view.state, text, name: Some(name_of(store, "")), avatar: None }
        }
        None => asleep(""),
    };
    for project in &store.hatched {
        if !own.iter().any(|v| &v.project == project) {
            own.push(asleep(project));
        }
    }
    std::iter::once(main).chain(own).collect()
}

/// The main pet's name until the user picks one.
pub const MAIN_NAME: &str = "Flora";
/// Names for hatched pets, in the order they are offered.
const NAMES: [&str; 16] = [
    "Mochi", "Biscuit", "Pixel", "Nova", "Pip", "Ziggy", "Luna", "Toast", "Bean", "Kiwi", "Sprout", "Waffle",
    "Nugget", "Pebble", "Miso", "Comet",
];
const MAX_NAME: usize = 24;

/// A pet's name: the one the user gave, else the default (Flora for the main pet, the project's
/// name for a hatched pet from before names).
pub fn name_of(store: &Store, project: &str) -> String {
    match store.names.get(project) {
        Some(name) => name.clone(),
        None if project.is_empty() => MAIN_NAME.to_string(),
        None => project.to_string(),
    }
}

/// A name typed by the user, cleaned: no control characters, trimmed, at most 24 characters.
/// None if nothing is left.
pub fn clean_name(raw: &str) -> Option<String> {
    let visible: String = raw.chars().filter(|c| !c.is_control()).collect();
    let name: String = visible.trim().chars().take(MAX_NAME).collect();
    let name = name.trim_end().to_string();
    (!name.is_empty()).then_some(name)
}

/// A default name no other pet is using. Where the list starts depends on the project, so a
/// project tends to get the same name each time.
pub fn default_name(project: &str, store: &Store) -> String {
    let taken: BTreeSet<String> = store
        .hatched
        .iter()
        .filter(|p| p.as_str() != project)
        .map(|p| name_of(store, p).to_lowercase())
        .chain(std::iter::once(name_of(store, "").to_lowercase()))
        .collect();
    let start = project.bytes().fold(0usize, |h, b| h.wrapping_mul(31).wrapping_add(b as usize)) % NAMES.len();
    let free = (0..NAMES.len()).map(|i| NAMES[(start + i) % NAMES.len()]).find(|n| !taken.contains(&n.to_lowercase()));
    match free {
        Some(name) => name.to_string(),
        None => format!("{} {}", NAMES[start], taken.len() + 1),
    }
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
pub fn hatch(app: &AppHandle, project: &str, name: Option<&str>, avatar: Option<&str>) {
    if project.is_empty() {
        return;
    }
    let pets = app.state::<Pets>();
    {
        let mut store = pets.store.lock().unwrap();
        hatch_in(&mut store, project, name);
        if let Some(avatar) = avatar {
            store.avatars.insert(project.to_string(), avatar.to_string());
        }
    }
    pets.save_now();
    ensure_open(app, project);
    publish(app);
}

/// Marks a project hatched and names its pet: the given name if any, else the name it had
/// before, else a free default name.
pub fn hatch_in(store: &mut Store, project: &str, name: Option<&str>) {
    store.hatched.insert(project.to_string());
    let name = match name.and_then(clean_name) {
        Some(name) => name,
        None => match store.names.get(project) {
            Some(old) => old.clone(),
            None => default_name(project, store),
        },
    };
    store.names.insert(project.to_string(), name);
}

/// Gives a hatched pet its own avatar, or None to use the avatar setting again. The id must
/// already be checked. Main thread only.
pub fn set_avatar(app: &AppHandle, project: &str, avatar: Option<&str>) {
    let pets = app.state::<Pets>();
    {
        let mut store = pets.store.lock().unwrap();
        match avatar {
            Some(id) => store.avatars.insert(project.to_string(), id.to_string()),
            None => store.avatars.remove(project),
        };
    }
    pets.save_now();
    publish(app);
}

/// Renames a pet ("" is the main pet). Refuses an empty name. Main thread only.
pub fn rename(app: &AppHandle, project: &str, name: &str) -> Result<String, String> {
    let name = clean_name(name).ok_or("A pet needs a name.")?;
    let pets = app.state::<Pets>();
    pets.store.lock().unwrap().names.insert(project.to_string(), name.clone());
    pets.save_now();
    publish(app);
    Ok(name)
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
        PetView { project: "p".into(), state, text: None, name: None, avatar: None }
    }

    #[test]
    fn tray_summary_puts_what_needs_you_first() {
        assert_eq!(tray_summary(&[]), "agentpaw: all quiet");
        assert_eq!(tray_summary(&[view(PetState::Idle), view(PetState::Sleep)]), "agentpaw: all quiet");
        let views = [view(PetState::Work), view(PetState::Think), view(PetState::Wait), view(PetState::Error)];
        assert_eq!(tray_summary(&views), "agentpaw: 1 waiting for you, 1 with an error, 2 working");
    }

    fn pv(project: &str, state: PetState) -> PetView {
        PetView { project: project.into(), state, text: Some(format!("line {project}")), name: None, avatar: None }
    }

    fn store_with(hatched: &[&str]) -> Store {
        let mut store = Store::default();
        for p in hatched {
            hatch_in(&mut store, p, None);
        }
        store
    }

    #[test]
    fn main_pet_shows_the_most_urgent_unhatched_session() {
        let views = [pv("api", PetState::Work), pv("docs", PetState::Wait), pv("web", PetState::Idle)];
        let shown = fold(&views, &Store::default());
        assert_eq!(shown.len(), 1);
        assert_eq!(shown[0].project, "");
        assert_eq!(shown[0].state, PetState::Wait);
        assert_eq!(shown[0].name.as_deref(), Some(MAIN_NAME));
        assert_eq!(shown[0].text.as_deref(), Some("line docs in docs"), "several projects: say which");
    }

    #[test]
    fn with_one_project_the_main_pet_does_not_repeat_its_name() {
        let shown = fold(&[pv("api", PetState::Work)], &Store::default());
        assert_eq!(shown[0].text.as_deref(), Some("line api"));
    }

    #[test]
    fn hatched_projects_keep_their_own_view_and_name() {
        let mut store = store_with(&[]);
        hatch_in(&mut store, "docs", Some(" Mochi "));
        let views = [pv("api", PetState::Work), pv("docs", PetState::Wait)];
        let shown = fold(&views, &store);
        assert_eq!(shown.len(), 2);
        assert_eq!(shown[0].project, "");
        assert_eq!(shown[0].state, PetState::Work, "a hatched pet's state is not on the main pet");
        assert_eq!(shown[0].text.as_deref(), Some("line api"), "only one project left on the main pet");
        assert_eq!(shown[1], PetView { name: Some("Mochi".into()), ..pv("docs", PetState::Wait) });
    }

    #[test]
    fn fold_ties_and_empty_cases() {
        let empty = fold(&[], &Store::default());
        assert_eq!(empty.len(), 1, "the main pet always has a view");
        assert_eq!((empty[0].state, empty[0].name.as_deref()), (PetState::Sleep, Some(MAIN_NAME)));
        let tie = [pv("a", PetState::Work), pv("b", PetState::Work)];
        assert_eq!(fold(&tie, &Store::default())[0].text.as_deref(), Some("line a in a"));
        let all = store_with(&["a", "b"]);
        let shown = fold(&tie, &all);
        assert_eq!(shown[0].state, PetState::Sleep, "nothing left for the main pet");
        assert_eq!(shown.len(), 3);
        let no_project = [pv("", PetState::Think)];
        assert_eq!(fold(&no_project, &all)[0].text.as_deref(), Some("line "));
    }

    #[test]
    fn a_hatched_pet_carries_its_own_avatar() {
        let mut store = Store::default();
        hatch_in(&mut store, "api", Some("Pip"));
        store.avatars.insert("api".into(), "pip-penguin".into());
        let shown = fold(&[pv("api", PetState::Work), pv("web", PetState::Work)], &store);
        assert_eq!(shown[0].avatar, None, "the main pet uses the avatar setting");
        assert_eq!(shown[1].avatar.as_deref(), Some("pip-penguin"));
        assert_eq!(fold(&[], &store)[1].avatar.as_deref(), Some("pip-penguin"), "also while asleep");
    }

    #[test]
    fn a_hatched_pet_with_no_sessions_sleeps_under_its_name() {
        let mut store = Store::default();
        hatch_in(&mut store, "quiet", Some("Nap"));
        let shown = fold(&[], &store);
        assert_eq!(shown[1], PetView { project: "quiet".into(), state: PetState::Sleep, text: None, name: Some("Nap".into()), avatar: None });
    }

    #[test]
    fn hatched_pets_get_free_default_names_and_keep_them() {
        let mut store = store_with(&["api", "web", "docs"]);
        let names: BTreeSet<String> = ["api", "web", "docs"].iter().map(|p| name_of(&store, p)).collect();
        assert_eq!(names.len(), 3, "no two pets share a default name");
        assert!(!names.contains(MAIN_NAME));
        let api = name_of(&store, "api");
        store.hatched.remove("api");
        hatch_in(&mut store, "api", None);
        assert_eq!(name_of(&store, "api"), api, "hatched again: same name");
        hatch_in(&mut store, "api", Some("Rex"));
        assert_eq!(name_of(&store, "api"), "Rex");
    }

    #[test]
    fn default_names_never_run_out() {
        let projects: Vec<String> = (0..40).map(|i| format!("p{i}")).collect();
        let refs: Vec<&str> = projects.iter().map(String::as_str).collect();
        let store = store_with(&refs);
        let names: BTreeSet<String> = refs.iter().map(|p| name_of(&store, p)).collect();
        assert_eq!(names.len(), 40);
    }

    #[test]
    fn names_are_cleaned() {
        assert_eq!(clean_name("  Mochi\u{7} "), Some("Mochi".into()));
        assert_eq!(clean_name("   "), None);
        assert_eq!(clean_name(&"x".repeat(50)).unwrap().chars().count(), MAX_NAME);
        assert_eq!(name_of(&Store::default(), ""), MAIN_NAME);
        assert_eq!(name_of(&Store::default(), "old"), "old", "a pet from before names uses its project");
    }

    #[test]
    fn init_script_quotes_the_project_safely() {
        assert_eq!(init_script("app"), "window.__PET_PROJECT__ = \"app\";");
        assert_eq!(init_script("a\"b"), "window.__PET_PROJECT__ = \"a\\\"b\";");
    }
}
