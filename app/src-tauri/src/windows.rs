//! Each project has at most one pet, hatched by the user, which shows that project's sessions.
//! Releasing it closes it. The starter pet (`STARTER`) is not tied to a project: it shows
//! whatever needs the user most in the projects without a pet. The first start hatches it.
//!
//! A pet asleep for the hide time fades away: its window turns see-through and lets clicks
//! pass (it is not hidden, so showing it again never takes the focus). It comes back when its
//! project is active again, or from the tray's "Show all pets". The pets start that way too, so
//! signing in to Windows puts none on the screen.
//!
//! The user can also send a pet away at once ("Hide this pet", "Hide all pets"). It comes back with
//! the next prompt, or when Claude needs the user.
//!
//! Windows are opened on the main thread, at most one per project, and no more than the
//! `max_pet_windows` setting in total. Each pet remembers where it was left.

use std::collections::{HashMap, HashSet};
use std::ops::RangeInclusive;
use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};

use tauri::window::Color;
use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

use crate::bridge::{PetState, PetView};
use crate::placement::{self, Area, Spot, Store};

pub const SETTINGS_LABEL: &str = "settings";
/// A settings window whose page is not ready after this long is shown as it is.
const SETTINGS_WAIT: std::time::Duration = std::time::Duration::from_secs(4);
pub const TRAY_ID: &str = "main";
/// The sizes a pet can have, in percent. The page has the same range (petSize.ts).
const SIZES: RangeInclusive<u32> = 50..=200;
const CELL: f64 = 272.0; // a medium pet's window plus a gap
const COLUMNS: usize = 4;
/// Minimized windows report a position far off screen; that is not a place to remember.
const OFF_SCREEN: i32 = -30_000;

/// The starter pet's place among the projects. No folder can have this name.
pub const STARTER: &str = "*";

/// A project's name in a message.
fn place(project: &str) -> &str {
    if project == STARTER { "every other project" } else { project }
}

/// Project pets that have a window this run, the last views from the bridge (one per project,
/// before folding), and the saved placements and hatched projects.
pub struct Pets {
    opened: Mutex<HashSet<String>>,
    /// Pets that have faded away: their windows let clicks pass through.
    away: Mutex<HashSet<String>>,
    /// Pets the user sent away, each with the last state seen since.
    hidden: Mutex<HashMap<String, PetState>>,
    /// Pets whose windows let the mouse pass now: faded, or the mouse is beside the pet.
    passing: Mutex<HashSet<String>>,
    /// Whether a mouse button was down at the last look.
    mouse_down: AtomicBool,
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
            hidden: Mutex::new(HashMap::new()),
            passing: Mutex::new(HashSet::new()),
            mouse_down: AtomicBool::new(false),
            last: Mutex::new(Vec::new()),
            store: Mutex::new(placement::load(&path)),
            path,
            layout: Mutex::new(None),
        }
    }

    /// The pets from last time start faded away, unless they are never to fade (`hide_after` 0).
    pub fn start_away(&self, hide_after: u64) {
        if hide_after > 0 {
            *self.away.lock().unwrap() = self.store.lock().unwrap().hatched.iter().cloned().collect();
        }
    }

    pub fn remember(&self, views: &[PetView]) {
        *self.last.lock().unwrap() = views.to_vec();
        let now = self.shown();
        self.hidden.lock().unwrap().retain(|project, seen| {
            let state = now.iter().find(|v| &v.project == project).map_or(PetState::Sleep, |v| v.state);
            let before = std::mem::replace(seen, state);
            !brings_back(before, state)
        });
    }

    /// What the pet windows show: one view per hatched pet.
    pub fn shown(&self) -> Vec<PetView> {
        let store = self.store.lock().unwrap().clone();
        let mut views = fold(&self.last.lock().unwrap(), &store);
        let hidden = self.hidden.lock().unwrap();
        for view in &mut views {
            view.hidden = hidden.contains_key(&view.project);
        }
        views
    }

    /// Sends away one pet, or all of them.
    fn hide(&self, only: Option<&str>) {
        let now = self.shown();
        let chosen = now.into_iter().filter(|v| only.is_none_or(|project| v.project == project));
        self.hidden.lock().unwrap().extend(chosen.map(|v| (v.project, v.state)));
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

    /// Does what a hatch command asks, apart from the windows, and returns the answer to it.
    /// `avatar` is an id and its display name. Checked and recorded in one step, so commands
    /// in quick succession can't get past the limit.
    pub fn command_hatch(
        &self,
        project: &str,
        name: Option<&str>,
        avatar: Option<(&str, &str)>,
        max: usize,
    ) -> Result<(Hatching, String), String> {
        let mut store = self.store.lock().unwrap();
        let (what, answer) = plan_hatch(&store, project, name, avatar.map(|(_, shown)| shown), max)?;
        match what {
            Hatching::New => record_hatch(&mut store, project, name, avatar.map(|(id, _)| id)),
            Hatching::Change => {
                if let Some(name) = name.and_then(clean_name) {
                    store.names.insert(project.to_string(), name);
                }
                if let Some((id, _)) = avatar {
                    store.avatars.insert(project.to_string(), id.to_string());
                }
            }
            Hatching::Wave => {}
        }
        Ok((what, answer))
    }

    /// Does what a release command asks, apart from the window, and returns the answer to it.
    pub fn command_release(&self, project: &str) -> Result<String, String> {
        let mut store = self.store.lock().unwrap();
        if !store.hatched.remove(project) {
            return Err(format!("{} has no pet", place(project)));
        }
        Ok(format!("released {}. Hatch again to bring it back.", name_of(&store, project)))
    }

    /// Writes the placements to disk. A failure is logged; the pets keep working.
    pub fn save_now(&self) {
        let store = self.store.lock().unwrap().clone();
        if let Err(e) = placement::save(&self.path, &store) {
            eprintln!("agentpaw: could not save pet positions: {e}");
        }
    }
}

