//! No pet shows until the user hatches one with `agentpaw hatch` in a project folder. Each
//! project has at most one pet, which shows that project's sessions. Releasing it closes it.
//!
//! A pet asleep for the hide time fades away: its window turns see-through and lets clicks
//! pass (it is not hidden, so showing it again never takes the focus). It comes back when its
//! project is active again, or from the tray's "Show sleeping pets".
//!
//! Windows are opened on the main thread, at most one per project, and no more than the
//! `max_pet_windows` setting in total. Each pet remembers where it was left.

use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::Mutex;

use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder, WindowEvent};

use crate::bridge::{PetState, PetView};
use crate::placement::{self, Area, Spot, Store};

pub const SETTINGS_LABEL: &str = "settings";
pub const TRAY_ID: &str = "main";
const PET_SIZE: f64 = 256.0;
const CELL: f64 = 272.0; // pet size plus a gap
const COLUMNS: usize = 4;
/// Minimized windows report a position far off screen; that is not a place to remember.
const OFF_SCREEN: i32 = -30_000;

/// Project pets that have a window this run, the last views from the bridge (one per project,
/// before folding), and the saved placements and hatched projects.
pub struct Pets {
    opened: Mutex<HashSet<String>>,
    /// Pets that have faded away: their windows let clicks pass through.
    away: Mutex<HashSet<String>>,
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
            away: Mutex::new(HashSet::new()),
            last: Mutex::new(Vec::new()),
            store: Mutex::new(placement::load(&path)),
            path,
            layout: Mutex::new(None),
        }
    }

    pub fn remember(&self, views: &[PetView]) {
        *self.last.lock().unwrap() = views.to_vec();
    }

    /// What the pet windows show: one view per hatched pet.
    pub fn shown(&self) -> Vec<PetView> {
        let store = self.store.lock().unwrap().clone();
        fold(&self.last.lock().unwrap(), &store)
    }

    /// Every hatched pet with its name, in project order.
    pub fn named(&self) -> Vec<NamedPet> {
        let store = self.store.lock().unwrap();
        store
            .hatched
            .iter()
            .cloned()
            .map(|project| NamedPet {
                name: name_of(&store, &project),
                avatar: store.avatars.get(&project).cloned(),
                project,
            })
            .collect()
    }

    /// Projects with Claude sessions but no pet yet, for the hatch form.
    pub fn without_pet(&self) -> Vec<String> {
        without_pet(&self.last.lock().unwrap(), &self.store.lock().unwrap())
    }

    /// The project a hatch from Settings is for, or why it can't hatch.
    pub fn check_hatch(&self, typed: &str, max: usize) -> Result<String, String> {
        check_hatch(&self.store.lock().unwrap(), typed, max)
    }

    /// Writes the placements to disk. A failure is logged; the pets keep working.
    pub fn save_now(&self) {
        let store = self.store.lock().unwrap().clone();
        if let Err(e) = placement::save(&self.path, &store) {
            eprintln!("agentpaw: could not save pet positions: {e}");
        }
    }
}

/// A pet and its name, for the Settings list.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct NamedPet {
    pub project: String,
    pub name: String,
    /// The pet's own avatar; None uses the avatar setting.
    pub avatar: Option<String>,
}

fn without_pet(views: &[PetView], store: &Store) -> Vec<String> {
    views
        .iter()
        .map(|v| v.project.clone())
        .filter(|p| !p.is_empty() && !store.hatched.contains(p))
        .collect()
}

