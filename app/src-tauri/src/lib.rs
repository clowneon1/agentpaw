mod autostart;
mod avatar;
mod bridge;
mod commands;
mod config;
mod gallery;
mod hook;
mod hooks;
mod imagesize;
mod placement;
mod settings;
mod tool;
mod update;
mod windows;

use std::path::PathBuf;
use std::sync::{Arc, Mutex};

/// The settings in use, and the file they are saved to.
pub struct SettingsFile {
    path: PathBuf,
    current: Mutex<settings::Settings>,
}

impl SettingsFile {
    /// The saved theme choice.
    pub fn theme(&self) -> String {
        self.current.lock().unwrap().theme.clone()
    }
}

/// The settings the app is using now.
#[tauri::command]
fn get_settings(file: tauri::State<'_, SettingsFile>) -> settings::Settings {
    file.current.lock().unwrap().clone()
}

/// Checks, saves and applies new settings. `reset`: the settings put back to the defaults. Returns what was saved, or the reason it was refused.
#[tauri::command]
fn save_settings(
    app: tauri::AppHandle,
    file: tauri::State<'_, SettingsFile>,
    pet: tauri::State<'_, Arc<bridge::Pet>>,
    settings: settings::Settings,
    reset: Option<Vec<String>>,
) -> Result<settings::Settings, String> {
    use tauri::Emitter;
    // A chosen avatar must exist. Checked here because only this command knows the folder.
    if settings.avatar != avatar::BUNDLED && !avatar::BUILTIN.contains(&settings.avatar.as_str()) {
        avatar::info(&avatars_dir()?, &settings.avatar)?;
    }
    settings::save_after_reset(&file.path, &settings, &reset.unwrap_or_default())?;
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

/// Folder that holds imported avatars.
fn avatars_dir() -> Result<PathBuf, String> {
    Ok(bridge::app_dir()?.join("avatars"))
}

/// Imported avatars that are readable and valid.
#[tauri::command]
fn list_avatars() -> Result<Vec<avatar::AvatarInfo>, String> {
    Ok(avatar::list(&avatars_dir()?))
}

/// An avatar's sheet as a data URL, for the preview and the pet.
#[tauri::command]
fn avatar_sheet(id: String) -> Result<String, String> {
    avatar::data_url(&avatars_dir()?, &id)
}

/// Saves a character from the Character window: the sheet as base64 PNG. `id` edits that
/// character; None makes a new one. Every window hears "avatars-changed".
#[tauri::command]
async fn save_character(
    app: tauri::AppHandle,
    id: Option<String>,
    name: String,
    description: String,
    sheet: String,
    reference: Option<String>,
) -> Result<avatar::AvatarInfo, String> {
    use tauri::Emitter;
    let png = avatar::base64_decode(&sheet).ok_or("the sheet did not arrive intact")?;
    let root = avatars_dir()?;
    let saved = avatar::save(&root, id.as_deref(), &name, &description, &png)?;
    if let Some(reference) = reference {
        let bytes = avatar::base64_decode(&reference).ok_or("the reference picture did not arrive intact")?;
        avatar::save_reference(&root, &saved.id, &bytes)?;
    }
    let _ = app.emit("avatars-changed", &saved.id);
    Ok(saved)
}

/// A character's reference picture as a data URL, or None.
#[tauri::command]
fn avatar_reference(id: String) -> Result<Option<String>, String> {
    avatar::reference_data_url(&avatars_dir()?, &id)
}

/// Saves a character as one `.agentpaw` file where the user chooses. None if cancelled.
#[tauri::command]
async fn export_character(app: tauri::AppHandle, id: String) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let text = avatar::pack(&avatars_dir()?, &id)?;
    let (tx, rx) = std::sync::mpsc::channel();
    app.dialog()
        .file()
        .add_filter("agentpaw character", &["agentpaw"])
        .set_file_name(format!("{id}.agentpaw"))
        .save_file(move |picked| {
            let _ = tx.send(picked);
        });
    let Ok(Some(file)) = rx.recv() else { return Ok(None) };
    let path = file.into_path().map_err(|e| e.to_string())?;
    std::fs::write(&path, text).map_err(|e| e.to_string())?;
    Ok(Some(path.display().to_string()))
}