/// Whether a pet the user sent away comes back as its state changes: for a new prompt, work that
/// starts from rest, or something the user must see. The rest of the task it was hidden in does not.
fn brings_back(before: PetState, now: PetState) -> bool {
    use PetState::{Error, Idle, Sleep, Success, Think, Wait, Work};
    now != before
        && match now {
            Think | Wait | Error => true, // only a prompt makes Claude think
            Work => matches!(before, Sleep | Idle | Success),
            Sleep | Idle | Success => false,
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
        return Err(format!("{} already has a pet: {}.", place(&project), name_of(store, &project)));
    }
    check_room(store, max)?;
    Ok(project)
}

fn check_room(store: &Store, max: usize) -> Result<(), String> {
    if store.hatched.len() >= max {
        return Err(format!("You already have {max} pets, the most allowed. Release one or raise the limit."));
    }
    Ok(())
}

/// What a hatch command does.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Hatching {
    /// A new pet.
    New,
    /// The project has a pet: it gets the name or avatar asked for.
    Change,
    /// The project has a pet and nothing else was asked: it only waves.
    Wave,
}

/// Decides what a hatch command does, with the answer to show. `avatar` is the display name of
/// the one asked for. Fails when there is no room for a new pet.
fn plan_hatch(store: &Store, project: &str, name: Option<&str>, avatar: Option<&str>, max: usize) -> Result<(Hatching, String), String> {
    let new = !store.hatched.contains(project);
    let named = name.and_then(clean_name);
    let shown = named.clone().unwrap_or_else(|| match store.names.get(project) {
        None if new => DEFAULT_NAME.to_string(),
        _ => name_of(store, project),
    });
    let place = place(project);
    if new {
        check_room(store, max)?;
        return Ok((Hatching::New, format!("hatched {shown} for {place}.")));
    }
    Ok(match (avatar, named) {
        (Some(avatar), _) => (Hatching::Change, format!("{shown}, the pet for {place}, is now {avatar}.")),
        (None, Some(_)) => (Hatching::Change, format!("the pet for {place} is now called {shown}.")),
        (None, None) => (Hatching::Wave, format!("{place} already has a pet: {shown}.")),
    })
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

/// Script that runs before the page loads and tells it which project it belongs to, and whether
/// the pet starts faded away.
pub fn init_script(project: &str, away: bool) -> String {
    let value = serde_json::to_string(project).unwrap_or_else(|_| "\"\"".to_string());
    format!("window.__PET_PROJECT__ = {value}; window.__PET_AWAY__ = {away};")
}

pub fn cap(app: &AppHandle) -> usize {
    let file = app.state::<crate::SettingsFile>();
    let max = file.current.lock().unwrap().max_pet_windows;
    max as usize
}

/// What the windows show: each hatched project's view, under its pet's name and avatar.
/// A hatched pet with no sessions gets a sleeping view, so it still knows its name. Sessions in
/// projects without a pet show on the starter pet, the most urgent one with its project's name.
pub fn fold(views: &[PetView], store: &Store) -> Vec<PetView> {
    store
        .hatched
        .iter()
        .map(|project| {
            let view = if project == STARTER {
                views.iter().filter(|v| !store.hatched.contains(&v.project)).max_by_key(|v| v.state)
            } else {
                views.iter().find(|v| &v.project == project)
            };
            // The starter pet moves between projects, so it takes the latest failure of them all.
            let failure = if project == STARTER {
                views.iter().filter(|v| !store.hatched.contains(&v.project)).filter_map(|v| v.failure).max()
            } else {
                view.and_then(|v| v.failure)
            };
            let (state, text, tool) = match view {
                Some(view) if project == STARTER && !view.project.is_empty() => {
                    let text = view.text.as_ref().map(|t| format!("{}: {t}", view.project));
                    (view.state, text, view.tool.clone())
                }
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
                size: store.sizes.get(project).copied(),
                failure,
                hidden: false,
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
        // Before opening, so an active project's pet doesn't start faded.
        let back = view.state != PetState::Sleep && !view.hidden && pets.away.lock().unwrap().remove(&view.project);
        let gone = view.hidden && pets.away.lock().unwrap().insert(view.project.clone());
        ensure_open(app, &view.project);
        if back || gone {
            pass_clicks(app, &view.project, gone);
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
    let pets = app.state::<Pets>();
    let mut passing = pets.passing.lock().unwrap();
    if passing.contains(project) == pass {
        return;
    }
    if let Some(window) = app.get_webview_window(&label_for(project))
        && window.set_ignore_cursor_events(pass).is_ok()
    {
        if pass {
            passing.insert(project.to_string());
        } else {
            passing.remove(project);
        }
    }
}

/// The page's answer to `pet-cursor`: whether the mouse is on the pet. A faded pet never takes
/// the mouse. Main thread only.
pub fn set_solid(app: &AppHandle, project: &str, solid: bool) {
    let pets = app.state::<Pets>();
    if pets.away.lock().unwrap().contains(project) || mouse_held() {
        return;
    }
    pass_clicks(app, project, !solid);
}

/// Tells the pet window under the mouse where the mouse is. A window that lets the mouse pass
/// gets no mouse events of its own, so the app has to look. Main thread only.
pub fn track_cursor(app: &AppHandle) {
    use tauri::Emitter;
    let pets = app.state::<Pets>();
    let held = mouse_held();
    if pets.mouse_down.swap(held, Ordering::Relaxed) && !held {
        // Windows keeps the release of a window drag to itself; a held pet lands on this.
        let _ = app.emit("mouse-released", ());
    }
    let projects: Vec<String> = {
        let away = pets.away.lock().unwrap();
        pets.opened.lock().unwrap().iter().filter(|p| !away.contains(*p)).cloned().collect()
    };
    // Nothing changes mid-press, so a drag or a click is never cut off.
    if projects.is_empty() || held {
        return;
    }
    let Ok(cursor) = app.cursor_position() else { return };
    for project in projects {
        let label = label_for(&project);
        let Some(window) = app.get_webview_window(&label) else { continue };
        let (Ok(at), Ok(size), Ok(scale)) = (window.inner_position(), window.inner_size(), window.scale_factor()) else {
            continue;
        };
        let inside = local_point((cursor.x, cursor.y), (at.x, at.y), (size.width, size.height), scale);
        if let Some((x, y)) = inside {
            let _ = app.emit_to(label.as_str(), "pet-cursor", serde_json::json!({ "x": x, "y": y }));
        }
    }
}

/// A screen point in a window's own logical pixels, or None when it is outside the window.
fn local_point(cursor: (f64, f64), at: (i32, i32), size: (u32, u32), scale: f64) -> Option<(f64, f64)> {
    let (x, y) = (cursor.0 - f64::from(at.0), cursor.1 - f64::from(at.1));
    let inside = x >= 0.0 && y >= 0.0 && x < f64::from(size.0) && y < f64::from(size.1);
    (inside && scale > 0.0).then(|| (x / scale, y / scale))
}

#[cfg(windows)]
fn mouse_held() -> bool {
    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetAsyncKeyState(key: i32) -> i16;
    }
    // Left and right button; the top bit is "down now".
    [1, 2].iter().any(|key| unsafe { GetAsyncKeyState(*key) } < 0)
}

#[cfg(not(windows))]
fn mouse_held() -> bool {
    false
}

/// Has Windows move the window with the mouse until the button comes up. False if it is up already.
/// Main thread only.
///
/// Not Tauri's `start_dragging`: that ignores every call after one that came too late, when the
/// button was up and Windows started no move, so the pet could not be carried until a restart.
#[cfg(windows)]
pub fn drag(window: &WebviewWindow) -> bool {
    use std::ffi::c_void;
    #[link(name = "user32")]
    unsafe extern "system" {
        fn ReleaseCapture() -> i32;
        fn PostMessageW(window: *mut c_void, message: u32, wparam: usize, lparam: isize) -> i32;
    }
    const WM_NCLBUTTONDOWN: u32 = 0x00A1;
    const HTCAPTION: usize = 2;
    if !mouse_held() {
        return false;
    }
    let (Ok(hwnd), Ok(at)) = (window.hwnd(), window.cursor_position()) else { return false };
    // As if the button went down on a title bar.
    unsafe {
        ReleaseCapture();
        PostMessageW(hwnd.0, WM_NCLBUTTONDOWN, HTCAPTION, point_param(at.x as i32, at.y as i32)) != 0
    }
}

#[cfg(not(windows))]
pub fn drag(window: &WebviewWindow) -> bool {
    window.start_dragging().is_ok()
}

/// A screen point as a mouse message carries it: x in the low 16 bits, y in the next 16.
#[cfg(windows)]
fn point_param(x: i32, y: i32) -> isize {
    (((y as u16 as u32) << 16) | x as u16 as u32) as i32 as isize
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

/// "Hide this pet" in its menu. Main thread only.
pub fn hide(app: &AppHandle, project: &str) {
    app.state::<Pets>().hide(Some(project));
    publish(app);
}

/// Tray "Hide all pets". Main thread only.
pub fn hide_all(app: &AppHandle) {
    app.state::<Pets>().hide(None);
    publish(app);
}

/// Tray "Show all pets": every faded pet comes back and starts its hide time again, and so
/// does every pet the user hid.
/// Main thread only.
pub fn wake_all(app: &AppHandle) {
    use tauri::Emitter;
    app.state::<Pets>().hidden.lock().unwrap().clear();
    let faded: Vec<String> = app.state::<Pets>().away.lock().unwrap().drain().collect();
    for project in faded {
        pass_clicks(app, &project, false);
    }
    publish(app); // tells the pages they are not hidden any more
    let _ = app.emit("pets-wake", ());
}

/// Brings one pet back if it has faded, and makes it wave. Main thread only.
pub fn wave(app: &AppHandle, project: &str) {
    use tauri::Emitter;
    set_away(app, project, false);
    let _ = app.emit_to(label_for(project).as_str(), "pets-wake", ());
    let _ = app.emit("pet-say", crate::bridge::Say { project: project.to_string(), text: "Here I am!".into() });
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

/// The window for a pet of this size, in logical pixels: the pet, room for its bubble above, and a
/// margin. The page has the same sums (petSize.ts).
fn window_for(percent: u32) -> (f64, f64) {
    let scale = f64::from(percent) / 100.0;
    ((144.0 * scale + 112.0).max(256.0), 156.0 * scale + 100.0)
}

/// Where a pet's feet are in its window, in logical pixels: above the margin, in the middle.
fn feet_in(percent: u32) -> (f64, f64) {
    let (width, height) = window_for(percent);
    (width / 2.0, height - 50.0)
}

/// Where the window goes when its pet gets another size, so that the feet stay where they are on
/// screen. They are at `feet` in the window at `at` now. `top` is the top of the screen: a pet that
/// was below it does not grow past it, which would hide its bubble.
fn resized(at: Spot, feet: (f64, f64), before: u32, percent: u32, scale: f64, top: Option<i32>) -> Spot {
    let window_at = |percent| {
        let new = feet_in(percent);
        Spot { x: at.x + ((feet.0 - new.0) * scale).round() as i32, y: at.y + ((feet.1 - new.1) * scale).round() as i32 }
    };
    let to = window_at(percent);
    Spot { y: top.filter(|top| window_at(before).y >= *top).map_or(to.y, |top| to.y.max(top)), ..to }
}

/// Makes a pet larger or smaller, and remembers it. `feet`: see `resized`. Main thread only.
pub fn set_size(app: &AppHandle, project: &str, percent: u32, feet: (f64, f64)) -> Result<(), String> {
    if !SIZES.contains(&percent) {
        return Err(format!("a pet can't be {percent}% large"));
    }
    let pets = app.state::<Pets>();
    let before = pets.store.lock().unwrap().sizes.insert(project.to_string(), percent).unwrap_or(100);
    if let Some(window) = app.get_webview_window(&label_for(project)) {
        let (width, height) = window_for(percent);
        if let (Ok(at), Ok(scale)) = (window.outer_position(), window.scale_factor()) {
            let top = window.current_monitor().ok().flatten().map(|m| m.work_area().position.y);
            let spot = resized(Spot { x: at.x, y: at.y }, feet, before, percent, scale, top);
            let _ = window.set_size(tauri::LogicalSize::new(width, height));
            let _ = window.set_position(PhysicalPosition::new(spot.x, spot.y));
        }
    }
    pets.save_now();
    publish(app);
    Ok(())
}

fn open(app: &AppHandle, project: &str, slot: usize) {
    let size = app.state::<Pets>().store.lock().unwrap().sizes.get(project).copied().unwrap_or(100);
    let (width, height) = window_for(size);
    let x = 40.0 + (slot % COLUMNS) as f64 * CELL;
    let y = 40.0 + (slot / COLUMNS) as f64 * CELL;
    let away = app.state::<Pets>().away.lock().unwrap().contains(project);
    let built = WebviewWindowBuilder::new(app, label_for(project), WebviewUrl::App("index.html".into()))
        .title("agentpaw")
        .initialization_script(&init_script(project, away))
        .inner_size(width, height)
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

    if away {
        pass_clicks(app, project, true);
    }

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
            pets.hidden.lock().unwrap().remove(&owner);
            pets.passing.lock().unwrap().remove(&owner);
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
    record_hatch(&mut app.state::<Pets>().store.lock().unwrap(), project, name, avatar);
    show_hatched(app, project);
}

/// Saves the pets and shows them, after `command_hatch`. Main thread only.
pub fn show_hatched(app: &AppHandle, project: &str) {
    app.state::<Pets>().save_now();
    app.state::<Pets>().hidden.lock().unwrap().remove(project);
    set_away(app, project, false);
    ensure_open(app, project);
    publish(app);
}

fn record_hatch(store: &mut Store, project: &str, name: Option<&str>, avatar: Option<&str>) {
    hatch_in(store, project, name);
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64);
    store.born.insert(project.to_string(), now);
    if let Some(avatar) = avatar {
        store.avatars.insert(project.to_string(), avatar.to_string());
    }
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

/// A theme's `--surface` colour (theme.css), so a window has it before its page is drawn.
fn surface(theme: &str, system_dark: bool) -> Color {
    let (r, g, b) = match theme {
        "dark" => (0x11, 0x13, 0x1f),
        "navy" => (0x14, 0x17, 0x2e),
        "charcoal" => (0x17, 0x18, 0x1c),
        "plum" => (0x1b, 0x15, 0x27),
        "cocoa" => (0x1c, 0x17, 0x14),
        "pine" => (0x10, 0x1a, 0x19),
        "system" if system_dark => return surface("dark", true),
        _ => (0xf4, 0xf2, 0xff),
    };
    Color(r, g, b, 255)
}

/// Puts a window above the others and gives it the focus. Main thread only: from another thread
/// the focus request can run before the window is shown, and is then ignored.
fn bring_to_front(window: &WebviewWindow) {
    let _ = window.unminimize();
    let _ = window.show();
    // Windows may refuse the focus to an app in the background. On top and back again puts the
    // window above the others also then, and it does not stay on top.
    let _ = window.set_always_on_top(true);
    let _ = window.set_always_on_top(false);
    let _ = window.set_focus();
}

/// Shows a new settings window, once its page is drawn. Does nothing if it is already shown.
pub fn show_settings(app: &AppHandle) -> Result<(), String> {
    let main = app.clone();
    app.run_on_main_thread(move || {
        if let Some(window) = main.get_webview_window(SETTINGS_LABEL) {
            if !window.is_visible().unwrap_or(false) {
                bring_to_front(&window);
            }
        }
    })
    .map_err(|e| e.to_string())
}

/// Opens the settings window, or brings it to the front. `welcome` shows the first steps. A new one stays hidden until its page
/// calls `settings_ready`, so it never shows an empty white window.
pub fn open_settings(app: &AppHandle, welcome: bool) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(SETTINGS_LABEL) {
        if !window.is_visible().unwrap_or(true) {
            return Ok(()); // still loading: it shows itself in a moment
        }
        return app.run_on_main_thread(move || bring_to_front(&window)).map_err(|e| e.to_string());
    }
    let system_dark =
        app.webview_windows().values().next().and_then(|w| w.theme().ok()) == Some(tauri::Theme::Dark);
    let theme = app.state::<crate::SettingsFile>().theme();
    let window = WebviewWindowBuilder::new(app, SETTINGS_LABEL, WebviewUrl::App("index.html".into()))
        .title("agentpaw settings")
        .initialization_script(format!("window.__PET_VIEW__ = \"settings\"; window.__WELCOME__ = {welcome};"))
        .inner_size(620.0, 660.0)
        .min_inner_size(520.0, 520.0)
        .resizable(true)
        .visible(false)
        .background_color(surface(&theme, system_dark))
        .build()
        .map_err(|e| e.to_string())?;
    // Back where it was left, if that spot is still on a monitor. It is still hidden, so it doesn't jump.
    let saved = app.state::<Pets>().store.lock().unwrap().settings_window;
    if let Some(wanted) = saved {
        let spot = placement::fit(wanted, window_size(&window), &monitor_areas(app));
        let _ = window.set_position(PhysicalPosition::new(spot.x, spot.y));
    }
    let (handle, moved) = (app.clone(), window.clone());
    window.on_window_event(move |event| match event {
        WindowEvent::Moved(pos) if pos.x > OFF_SCREEN && pos.y > OFF_SCREEN => {
            if !placement::fills(window_size(&moved), &monitor_areas(&handle)) {
                let spot = Spot { x: pos.x, y: pos.y };
                handle.state::<Pets>().store.lock().unwrap().settings_window = Some(spot);
            }
        }
        WindowEvent::Destroyed => handle.state::<Pets>().save_now(),
        _ => {}
    });
    // If the page never gets ready, show the window anyway rather than nothing.
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(SETTINGS_WAIT);
        let _ = show_settings(&app);
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Whether a pet hidden in the first state is still hidden after each of the others.
    fn hidden_through(states: &[PetState]) -> Vec<bool> {
        let pets = Pets::new(PathBuf::from("no-such-file"));
        pets.store.lock().unwrap().hatched.insert("p".to_string());
        pets.remember(&[view(states[0])]);
        pets.hide(Some("p"));
        assert!(pets.shown()[0].hidden);
        let after = |state: &PetState| {
            pets.remember(&[view(*state)]);
            pets.shown()[0].hidden
        };
        states[1..].iter().map(after).collect()
    }

    #[test]
    fn a_hidden_pet_stays_away_until_there_is_new_work() {
        use PetState::{Error, Idle, Sleep, Success, Think, Wait, Work};
        assert_eq!(hidden_through(&[Success, Idle, Sleep, Idle, Think]), [true, true, true, false], "done for the day, then a prompt");
        assert_eq!(hidden_through(&[Think, Work, Success, Idle, Sleep]), [true; 4], "the rest of the task");
        assert_eq!(hidden_through(&[Work, Work, Wait]), [true, false], "Claude needs the user");
        assert_eq!(hidden_through(&[Wait, Wait, Work, Wait]), [true, true, false], "hidden while it waits: the next wait");
        assert_eq!(hidden_through(&[Work, Success, Think, Work, Success]), [true, false, false, false], "back is back");
        assert_eq!(hidden_through(&[Sleep, Work]), [false]);
        assert_eq!(hidden_through(&[Work, Error]), [false]);
    }

    #[test]
    fn hide_all_sends_every_pet_away_and_each_comes_back_for_its_own_work() {
        let pets = Pets::new(PathBuf::from("no-such-file"));
        pets.store.lock().unwrap().hatched.extend(["p".to_string(), "asleep".to_string()]);
        pets.remember(&[view(PetState::Success)]);
        pets.hide(None);
        let hidden = || pets.shown().into_iter().map(|v| (v.project, v.hidden)).collect::<Vec<_>>();
        assert_eq!(hidden(), [("asleep".to_string(), true), ("p".to_string(), true)]);
        pets.remember(&[view(PetState::Think)]);
        assert_eq!(hidden(), [("asleep".to_string(), true), ("p".to_string(), false)]);
    }

    #[cfg(windows)]
    #[test]
    fn a_mouse_message_carries_points_left_of_and_above_the_main_screen() {
        for (x, y) in [(0, 0), (1919, 1079), (-1200, 40), (300, -900), (-1, -1)] {
            let param = point_param(x, y);
            assert_eq!((i32::from(param as i16), i32::from((param >> 16) as i16)), (x, y));
        }
    }

    #[test]
    fn the_settings_window_starts_in_the_colour_of_its_theme() {
        let css = include_str!("../../src/theme.css");
        for theme in crate::settings::THEMES.into_iter().filter(|t| *t != "system") {
            let block = css.split(&format!(":root[data-theme=\"{theme}\"] {{")).nth(1).unwrap();
            let want = block.split("--surface: ").nth(1).unwrap().split(';').next().unwrap();
            let Color(r, g, b, a) = surface(theme, false);
            assert_eq!((format!("#{r:02x}{g:02x}{b:02x}").as_str(), a), (want, 255), "{theme}");
        }
        assert_eq!(surface("system", true), surface("dark", false));
        assert_eq!(surface("system", false), surface("light", false));
    }

    #[test]
    fn a_pet_that_changes_size_keeps_its_feet_in_place() {
        assert_eq!((window_for(100), window_for(200), window_for(75)), ((256.0, 256.0), (400.0, 412.0), (256.0, 217.0)));
        let at = Spot { x: 500, y: 600 };
        // On a 150 % screen: 72 px left and 156 px up, times 1.5.
        let big = resized(at, feet_in(100), 100, 200, 1.5, Some(0));
        assert_eq!(big, Spot { x: 392, y: 366 });
        assert_eq!(resized(big, feet_in(200), 200, 100, 1.5, Some(0)), at, "and back");
        // From the larger window the slider uses, where the feet are elsewhere: the same place.
        assert_eq!(resized(big, feet_in(200), 100, 100, 1.5, Some(0)), at);
        assert_eq!(resized(big, feet_in(200), 100, 200, 1.5, Some(0)), big);
        // Near the top it stops there; a pet the user put past the top is left alone.
        assert_eq!(resized(Spot { x: 500, y: 20 }, feet_in(100), 100, 200, 1.0, Some(0)).y, 0);
        assert_eq!(resized(Spot { x: 428, y: -136 }, feet_in(200), 100, 200, 1.0, Some(0)).y, 0);
        assert_eq!(resized(Spot { x: 500, y: -30 }, feet_in(100), 100, 200, 1.0, Some(0)).y, -186);
    }

    #[test]
    fn each_pet_shows_its_own_size() {
        let mut store = store_with(&["api", "docs"]);
        store.sizes.insert("api".into(), 150);
        let sizes: Vec<_> = fold(&[], &store).into_iter().map(|v| (v.project, v.size)).collect();
        assert_eq!(sizes, [("api".to_string(), Some(150)), ("docs".to_string(), None)]);
    }

    #[test]
    fn the_mouse_is_placed_in_the_windows_own_pixels() {
        let (at, size) = ((-100, 50), (384, 384)); // a 256 px window at 150 %
        assert_eq!(local_point((-100.0, 50.0), at, size, 1.5), Some((0.0, 0.0)));
        assert_eq!(local_point((50.0, 200.0), at, size, 1.5), Some((100.0, 100.0)));
        for outside in [(-101.0, 60.0), (0.0, 49.0), (284.0, 60.0), (0.0, 434.0)] {
            assert_eq!(local_point(outside, at, size, 1.5), None, "{outside:?}");
        }
    }

    #[test]
    fn labels_are_stable_distinct_and_valid() {
        assert_eq!(label_for("app"), label_for("app"));
        assert_ne!(label_for("app"), label_for("other"));
        let label = label_for("my app: v2");
        assert!(label.starts_with("pet-"));
        assert!(label.chars().all(|c| c.is_ascii_alphanumeric() || c == '-'), "{label}");
    }

    fn view(state: PetState) -> PetView {
        PetView { project: "p".into(), state, text: None, name: None, avatar: None, tool: None, born: None, size: None, failure: None, hidden: false }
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
        PetView { project: project.into(), state, text: Some(format!("line {project}")), name: None, avatar: None, tool: None, born: None, size: None, failure: None, hidden: false }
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
        let failed = PetView { failure: Some(4), ..working.clone() };
        assert_eq!(fold(&[failed], &store)[0].failure, Some(4));
        let shown = fold(&[working], &store);
        assert_eq!((shown[0].tool.as_deref(), shown[0].born), (Some("Grep"), Some(1_700_000_000_000)));
        let asleep = fold(&[], &store);
        assert_eq!((asleep[0].tool.as_deref(), asleep[0].born), (None, Some(1_700_000_000_000)));
    }

    #[test]
    fn a_hatch_command_makes_changes_or_finds_the_pet() {
        let mut store = Store::default();
        assert_eq!(plan_hatch(&store, "api", None, None, 1), Ok((Hatching::New, "hatched Flora for api.".into())));
        hatch_in(&mut store, "api", Some("Rusty"));
        let again = |name, avatar| plan_hatch(&store, "api", name, avatar, 1).unwrap();
        assert_eq!(again(None, None), (Hatching::Wave, "api already has a pet: Rusty.".into()));
        assert_eq!(again(None, Some("Fox")), (Hatching::Change, "Rusty, the pet for api, is now Fox.".into()));
        assert_eq!(again(Some("Pip"), None), (Hatching::Change, "the pet for api is now called Pip.".into()));
        assert!(plan_hatch(&store, "web", None, None, 1).unwrap_err().contains("the most allowed"));
        store.hatched.remove("api");
        assert_eq!(plan_hatch(&store, "api", None, None, 1).unwrap().1, "hatched Rusty for api.", "its old name");
    }

    #[test]
    fn only_a_hatched_pet_can_be_released() {
        let pets = Pets::new(PathBuf::from("no-such-file"));
        hatch_in(&mut pets.store.lock().unwrap(), "api", Some("Rusty"));
        assert!(pets.command_release("api").unwrap().contains("Rusty"));
        assert_eq!(pets.command_release("api"), Err("api has no pet".into()));
    }

    #[test]
    fn hatch_commands_are_recorded_at_once_and_stop_at_the_limit() {
        let pets = Pets::new(PathBuf::from("no-such-file"));
        let hatch = |project, name, avatar| pets.command_hatch(project, name, avatar, 2).map(|(what, _)| what);
        assert_eq!(hatch("api", None, Some(("slime", "Slime"))), Ok(Hatching::New));
        assert_eq!(hatch("web", None, None), Ok(Hatching::New));
        assert!(hatch("docs", None, None).is_err(), "the third is refused");
        assert_eq!(hatch("api", Some("Pip"), None), Ok(Hatching::Change));
        let api = &pets.named()[0];
        assert_eq!((api.name.as_str(), api.avatar.as_deref()), ("Pip", Some("slime")));
        let born = pets.shown()[0].born;
        assert_eq!(hatch("api", None, Some(("clad", "Clad"))), Ok(Hatching::Change));
        assert_eq!(pets.shown()[0].born, born, "no new egg for a change");
    }

    #[test]
    fn the_starter_pet_shows_the_most_urgent_project_without_a_pet() {
        let mut store = Store::default();
        for project in [STARTER, "api"] {
            hatch_in(&mut store, project, None);
        }
        let starter = |views: &[PetView]| fold(views, &store).into_iter().find(|v| v.project == STARTER).unwrap();
        assert_eq!(starter(&[]).state, PetState::Sleep);
        let view = |project: &str, state| PetView { project: project.into(), text: Some("busy".into()), ..view(state) };
        let views = [view("api", PetState::Wait), view("docs", PetState::Error), view("web", PetState::Work)];
        let failed = |project: &str, state, failure| PetView { failure: Some(failure), ..view(project, state) };
        assert_eq!(starter(&[failed("x", PetState::Wait, 2), failed("y", PetState::Work, 5)]).failure, Some(5));
        let shown = starter(&views);
        assert_eq!((shown.state, shown.text.as_deref()), (PetState::Error, Some("docs: busy")));
        // Its projects can still get their own pet, and its own place is never offered.
        assert_eq!(without_pet(&views, &store), ["docs", "web"]);
    }

    #[test]
    fn a_hatched_pet_carries_its_own_avatar() {
        let mut store = Store::default();
        hatch_in(&mut store, "api", Some("Pip"));
        store.avatars.insert("api".into(), "slime".into());
        let shown = fold(&[pv("api", PetState::Work)], &store);
        assert_eq!(shown[0].avatar.as_deref(), Some("slime"));
        assert_eq!(fold(&[], &store)[0].avatar.as_deref(), Some("slime"), "also while asleep");
    }

    #[test]
    fn a_hatched_pet_with_no_sessions_sleeps_under_its_name() {
        let mut store = Store::default();
        hatch_in(&mut store, "quiet", Some("Nap"));
        let shown = fold(&[], &store);
        assert_eq!(shown, vec![PetView { project: "quiet".into(), state: PetState::Sleep, text: None, name: Some("Nap".into()), avatar: None, tool: None, born: None, size: None, failure: None, hidden: false }]);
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
        assert_eq!(init_script("app", false), "window.__PET_PROJECT__ = \"app\"; window.__PET_AWAY__ = false;");
        assert_eq!(init_script("a\"b", true), "window.__PET_PROJECT__ = \"a\\\"b\"; window.__PET_AWAY__ = true;");
    }

    #[test]
    fn saved_pets_start_faded_unless_they_never_fade() {
        let started = |hide_after| {
            let pets = Pets::new(PathBuf::new());
            *pets.store.lock().unwrap() = store_with(&["api", STARTER]);
            pets.start_away(hide_after);
            pets.away.into_inner().unwrap()
        };
        assert_eq!(started(300), HashSet::from(["api".to_string(), STARTER.to_string()]));
        assert!(started(0).is_empty());
    }
}