/// `typed` is a folder path or a project name. One pet per project, and no more than `max`,
/// since a pet past the cap would be hatched without a window.
fn check_hatch(store: &Store, typed: &str, max: usize) -> Result<String, String> {
    let project = crate::hook::project_name(typed.trim());
    if project.is_empty() {
        return Err("Choose a project folder first.".to_string());
    }
    if store.hatched.contains(&project) {
        return Err(format!("{project} already has a pet: {}.", name_of(store, &project)));
    }
    if store.hatched.len() >= max {
        return Err(format!("You already have {max} pets, the most allowed. Release one or raise the limit."));
    }
    Ok(project)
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

pub fn cap(app: &AppHandle) -> usize {
    let file = app.state::<crate::SettingsFile>();
    let max = file.current.lock().unwrap().max_pet_windows;
    max as usize
}

/// What the windows show: each hatched project's view, under its pet's name and avatar.
/// A hatched pet with no sessions gets a sleeping view, so it still knows its name. Sessions in
/// projects without a pet are not shown.
pub fn fold(views: &[PetView], store: &Store) -> Vec<PetView> {
    store
        .hatched
        .iter()
        .map(|project| {
            let (state, text, tool) = match views.iter().find(|v| &v.project == project) {
                Some(view) => (view.state, view.text.clone(), view.tool.clone()),
                None => (PetState::Sleep, None, None),
            };
            PetView {
                project: project.clone(),
                state,
                text,
                name: Some(name_of(store, project)),
                avatar: store.avatars.get(project).cloned(),
                tool,
                born: store.born.get(project).copied(),
            }
        })
        .collect()
}

/// A pet's name when none is given at hatch.
pub const DEFAULT_NAME: &str = "Flora";
const MAX_NAME: usize = 24;

/// A pet's name: the one it was given, else its project's name (pets from before names).
pub fn name_of(store: &Store, project: &str) -> String {
    store.names.get(project).cloned().unwrap_or_else(|| project.to_string())
}

/// A name typed by the user, cleaned: no control characters, trimmed, at most 24 characters.
/// None if nothing is left.
pub fn clean_name(raw: &str) -> Option<String> {
    let visible: String = raw.chars().filter(|c| !c.is_control()).collect();
    let name: String = visible.trim().chars().take(MAX_NAME).collect();
    let name = name.trim_end().to_string();
    (!name.is_empty()).then_some(name)
}

/// Sends the folded views to every window, opens pets that are due, brings back a faded pet
/// whose project is active again, and updates the tray tooltip. Main thread only.
pub fn publish(app: &AppHandle) {
    use tauri::Emitter;
    let pets = app.state::<Pets>();
    let shown = pets.shown();
    let _ = app.emit("pet-projects", &shown);
    for view in &shown {
        ensure_open(app, &view.project);
        if view.state != PetState::Sleep && pets.away.lock().unwrap().remove(&view.project) {
            pass_clicks(app, &view.project, false);
        }
    }
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let raw = pets.last.lock().unwrap().clone();
        let _ = tray.set_tooltip(Some(tray_summary(&raw, sleeping(&shown))));
    }
}

/// How many pets are asleep (or about to fade, or faded).
pub fn sleeping(shown: &[PetView]) -> usize {
    shown.iter().filter(|v| v.state == PetState::Sleep).count()
}

fn pass_clicks(app: &AppHandle, project: &str, pass: bool) {
    if let Some(window) = app.get_webview_window(&label_for(project)) {
        let _ = window.set_ignore_cursor_events(pass);
    }
}

/// A pet window faded away (`away`) or came back. Main thread only.
pub fn set_away(app: &AppHandle, project: &str, away: bool) {
    let pets = app.state::<Pets>();
    {
        let mut set = pets.away.lock().unwrap();
        if away {
            set.insert(project.to_string());
        } else {
            set.remove(project);
        }
    }
    pass_clicks(app, project, away);
}

/// Tray "Show sleeping pets": every faded pet comes back and starts its hide time again.
/// Main thread only.
pub fn wake_all(app: &AppHandle) {
    use tauri::Emitter;
    let faded: Vec<String> = app.state::<Pets>().away.lock().unwrap().drain().collect();
    for project in faded {
        pass_clicks(app, &project, false);
    }
    let _ = app.emit("pets-wake", ());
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
            pets.away.lock().unwrap().remove(&owner);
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
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64);
        store.born.insert(project.to_string(), now);
        if let Some(avatar) = avatar {
            store.avatars.insert(project.to_string(), avatar.to_string());
        }
    }
    pets.save_now();
    ensure_open(app, project);
    publish(app);
}