/// Imports an `.agentpaw` file the user picks, as a new character. None if cancelled.
#[tauri::command]
async fn import_character(app: tauri::AppHandle) -> Result<Option<avatar::AvatarInfo>, String> {
    use tauri::Emitter;
    use tauri_plugin_dialog::DialogExt;
    let (tx, rx) = std::sync::mpsc::channel();
    app.dialog()
        .file()
        .add_filter("agentpaw character", &["agentpaw"])
        .pick_file(move |picked| {
            let _ = tx.send(picked);
        });
    let Ok(Some(file)) = rx.recv() else { return Ok(None) };
    let path = file.into_path().map_err(|e| e.to_string())?;
    let size = std::fs::metadata(&path).map_err(|e| e.to_string())?.len();
    if size > avatar::MAX_PACK_BYTES {
        return Err("this file is larger than 40 MB".into());
    }
    let text = std::fs::read_to_string(&path).map_err(|_| "this is not an .agentpaw file".to_string())?;
    let saved = avatar::unpack(&avatars_dir()?, &text)?;
    let _ = app.emit("avatars-changed", &saved.id);
    Ok(Some(saved))
}

/// The avatar gallery, read from GitHub. Runs only when the user opens the gallery.
#[tauri::command]
async fn gallery_list() -> Result<gallery::Catalog, String> {
    blocking(|| gallery::catalog(&gallery::fetch)).await
}

/// Downloads one avatar the user picked in the gallery. Settings hears "gallery-progress" on the
/// way, and every window "avatars-changed" at the end.
#[tauri::command]
async fn gallery_download(app: tauri::AppHandle, id: String) -> Result<avatar::AvatarInfo, String> {
    use tauri::Emitter;
    let root = avatars_dir()?;
    let teller = app.clone();
    let saved = blocking(move || {
        let tell = |percent: u8| {
            let _ = teller.emit_to("settings", "gallery-progress", serde_json::json!({ "id": id, "percent": percent }));
        };
        gallery::download(&root, &id, &gallery::fetch_reporting(&tell))
    })
    .await?;
    let _ = app.emit("avatars-changed", &saved.id);
    Ok(saved)
}

/// The newest release on GitHub. Runs only when the user opens the About tab.
#[tauri::command]
async fn update_check(app: tauri::AppHandle) -> Result<update::Update, String> {
    let current = app.package_info().version.to_string();
    blocking(move || update::check(&current, update::installed(), &gallery::fetch)).await
}

/// Downloads the newest release, starts its installer and quits, so that files can be replaced.
/// Settings hears "update-progress" on the way.
#[tauri::command]
async fn update_install(app: tauri::AppHandle) -> Result<(), String> {
    use tauri::Emitter;
    if !update::installed() {
        return Err("this copy was not installed, so it can't update itself; use the release page".into());
    }
    let teller = app.clone();
    let current = app.package_info().version.to_string();
    blocking(move || {
        let tell = |percent: u8| {
            let _ = teller.emit_to("settings", "update-progress", percent);
        };
        let folder = std::env::temp_dir().join("agentpaw-update");
        update::run(&update::download(&current, &folder, &gallery::fetch_release(&tell))?)
    })
    .await?;
    app.exit(0);
    Ok(())
}

/// Deletes a downloaded avatar (`id` is its id on this computer). Whatever used it goes back
/// to the default.
#[tauri::command]
async fn gallery_remove(app: tauri::AppHandle, id: String) -> Result<(), String> {
    use tauri::{Emitter, Manager};
    gallery::remove(&avatars_dir()?, &id)?;
    for pet in app.state::<windows::Pets>().named() {
        if pet.avatar.as_deref() == Some(id.as_str()) {
            on_main(&app, move |app| windows::set_avatar(app, &pet.project, None))?;
        }
    }
    let file = app.state::<SettingsFile>();
    let changed = {
        let mut current = file.current.lock().unwrap();
        if current.avatar == id {
            current.avatar = avatar::BUNDLED.to_string();
            settings::save(&file.path, &current)?;
            Some(current.clone())
        } else {
            None
        }
    };
    if let Some(settings) = changed {
        let _ = app.emit("settings-changed", &settings);
    }
    let _ = app.emit("avatars-changed", &id);
    Ok(())
}