/// Marks a project hatched and names its pet: the given name if any, else the name it had
/// before, else Flora.
pub fn hatch_in(store: &mut Store, project: &str, name: Option<&str>) {
    store.hatched.insert(project.to_string());
    let name = match name.and_then(clean_name) {
        Some(name) => name,
        None => match store.names.get(project) {
            Some(old) => old.clone(),
            None => DEFAULT_NAME.to_string(),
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

/// Renames a pet. Refuses an empty name. Main thread only.
pub fn rename(app: &AppHandle, project: &str, name: &str) -> Result<String, String> {
    let name = clean_name(name).ok_or("A pet needs a name.")?;
    let pets = app.state::<Pets>();
    pets.store.lock().unwrap().names.insert(project.to_string(), name.clone());
    pets.save_now();
    publish(app);
    Ok(name)
}

/// Closes a project's pet. Its sessions are no longer shown. Main thread only.
pub fn release(app: &AppHandle, project: &str) {
    let pets = app.state::<Pets>();
    pets.store.lock().unwrap().hatched.remove(project);
    pets.save_now();
    if let Some(window) = app.get_webview_window(&label_for(project)) {
        let _ = window.close();
    }
    publish(app);
}

/// Tray tooltip: what needs you first, then what is busy, then how many pets are asleep.
/// "agentpaw: all quiet" otherwise.
pub fn tray_summary(views: &[PetView], sleeping: usize) -> String {
    let count = |states: &[PetState]| views.iter().filter(|v| states.contains(&v.state)).count();
    let parts: Vec<String> = [
        (count(&[PetState::Wait]), "waiting for you"),
        (count(&[PetState::Error]), "with an error"),
        (count(&[PetState::Work, PetState::Think]), "working"),
    ]
    .iter()
    .filter(|(n, _)| *n > 0)
    .map(|(n, what)| format!("{n} {what}"))
    .chain((sleeping > 0).then(|| format!("{sleeping} {} yawning or sleeping", if sleeping == 1 { "pet" } else { "pets" })))
    .collect();
    if parts.is_empty() {
        "agentpaw: all quiet".to_string()
    } else {
        format!("agentpaw: {}", parts.join(", "))
    }
}

/// Opens the Character window for a new character (None) or an imported one, or brings that
/// one to the front if it is open already.
pub fn open_character(app: &AppHandle, id: Option<&str>) -> Result<(), String> {
    let label = character_label(id);
    if let Some(window) = app.get_webview_window(&label) {
        let _ = window.unminimize();
        window.show().map_err(|e| e.to_string())?;
        return window.set_focus().map_err(|e| e.to_string());
    }
    let id_json = serde_json::to_string(&id).unwrap_or_else(|_| "null".to_string());
    WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html".into()))
        .title(if id.is_some() { "Edit character" } else { "New character" })
        .initialization_script(&format!("window.__PET_VIEW__ = \"character\"; window.__CHARACTER_ID__ = {id_json};"))
        .inner_size(760.0, 760.0)
        .min_inner_size(600.0, 560.0)
        .resizable(true)
        .build()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// Window label for the Character window: one per character, one for a new character.
pub fn character_label(id: Option<&str>) -> String {
    match id {
        Some(id) => format!("character-{}", label_for(id).trim_start_matches("pet-")),
        None => "character-new".to_string(),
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
        PetView { project: "p".into(), state, text: None, name: None, avatar: None, tool: None, born: None }
    }

    #[test]
    fn hatching_from_settings_takes_a_folder_and_refuses_what_cannot_open() {
        let mut store = Store::default();
        assert_eq!(check_hatch(&store, r"D:\work\my api\", 2), Ok("my api".to_string()));
        assert_eq!(check_hatch(&store, "docs", 2), Ok("docs".to_string()));
        assert!(check_hatch(&store, "  ", 2).is_err());
        hatch_in(&mut store, "docs", Some("Mochi"));
        assert!(check_hatch(&store, "C:/x/docs", 2).unwrap_err().contains("Mochi"));
        hatch_in(&mut store, "api", None);
        assert!(check_hatch(&store, "web", 2).unwrap_err().contains("2 pets"));
    }

    #[test]
    fn projects_without_a_pet_are_offered() {
        let mut store = Store::default();
        hatch_in(&mut store, "p", None);
        let mut other = view(PetState::Work);
        other.project = "web".into();
        let mut unnamed = view(PetState::Idle);
        unnamed.project = String::new();
        assert_eq!(without_pet(&[view(PetState::Idle), other, unnamed], &store), vec!["web".to_string()]);
    }

    #[test]
    fn tray_summary_puts_what_needs_you_first() {
        assert_eq!(tray_summary(&[], 0), "agentpaw: all quiet");
        assert_eq!(tray_summary(&[view(PetState::Idle), view(PetState::Sleep)], 0), "agentpaw: all quiet");
        let views = [view(PetState::Work), view(PetState::Think), view(PetState::Wait), view(PetState::Error)];
        assert_eq!(tray_summary(&views, 0), "agentpaw: 1 waiting for you, 1 with an error, 2 working");
        assert_eq!(tray_summary(&[], 1), "agentpaw: 1 pet yawning or sleeping");
        assert_eq!(tray_summary(&views[..1], 2), "agentpaw: 1 working, 2 pets yawning or sleeping");
    }

    #[test]
    fn sleeping_counts_pets_asleep() {
        let shown = [pv("a", PetState::Sleep), pv("b", PetState::Work), pv("c", PetState::Sleep)];
        assert_eq!(sleeping(&shown), 2);
    }

    fn pv(project: &str, state: PetState) -> PetView {
        PetView { project: project.into(), state, text: Some(format!("line {project}")), name: None, avatar: None, tool: None, born: None }
    }

    fn store_with(hatched: &[&str]) -> Store {
        let mut store = Store::default();
        for p in hatched {
            hatch_in(&mut store, p, None);
        }
        store
    }

    #[test]
    fn no_pet_shows_until_one_is_hatched() {
        let views = [pv("api", PetState::Work), pv("docs", PetState::Wait), pv("", PetState::Think)];
        assert!(fold(&views, &Store::default()).is_empty());
        assert!(fold(&[], &Store::default()).is_empty());
    }

    #[test]
    fn a_hatched_pet_shows_only_its_own_project() {
        let mut store = Store::default();
        hatch_in(&mut store, "docs", Some(" Mochi "));
        let views = [pv("api", PetState::Work), pv("docs", PetState::Wait)];
        let shown = fold(&views, &store);
        assert_eq!(shown, vec![PetView { name: Some("Mochi".into()), ..pv("docs", PetState::Wait) }]);
    }

    #[test]
    fn a_pet_hears_its_tool_and_when_it_was_hatched() {
        let mut store = Store::default();
        hatch_in(&mut store, "api", None);
        store.born.insert("api".into(), 1_700_000_000_000);
        let working = PetView { tool: Some("Grep".into()), ..pv("api", PetState::Work) };
        let shown = fold(&[working], &store);
        assert_eq!((shown[0].tool.as_deref(), shown[0].born), (Some("Grep"), Some(1_700_000_000_000)));
        let asleep = fold(&[], &store);
        assert_eq!((asleep[0].tool.as_deref(), asleep[0].born), (None, Some(1_700_000_000_000)));
    }

    #[test]
    fn a_hatched_pet_carries_its_own_avatar() {
        let mut store = Store::default();
        hatch_in(&mut store, "api", Some("Pip"));
        store.avatars.insert("api".into(), "pip-penguin".into());
        let shown = fold(&[pv("api", PetState::Work)], &store);
        assert_eq!(shown[0].avatar.as_deref(), Some("pip-penguin"));
        assert_eq!(fold(&[], &store)[0].avatar.as_deref(), Some("pip-penguin"), "also while asleep");
    }

    #[test]
    fn a_hatched_pet_with_no_sessions_sleeps_under_its_name() {
        let mut store = Store::default();
        hatch_in(&mut store, "quiet", Some("Nap"));
        let shown = fold(&[], &store);
        assert_eq!(shown, vec![PetView { project: "quiet".into(), state: PetState::Sleep, text: None, name: Some("Nap".into()), avatar: None, tool: None, born: None }]);
    }

    #[test]
    fn hatching_once_per_project_names_it_flora_by_default() {
        let mut store = store_with(&["api", "web"]);
        assert_eq!(name_of(&store, "api"), DEFAULT_NAME);
        assert_eq!(name_of(&store, "web"), DEFAULT_NAME);
        hatch_in(&mut store, "api", Some("Rex"));
        hatch_in(&mut store, "api", None);
        assert_eq!(name_of(&store, "api"), "Rex", "hatched again with no name: keeps its name");
        assert_eq!(store.hatched.len(), 2, "one pet per project");
        assert_eq!(fold(&[pv("api", PetState::Work)], &store).len(), 2);
    }

    #[test]
    fn names_are_cleaned() {
        assert_eq!(clean_name("  Mochi\u{7} "), Some("Mochi".into()));
        assert_eq!(clean_name("   "), None);
        assert_eq!(clean_name(&"x".repeat(50)).unwrap().chars().count(), MAX_NAME);
        assert_eq!(name_of(&Store::default(), "old"), "old", "a pet from before names uses its project");
    }

    #[test]
    fn character_windows_have_one_label_each() {
        assert_eq!(character_label(None), "character-new");
        assert_eq!(character_label(Some("snow-pup")), character_label(Some("snow-pup")));
        assert_ne!(character_label(Some("snow-pup")), character_label(Some("other")));
        assert!(character_label(Some("snow-pup")).starts_with("character-"));
    }

    #[test]
    fn init_script_quotes_the_project_safely() {
        assert_eq!(init_script("app"), "window.__PET_PROJECT__ = \"app\";");
        assert_eq!(init_script("a\"b"), "window.__PET_PROJECT__ = \"a\\\"b\";");
    }
}