/// Runs slow work (the network) off the async threads.
async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

/// Opens the Character window: for a new character, or to edit an imported one.
#[tauri::command]
async fn open_character(app: tauri::AppHandle, id: Option<String>) -> Result<(), String> {
    windows::open_character(&app, id.as_deref())
}

/// Asks the user for a folder. None if cancelled.
#[tauri::command]
async fn pick_folder(app: tauri::AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let (tx, rx) = std::sync::mpsc::channel();
    app.dialog().file().pick_folder(move |picked| {
        let _ = tx.send(picked);
    });
    let Ok(Some(folder)) = rx.recv() else { return Ok(None) };
    let path = folder.into_path().map_err(|e| e.to_string())?;
    Ok(Some(path.display().to_string()))
}

/// What installing (or removing) the pet's hooks would change. Writes nothing.
#[tauri::command]
fn hooks_preview(
    scope: String,
    folder: Option<String>,
    remove: bool,
) -> Result<hooks::PlanView, String> {
    let path = hooks::target_for(&scope, folder.as_deref())?;
    hooks::preview(&path, remove)
}

/// Installs or removes the pet's hooks. Keeps a backup of the file first.
#[tauri::command]
fn hooks_apply(
    scope: String,
    folder: Option<String>,
    remove: bool,
) -> Result<hooks::PlanView, String> {
    let path = hooks::target_for(&scope, folder.as_deref())?;
    hooks::apply(&path, remove)
}

/// Runs `f` on the main thread and waits for it. Window changes must happen there.
fn on_main(app: &tauri::AppHandle, f: impl FnOnce(&tauri::AppHandle) + Send + 'static) -> Result<(), String> {
    let (tx, rx) = std::sync::mpsc::channel();
    let main = app.clone();
    app.run_on_main_thread(move || {
        f(&main);
        let _ = tx.send(());
    })
    .map_err(|e| e.to_string())?;
    rx.recv().map_err(|e| e.to_string())
}

/// Hatches a pet from Settings. `project` is a folder path or a project name. Returns the
/// project's name. Async so it can wait for the main thread.
#[tauri::command]
async fn hatch_pet(
    app: tauri::AppHandle,
    project: String,
    name: Option<String>,
    avatar: Option<String>,
) -> Result<String, String> {
    check_avatar(avatar.as_deref())?;
    let project = {
        use tauri::Manager;
        app.state::<windows::Pets>().check_hatch(&project, windows::cap(&app))?
    };
    let hatched = project.clone();
    on_main(&app, move |app| windows::hatch(app, &project, name.as_deref(), avatar.as_deref()))?;
    Ok(hatched)
}

/// Projects with Claude sessions but no pet yet.
#[tauri::command]
fn projects_without_pet(pets: tauri::State<'_, windows::Pets>) -> Vec<String> {
    pets.without_pet()
}

/// A pet's own avatar must ship with the app or be imported. None follows the setting.
fn check_avatar(avatar: Option<&str>) -> Result<(), String> {
    match avatar {
        Some(id) if !avatar::is_shipped(id) => avatar::info(&avatars_dir()?, id).map(|_| ()),
        _ => Ok(()),
    }
}

/// Gives a hatched pet its own avatar, or None to follow the avatar setting again.
#[tauri::command]
async fn set_pet_avatar(app: tauri::AppHandle, project: String, avatar: Option<String>) -> Result<(), String> {
    check_avatar(avatar.as_deref())?;
    on_main(&app, move |app| windows::set_avatar(app, &project, avatar.as_deref()))
}

/// Makes a pet larger or smaller, in percent. `feet` is where its feet are in the window now.
#[tauri::command]
async fn set_pet_size(app: tauri::AppHandle, project: String, percent: u32, feet: (f64, f64)) -> Result<(), String> {
    let (tx, rx) = std::sync::mpsc::channel();
    on_main(&app, move |app| {
        let _ = tx.send(windows::set_size(app, &project, percent, feet));
    })?;
    rx.recv().map_err(|e| e.to_string())?
}

/// Renames a pet. Returns the name as saved.
#[tauri::command]
async fn rename_pet(app: tauri::AppHandle, project: String, name: String) -> Result<String, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    on_main(&app, move |app| {
        let _ = tx.send(windows::rename(app, &project, &name));
    })?;
    rx.recv().map_err(|e| e.to_string())?
}

/// Closes a project's pet.
#[tauri::command]
async fn release_pet(app: tauri::AppHandle, project: String) -> Result<(), String> {
    on_main(&app, move |app| windows::release(app, &project))
}

/// The user hides a pet: it comes back when Claude needs them, or when asked for.
#[tauri::command]
async fn hide_pet(app: tauri::AppHandle, project: String) -> Result<(), String> {
    on_main(&app, move |app| windows::hide(app, &project))
}

/// Every hatched pet with its name, for the Settings list.
#[tauri::command]
fn list_pets(pets: tauri::State<'_, windows::Pets>) -> Vec<windows::NamedPet> {
    pets.named()
}

/// True if agentpaw starts when the user signs in to Windows.
#[tauri::command]
async fn get_autostart() -> bool {
    autostart::is_enabled()
}

/// Turns starting with Windows on or off. Applies at once.
#[tauri::command]
async fn set_autostart(enabled: bool) -> Result<bool, String> {
    autostart::set(enabled)?;
    Ok(autostart::is_enabled())
}

/// A pet faded away after sleeping (`away`), or came back: its window lets clicks pass while away.
#[tauri::command]
async fn set_pet_away(app: tauri::AppHandle, project: String, away: bool) -> Result<(), String> {
    on_main(&app, move |app| windows::set_away(app, &project, away))
}

/// Lets the mouse carry the calling window. False if the button is up already.
#[tauri::command]
async fn drag_pet(app: tauri::AppHandle, window: tauri::WebviewWindow) -> Result<bool, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    on_main(&app, move |_| {
        let _ = tx.send(windows::drag(&window));
    })?;
    rx.recv().map_err(|e| e.to_string())
}

/// Whether the mouse is on the pet itself, in answer to `pet-cursor`.
#[tauri::command]
async fn set_pet_solid(app: tauri::AppHandle, project: String, solid: bool) -> Result<(), String> {
    on_main(&app, move |app| windows::set_solid(app, &project, solid))
}

/// Opens the settings window. Used by the pet menu.
#[tauri::command]
async fn open_settings(app: tauri::AppHandle) -> Result<(), String> {
    windows::open_settings(&app, false)
}

/// The settings page is drawn, so its window can be shown.
#[tauri::command]
async fn settings_ready(app: tauri::AppHandle) -> Result<(), String> {
    windows::show_settings(&app)
}

/// A left click on the tray icon opens Settings, once per click: when the button is let go.
fn opens_settings(button: tauri::tray::MouseButton, state: tauri::tray::MouseButtonState) -> bool {
    use tauri::tray::{MouseButton, MouseButtonState};
    button == MouseButton::Left && state == MouseButtonState::Up
}

fn settings_from_tray(app: &tauri::AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let _ = windows::open_settings(&app, false);
    });
}

/// Tray icon: left-click opens Settings; right-click opens a menu with Hatch a pet, Show sleeping
/// pets, Settings and Quit.
fn build_tray(app: &tauri::App) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem};
    use tauri::tray::{TrayIconBuilder, TrayIconEvent};
    let hatch = MenuItem::with_id(app, "hatch", "Hatch a pet…", true, None::<&str>)?;
    let wake = MenuItem::with_id(app, "wake", "Show sleeping pets", true, None::<&str>)?;
    let hide = MenuItem::with_id(app, "hide-sleeping", "Hide sleeping pets", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "Settings…", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit agentpaw", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&hatch, &wake, &hide, &settings, &quit])?;
    let tray = TrayIconBuilder::with_id(windows::TRAY_ID)
        .tooltip("agentpaw: all quiet")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button, button_state, .. } = event {
                if opens_settings(button, button_state) {
                    settings_from_tray(tray.app_handle());
                }
            }
        })
        .on_menu_event(|app, event| match event.id().as_ref() {
            // The hatch form is on the Pet tab, which Settings opens on.
            "settings" | "hatch" => settings_from_tray(app),
            "wake" => windows::wake_all(app),
            "hide-sleeping" => windows::hide_sleeping(app),
            "quit" => app.exit(0),
            _ => {}
        });
    tray.icon(tauri::include_image!("icons/tray.png")).build(app)?;
    Ok(())
}

/// The latest views, so a pet window that opens late shows the right state at once.
#[tauri::command]
fn current_views(pets: tauri::State<'_, windows::Pets>) -> Vec<bridge::PetView> {
    pets.shown()
}

/// Relay mode for Claude Code hooks: `agentpaw hook --source claude-code`. Returns the exit code.
pub fn run_hook(args: &[String]) -> i32 {
    hook::run(args)
}

/// `agentpaw say <text>`: asks the running pet to say something.
pub fn run_say(args: &[String]) -> i32 {
    hook::run_say(args)
}

/// `agentpaw hatch [project]` (or `release`): asks the running pet to change a project's pet.
pub fn run_hatch(args: &[String], hatch: bool) -> i32 {
    hook::run_hatch(args, hatch)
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
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            dev_send_state,
            current_views,
            get_settings,
            save_settings,
            list_avatars,
            avatar_sheet,
            save_character,
            avatar_reference,
            export_character,
            import_character,
            gallery_list,
            gallery_download,
            gallery_remove,
            update_check,
            update_install,
            open_character,
            open_settings,
            settings_ready,
            hatch_pet,
            projects_without_pet,
            release_pet,
            hide_pet,
            rename_pet,
            set_pet_avatar,
            set_pet_size,
            set_pet_away,
            set_pet_solid,
            drag_pet,
            list_pets,
            get_autostart,
            set_autostart,
            pick_folder,
            hooks_preview,
            hooks_apply
        ])
        .setup(|app| {
            use tauri::{Emitter, Manager};
            // Nothing saved yet: agentpaw has never run here.
            let first_start = bridge::app_dir()
                .is_ok_and(|dir| !dir.join("placements.json").exists() && !dir.join("settings.json").exists());
            // Pets saved with a character that no longer ships get its replacement.
            let avatars = avatars_dir().unwrap_or_default();
            let pets = bridge::app_dir().map(|dir| dir.join("placements.json")).unwrap_or_default();
            if let Err(e) = placement::swap_avatars(&pets, |id| avatar::replacement(&avatars, id)) {
                eprintln!("agentpaw: could not update saved pets: {e}");
            }
            app.manage(windows::Pets::new(pets));
            build_tray(app)?;

            // Monitors can be plugged in or removed at any time. Check for a change every few
            // seconds; open pets that ended up off every monitor are moved back on.
            let watch = app.handle().clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(std::time::Duration::from_secs(3));
                let main = watch.clone();
                let _ = watch.run_on_main_thread(move || windows::relayout(&main));
            });

            // Only the pet's own pixels take the mouse; the rest of its window lets it pass.
            let pointer = app.handle().clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(std::time::Duration::from_millis(30));
                let main = pointer.clone();
                let _ = pointer.run_on_main_thread(move || windows::track_cursor(&main));
            });

            // Fail open: a missing or broken settings file means the defaults, with a warning.
            let path = bridge::app_dir().map(|dir| dir.join("settings.json")).unwrap_or_default();
            if let Err(e) = settings::upgrade(&path) {
                eprintln!("agentpaw: could not update the settings file: {e}");
            }
            let (mut loaded, warning) = settings::load(&path);
            if let Some(warning) = warning {
                eprintln!("agentpaw: {warning}");
            }
            if let Some(new) = avatar::replacement(&avatars, &loaded.avatar) {
                loaded.avatar = new.to_string();
                if let Err(e) = settings::save(&path, &loaded) {
                    eprintln!("agentpaw: could not save settings: {e}");
                }
            }
            app.state::<windows::Pets>().start_away(loaded.timings.hide_after_secs);
            app.manage(SettingsFile { path, current: Mutex::new(loaded.clone()) });

            let handle = app.handle().clone();
            // Fail open: if the bridge can't start, the pet still runs.
            match bridge::start_default(move |views| {
                handle.state::<windows::Pets>().remember(&views);
                let main = handle.clone();
                // publish also sets the tray tooltip.
                let _ = handle.run_on_main_thread(move || windows::publish(&main));
            }) {
                Ok(pet) => {
                    // `agentpaw hatch` / `release` from a terminal arrive through the bridge.
                    let hatcher = app.handle().clone();
                    pet.set_on_hatch(move |request: bridge::Hatch| {
                        let main = hatcher.clone();
                        let pets = hatcher.state::<windows::Pets>();
                        if !request.hatch {
                            let answer = pets.command_release(&request.project)?;
                            hatcher
                                .run_on_main_thread(move || windows::release(&main, &request.project))
                                .map_err(|e| e.to_string())?;
                            return Ok(answer);
                        }
                        // Everything is checked here, so a refusal reaches the caller.
                        let root = avatars_dir()?;
                        let avatar = match &request.avatar {
                            Some(typed) => Some(avatar::resolve(&root, typed)?),
                            None => None,
                        };
                        let shown = avatar.as_deref().map(|id| (id, avatar::display_name(&root, id)));
                        let shown = shown.as_ref().map(|(id, name)| (*id, name.as_str()));
                        let max = windows::cap(&hatcher);
                        let (what, answer) =
                            pets.command_hatch(&request.project, request.name.as_deref(), shown, max)?;
                        hatcher
                            .run_on_main_thread(move || {
                                windows::show_hatched(&main, &request.project);
                                if what != windows::Hatching::New {
                                    windows::wave(&main, &request.project);
                                }
                            })
                            .map_err(|e| e.to_string())?;
                        Ok(answer)
                    });
                    // `agentpaw say`: every window hears it; the one it is for shows it.
                    let speaker = app.handle().clone();
                    pet.set_on_say(move |said| {
                        let _ = speaker.emit("pet-say", &said);
                    });
                    pet.set_timings(loaded.timings.clone());
                    app.manage(pet);
                }
                Err(e) => eprintln!("pet bridge did not start: {e}"),
            }
            // The first start shows a pet and the first steps, so it is clear that it works.
            if first_start {
                windows::hatch(app.handle(), windows::STARTER, Some("Mochi"), None);
                let app = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    let _ = windows::open_settings(&app, true);
                });
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| match event {
            // There may be no pet window at all: the app lives in the tray until Quit.
            tauri::RunEvent::ExitRequested { code: None, api, .. } => api.prevent_exit(),
            // Positions are saved as they change in memory; write them once more on exit.
            tauri::RunEvent::Exit => tauri::Manager::state::<windows::Pets>(app).save_now(),
            _ => {}
        });
}

#[cfg(test)]
mod tray_tests {
    use super::opens_settings;
    use tauri::tray::{MouseButton, MouseButtonState};

    #[test]
    fn only_a_left_click_let_go_opens_settings() {
        assert!(opens_settings(MouseButton::Left, MouseButtonState::Up));
        assert!(!opens_settings(MouseButton::Left, MouseButtonState::Down), "once per click");
        assert!(!opens_settings(MouseButton::Right, MouseButtonState::Up), "right click is for the menu");
        assert!(!opens_settings(MouseButton::Middle, MouseButtonState::Up));
    }
}
