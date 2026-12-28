//! User settings, kept in `settings.json` next to the bridge files.
//!
//! The file is optional. A missing, unreadable or invalid file never stops the pet: the
//! defaults are used and a warning is returned so the settings window can show it.
//! The file holds only what the user chose. Everything else follows the defaults, also when a new
//! version changes them. Saves are checked first and written through a temp file, so a crash can't leave half a file.

use std::collections::BTreeMap;
use std::fs;
use std::path::Path;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::avatar;
use crate::config;

/// Seconds for each timer that the bridge runs.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Timings {
    /// Idle with no events for this long goes to sleep.
    pub idle_sleep_secs: u64,
    /// Success and error fall back to idle after this long.
    pub short_state_secs: u64,
    /// Work and think wait for Stop. They fall back to idle only after this long with no event
    /// at all, for a session that died or was interrupted (Claude Code sends no Stop on Esc).
    pub silent_work_secs: u64,
    /// A pet asleep this long fades away until its project is active again. 0 never hides it.
    /// Used by the pet windows, not the bridge.
    pub hide_after_secs: u64,
}

impl Default for Timings {
    fn default() -> Self {
        Timings {
            idle_sleep_secs: config::IDLE_SLEEP_SECS,
            short_state_secs: 4,
            silent_work_secs: config::SILENT_WORK_SECS,
            hide_after_secs: 180,
        }
    }
}

impl Timings {
    pub fn idle_sleep(&self) -> Duration {
        Duration::from_secs(self.idle_sleep_secs)
    }
    pub fn short_state(&self) -> Duration {
        Duration::from_secs(self.short_state_secs)
    }
    pub fn silent_work(&self) -> Duration {
        Duration::from_secs(self.silent_work_secs)
    }
}

/// Interaction and attention settings used by the pet window (see `app/src/config.ts`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct UiTimings {
    /// Idle and untouched for this long: one subtle hop (the nudge). The pet window brings it
    /// forward when the pet would fall asleep first, so a nudge always comes before sleep.
    pub nudge_after_secs: u64,
    /// Minimum time between two nudges.
    pub nudge_cooldown_secs: u64,
    /// This many clicks inside the window count as rapid; rapid clicks tickle the pet.
    pub rapid_click_count: u32,
    pub rapid_click_window_secs: u64,
    /// An idle pet reacts to clicks (petted, tickled). Busy states always react.
    pub click_hop_when_idle: bool,
    /// An idle pet now and then walks a little way along the screen.
    pub wander_enabled: bool,
    /// Wait cues slow down after no click for `slow_repeat_after_secs`.
    pub slow_repeat_enabled: bool,
    pub slow_repeat_after_secs: u64,
    pub slow_repeat_secs: u64,
    /// After this many errors inside the window, the pet stays calm.
    pub calm_error_count: u32,
    pub calm_error_window_secs: u64,
}

impl Default for UiTimings {
    fn default() -> Self {
        UiTimings {
            nudge_after_secs: 80,
            nudge_cooldown_secs: 600,
            rapid_click_count: 4,
            rapid_click_window_secs: 3,
            click_hop_when_idle: true,
            wander_enabled: true,
            slow_repeat_enabled: true,
            slow_repeat_after_secs: 600,
            slow_repeat_secs: 300,
            calm_error_count: 3,
            calm_error_window_secs: 300,
        }
    }
}

/// The pet's states. Fixed in code: the user can change how each one looks, not add or remove any.
pub const STATE_NAMES: [&str; 7] = ["sleep", "idle", "success", "think", "work", "wait", "error"];

/// Where a state lives on the sprite sheet: a row (0-17) and columns from `start` (0-15). A pose
/// outside the sheet in use falls back to the default pose when drawn.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Pose {
    pub row: u32,
    pub start: u32,
    pub frames: u32,
    pub fps: f64,
}

impl Default for Pose {
    fn default() -> Self {
        Pose { row: 0, start: 0, frames: 1, fps: 4.0 }
    }
}

/// Everything the user can change. Unknown keys in the file are ignored.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub timings: Timings,
    pub ui: UiTimings,
    /// `bundled`, or the id of an imported avatar.
    pub avatar: String,
    /// Per-state poses. A state without an entry uses the built-in pose.
    pub poses: BTreeMap<String, Pose>,
    /// Most project pet windows open at once.
    pub max_pet_windows: u32,
    /// Window colours: one of `THEMES`.
    pub theme: String,
    /// The pet's sounds. Off until the user turns them on.
    pub sound: Sound,
    /// The bubble shows Claude's description of a shell command. Off until the user turns it on;
    /// the hook relay reads this and sends no description while it is off.
    pub show_command_descriptions: bool,
}

/// The theme choices, the same as in theme.ts. `system` follows the Windows light or dark setting;
/// `dark` is Midnight, the default dark theme.
pub const THEMES: [&str; 8] = ["system", "light", "dark", "navy", "charcoal", "plum", "cocoa", "pine"];

impl Default for Settings {
    fn default() -> Self {
        Settings {
            timings: Timings::default(),
            ui: UiTimings::default(),
            avatar: avatar::BUNDLED.to_string(),
            poses: BTreeMap::new(),
            max_pet_windows: config::DEFAULT_MAX_PET_WINDOWS,
            theme: THEMES[0].to_string(),
            sound: Sound::default(),
            show_command_descriptions: false,
        }
    }
}

/// Sound on or off, how loud, and which kinds.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Sound {
    pub enabled: bool,
    /// 0 to 100.
    pub volume: u32,
    /// Claude needs you, or an error.
    pub alerts: bool,
    pub finished: bool,
    /// Petting, picking up, putting down, hatching.
    pub touch: bool,
}

impl Default for Sound {
    fn default() -> Self {
        Sound { enabled: false, volume: 50, alerts: true, finished: true, touch: true }
    }
}

/// Limits for each value. Outside these, a save is refused with the reason.
pub fn validate(settings: &Settings) -> Result<(), String> {
    validate_poses(&settings.poses)?;
    if settings.avatar != avatar::BUNDLED && !avatar::valid_id(&settings.avatar) {
        return Err(format!("not a valid avatar id: {}", settings.avatar));
    }
    if !THEMES.contains(&settings.theme.as_str()) {
        return Err(format!("theme must be one of {}", THEMES.join(", ")));
    }
    validate_timings(settings)
}

fn validate_poses(poses: &BTreeMap<String, Pose>) -> Result<(), String> {
    for (state, p) in poses {
        if !STATE_NAMES.contains(&state.as_str()) {
            return Err(format!("unknown state {state}; the states are {}", STATE_NAMES.join(", ")));
        }
        if p.row >= avatar::MAX_ROWS {
            return Err(format!("{state}: row must be 0 to {}", avatar::MAX_ROWS - 1));
        }
        if p.start >= avatar::MAX_COLS {
            return Err(format!("{state}: start must be 0 to {}", avatar::MAX_COLS - 1));
        }
        if p.frames < 1 || p.start + p.frames > avatar::MAX_COLS {
            return Err(format!(
                "{state}: frames must be at least 1, and start + frames at most {}",
                avatar::MAX_COLS
            ));
        }
        if !(p.fps >= 0.5 && p.fps <= 12.0) {
            return Err(format!("{state}: fps must be between 0.5 and 12"));
        }
    }
    Ok(())
}

fn validate_timings(settings: &Settings) -> Result<(), String> {
    let t = &settings.timings;
    check("idleSleepSecs", t.idle_sleep_secs, 10, 86_400)?;
    check("shortStateSecs", t.short_state_secs, 1, 60)?;
    check("silentWorkSecs", t.silent_work_secs, 60, 86_400)?;
    check("hideAfterSecs", t.hide_after_secs, 0, 86_400)?;
    if t.short_state_secs >= t.silent_work_secs {
        return Err("shortStateSecs must be less than silentWorkSecs".into());
    }

    let u = &settings.ui;
    check("nudgeAfterSecs", u.nudge_after_secs, 5, 86_400)?;
    check("nudgeCooldownSecs", u.nudge_cooldown_secs, 10, 86_400)?;
    check("rapidClickCount", u64::from(u.rapid_click_count), 2, 20)?;
    check("rapidClickWindowSecs", u.rapid_click_window_secs, 1, 60)?;
    check("slowRepeatAfterSecs", u.slow_repeat_after_secs, 60, 86_400)?;
    check("slowRepeatSecs", u.slow_repeat_secs, 30, 86_400)?;
    check("calmErrorCount", u64::from(u.calm_error_count), 2, 20)?;
    check("calmErrorWindowSecs", u.calm_error_window_secs, 10, 86_400)?;
    check("maxPetWindows", u64::from(settings.max_pet_windows), 1, 16)?;
    check("volume", u64::from(settings.sound.volume), 0, 100)?;
    Ok(())
}

fn check(name: &str, value: u64, min: u64, max: u64) -> Result<(), String> {
    if value < min || value > max {
        return Err(format!("{name} must be between {min} and {max} (got {value})"));
    }
    Ok(())
}

/// Marks a file that holds only what the user chose. Older versions wrote every value.
const CHOICES_ONLY: &str = "choicesOnly";

/// Defaults that older versions wrote into the file, and that have changed since.
const OLD_DEFAULTS: [(&str, &str, u64); 3] =
    [("timings", "idleSleepSecs", 180), ("timings", "hideAfterSecs", 300), ("ui", "nudgeAfterSecs", 120)];

type Choices = Map<String, Value>;

/// Settings whose values are chosen one by one. The others are one choice each.
fn is_group(key: &str) -> bool {
    matches!(key, "timings" | "ui" | "sound")
}

fn as_map(settings: &Settings) -> Choices {
    match serde_json::to_value(settings) {
        Ok(Value::Object(map)) => map,
        _ => Map::new(),
    }
}

/// Takes the values nobody chose out of an older version's file: those equal to a default, now or then.
fn drop_defaults(file: &mut Choices) {
    let defaults = as_map(&Settings::default());
    file.retain(|key, value| match value {
        Value::Object(group) if is_group(key) => {
            group.retain(|name, v| {
                let was_default = OLD_DEFAULTS.iter().any(|(g, n, old)| g == key && n == name && v.as_u64() == Some(*old));
                !was_default && defaults[key.as_str()].get(name) != Some(&*v)
            });
            !group.is_empty()
        }
        _ => defaults.get(key) != Some(&*value),
    });
}

/// The settings to use, what the user chose, and a warning if the file was present but not used.
fn read(path: &Path) -> (Settings, Choices, Option<String>) {
    let unused = |warning| (Settings::default(), Map::new(), warning);
    let text = match fs::read_to_string(path) {
        Ok(text) => text,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return unused(None),
        Err(e) => return unused(Some(format!("could not read settings: {e}"))),
    };
    let mut choices: Choices = match serde_json::from_str(&text) {
        Ok(map) => map,
        Err(e) => return unused(Some(format!("settings file is not valid JSON: {e}"))),
    };
    if choices.get(CHOICES_ONLY) != Some(&Value::Bool(true)) {
        drop_defaults(&mut choices);
    }
    // A value that was not chosen is missing here, and serde fills in the default.
    let settings: Settings = match serde_json::from_value(Value::Object(choices.clone())) {
        Ok(s) => s,
        Err(e) => return unused(Some(format!("settings file is not valid JSON: {e}"))),
    };
    match validate(&settings) {
        Ok(()) => (settings, choices, None),
        Err(reason) => unused(Some(format!("settings not applied: {reason}"))),
    }
}

/// Reads settings from `path`: the user's choices, and the defaults for the rest. Returns the
/// settings to use and a warning if the file was present but not used.
pub fn load(path: &Path) -> (Settings, Option<String>) {
    let (settings, _, warning) = read(path);
    (settings, warning)
}

/// Checks `settings` and writes the user's choices to `path`: those already there, and every value
/// that changed. The rest stays out, so it follows the defaults, also when those change.
pub fn save(path: &Path, settings: &Settings) -> Result<(), String> {
    save_after_reset(path, settings, &[])
}

/// Like `save`, but first forgets the choices under the `reset` keys ("timings", "theme").
/// The file is written to a temp name and renamed, so an interrupted save can't leave half a file.
pub fn save_after_reset(path: &Path, settings: &Settings, reset: &[String]) -> Result<(), String> {
    validate(settings)?;
    let (_, mut choices, _) = read(path);
    choices.retain(|key, _| !reset.contains(key));
    let before: Settings = serde_json::from_value(Value::Object(choices.clone())).map_err(|e| e.to_string())?;
    let before = as_map(&before);
    for (key, value) in as_map(settings) {
        match value {
            Value::Object(group) if is_group(&key) => {
                for (name, v) in group {
                    if before[&key].get(&name) != Some(&v) {
                        let chosen = choices.entry(key.clone()).or_insert_with(|| Value::Object(Map::new()));
                        chosen[name.as_str()] = v;
                    }
                }
            }
            value if before.get(&key) != Some(&value) => {
                choices.insert(key, value);
            }
            _ => {}
        }
    }
    choices.insert(CHOICES_ONLY.to_string(), Value::Bool(true));

    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let text = serde_json::to_string_pretty(&choices).map_err(|e| e.to_string())? + "\n";
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, text).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
}

/// Rewrites an older version's file with the user's choices only. Leaves any other file alone.
pub fn upgrade(path: &Path) -> Result<(), String> {
    let (settings, _, warning) = read(path);
    let old = fs::read_to_string(path)
        .ok()
        .and_then(|text| serde_json::from_str::<Choices>(&text).ok())
        .is_some_and(|file| file.get(CHOICES_ONLY) != Some(&Value::Bool(true)));
    if old && warning.is_none() { save(path, &settings) } else { Ok(()) }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("agentpaw-settings-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir.join("settings.json")
    }

    #[test]
    fn defaults_are_valid() {
        assert_eq!(validate(&Settings::default()), Ok(()));
    }

    #[test]
    fn sound_is_off_by_default_also_for_an_old_file_and_volume_is_checked() {
        let path = temp("sound");
        fs::write(&path, r#"{"theme":"dark"}"#).unwrap();
        let (mut s, warning) = load(&path);
        assert_eq!((warning, s.sound.enabled, s.sound.volume), (None, false, 50));
        s.sound = Sound { enabled: true, volume: 100, touch: false, ..Sound::default() };
        save(&path, &s).unwrap();
        assert_eq!(load(&path).0, s);
        s.sound.volume = 101;
        assert!(validate(&s).unwrap_err().contains("volume must be between 0 and 100"));
    }

    #[test]
    fn command_descriptions_are_off_by_default_also_for_an_old_file() {
        let path = temp("descriptions");
        fs::write(&path, r#"{"theme":"dark"}"#).unwrap();
        let (mut s, warning) = load(&path);
        assert_eq!((warning, s.show_command_descriptions), (None, false));
        s.show_command_descriptions = true;
        save(&path, &s).unwrap();
        assert!(load(&path).0.show_command_descriptions);
    }

    fn file(path: &Path) -> Value {
        serde_json::from_str(&fs::read_to_string(path).unwrap()).unwrap()
    }

    #[test]
    fn only_what_the_user_changed_is_saved() {
        let path = temp("choices");
        let mut s = Settings { show_command_descriptions: true, ..Settings::default() };
        s.timings.hide_after_secs = 600;
        save(&path, &s).unwrap();
        let want = serde_json::json!({"choicesOnly": true, "showCommandDescriptions": true, "timings": {"hideAfterSecs": 600}});
        assert_eq!(file(&path), want);
        assert_eq!(load(&path), (s.clone(), None));
        // Back to what is also the default: still the user's choice.
        s.timings.hide_after_secs = 180;
        save(&path, &s).unwrap();
        assert_eq!(file(&path)["timings"], serde_json::json!({"hideAfterSecs": 180}));
        // A pose that is taken away again does not come back.
        s.poses.insert("idle".into(), Pose::default());
        save(&path, &s).unwrap();
        s.poses.clear();
        save(&path, &s).unwrap();
        assert_eq!(load(&path).0, s);
    }

    #[test]
    fn a_reset_forgets_the_choices_and_keeps_later_ones() {
        let path = temp("reset");
        let mut s = Settings { theme: "plum".into(), ..Settings::default() };
        s.timings.hide_after_secs = 600;
        save(&path, &s).unwrap();
        s.timings = Timings { idle_sleep_secs: 90, ..Timings::default() };
        save_after_reset(&path, &s, &["timings".into(), "ui".into()]).unwrap();
        let want = serde_json::json!({"choicesOnly": true, "theme": "plum", "timings": {"idleSleepSecs": 90}});
        assert_eq!(file(&path), want);
        assert_eq!(load(&path).0, s);
    }

    #[test]
    fn an_older_full_file_keeps_only_the_real_choices() {
        let path = temp("full");
        // As 1.1.5 wrote it: every value, with the defaults of that time.
        let mut old = as_map(&Settings { show_command_descriptions: true, ..Settings::default() });
        old["timings"]["idleSleepSecs"] = 180.into();
        old["timings"]["hideAfterSecs"] = 300.into();
        old["ui"]["nudgeAfterSecs"] = 120.into();
        old["sound"]["volume"] = 80.into();
        fs::write(&path, Value::Object(old).to_string()).unwrap();
        let mut want = Settings { show_command_descriptions: true, ..Settings::default() };
        want.sound.volume = 80;
        assert_eq!(load(&path), (want.clone(), None));
        upgrade(&path).unwrap();
        let choices = serde_json::json!({"choicesOnly": true, "showCommandDescriptions": true, "sound": {"volume": 80}});
        assert_eq!(file(&path), choices);
        // Once upgraded, an old default is a choice like any other.
        want.timings.idle_sleep_secs = 180;
        save(&path, &want).unwrap();
        upgrade(&path).unwrap();
        assert_eq!(load(&path).0, want);
    }

    #[test]
    fn an_upgrade_makes_no_file_and_leaves_a_broken_one() {
        let path = temp("upgrade");
        upgrade(&path).unwrap();
        assert!(!path.exists());
        fs::write(&path, "{ nope").unwrap();
        upgrade(&path).unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "{ nope");
    }

    #[test]
    fn missing_file_gives_defaults_without_warning() {
        let path = temp("missing");
        assert_eq!(load(&path), (Settings::default(), None));
    }

    #[test]
    fn partial_file_keeps_defaults_for_missing_keys_and_ignores_unknown_ones() {
        let path = temp("partial");
        fs::write(&path, r#"{"timings":{"idleSleepSecs":300},"futureKey":true}"#).unwrap();
        let (s, warning) = load(&path);
        assert_eq!(warning, None);
        assert_eq!(s.timings.idle_sleep_secs, 300);
        assert_eq!(s.timings.silent_work_secs, 600);
    }

    #[test]
    fn invalid_json_and_bad_values_fall_back_with_a_warning() {
        let path = temp("bad-json");
        fs::write(&path, "{ nope").unwrap();
        let (s, warning) = load(&path);
        assert_eq!(s, Settings::default());
        assert!(warning.unwrap().contains("not valid JSON"));

        fs::write(&path, r#"{"timings":{"idleSleepSecs":1}}"#).unwrap();
        let (s, warning) = load(&path);
        assert_eq!(s, Settings::default());
        assert!(warning.unwrap().contains("idleSleepSecs must be between 10 and 86400"));
    }

    #[test]
    fn pets_sleep_after_2_minutes_and_hide_after_3_more() {
        let t = Timings::default();
        assert_eq!((t.idle_sleep_secs, t.hide_after_secs), (120, 180));
        assert!(UiTimings::default().nudge_after_secs < t.idle_sleep_secs, "the nudge comes before sleep");
        let mut s = Settings::default();
        s.timings.hide_after_secs = 0;
        assert_eq!(validate(&s), Ok(()), "0 never hides");
        s.timings.hide_after_secs = 86_401;
        assert!(validate(&s).unwrap_err().contains("hideAfterSecs"));
    }

    #[test]
    fn an_old_file_without_hide_after_gets_the_default() {
        let path = temp("old-timings");
        fs::write(&path, r#"{"timings":{"idleSleepSecs":600,"shortStateSecs":4,"stuckStateSecs":30}}"#).unwrap();
        let (s, warning) = load(&path);
        assert_eq!(warning, None);
        assert_eq!((s.timings.idle_sleep_secs, s.timings.hide_after_secs), (600, 180));
        // The old 30 s "stuck" timeout sent working pets to idle mid-task; it is dropped.
        assert_eq!(s.timings.silent_work_secs, 600);
    }

    #[test]
    fn short_state_must_be_shorter_than_silent_work() {
        let mut s = Settings::default();
        s.timings.short_state_secs = 60;
        s.timings.silent_work_secs = 60;
        assert!(validate(&s).unwrap_err().contains("shortStateSecs must be less"));
    }

    #[test]
    fn save_refuses_bad_values_and_writes_nothing() {
        let path = temp("refuse");
        let mut s = Settings::default();
        s.timings.silent_work_secs = 99_999_999;
        assert!(save(&path, &s).is_err());
        assert!(!path.exists());
    }

    #[test]
    fn ui_timings_out_of_range_are_refused() {
        let mut s = Settings::default();
        s.ui.rapid_click_count = 1;
        assert!(validate(&s).unwrap_err().contains("rapidClickCount must be between 2 and 20"));
    }

    #[test]
    fn ui_defaults_match_the_frontend_defaults() {
        let u = UiTimings::default();
        assert_eq!((u.nudge_after_secs, u.nudge_cooldown_secs), (80, 600));
        assert_eq!((u.rapid_click_count, u.rapid_click_window_secs), (4, 3));
        assert_eq!((u.slow_repeat_after_secs, u.slow_repeat_secs), (600, 300));
        assert_eq!((u.calm_error_count, u.calm_error_window_secs), (3, 300));
    }

    fn pose(row: u32, start: u32, frames: u32, fps: f64) -> Pose {
        Pose { row, start, frames, fps }
    }

    #[test]
    fn poses_are_checked_against_the_largest_grid() {
        let check = |p: Pose| {
            let mut s = Settings::default();
            s.poses.insert("idle".into(), p);
            validate(&s)
        };
        assert_eq!(check(pose(17, 8, 8, 4.0)), Ok(()));
        assert!(check(pose(18, 0, 1, 4.0)).unwrap_err().contains("row must be 0 to 17"));
        assert!(check(pose(0, 16, 1, 4.0)).unwrap_err().contains("start must be 0 to 15"));
        assert!(check(pose(0, 14, 3, 4.0)).unwrap_err().contains("start + frames at most 16"));
        assert!(check(pose(0, 0, 0, 4.0)).unwrap_err().contains("frames must be at least 1"));
        assert!(check(pose(0, 0, 1, 0.1)).unwrap_err().contains("fps must be between"));
        assert!(check(pose(0, 0, 1, f64::NAN)).is_err(), "NaN is not a speed");
    }

    #[test]
    fn states_are_fixed_so_unknown_names_are_refused() {
        let mut s = Settings::default();
        s.poses.insert("dancing".into(), pose(0, 0, 1, 4.0));
        assert!(validate(&s).unwrap_err().contains("unknown state dancing"));
    }

    #[test]
    fn max_pet_windows_is_between_1_and_16() {
        let mut s = Settings::default();
        assert_eq!(s.max_pet_windows, 8);
        s.max_pet_windows = 0;
        assert!(validate(&s).is_err());
        s.max_pet_windows = 17;
        assert!(validate(&s).is_err());
        s.max_pet_windows = 16;
        assert!(validate(&s).is_ok());
    }

    #[test]
    fn avatar_must_be_bundled_or_a_safe_id() {
        let mut s = Settings::default();
        assert_eq!(s.avatar, "bundled");
        s.avatar = "my-cat".into();
        assert_eq!(validate(&s), Ok(()));
        s.avatar = "../evil".into();
        assert!(validate(&s).unwrap_err().contains("not a valid avatar id"));
    }

    #[test]
    fn poses_and_avatar_round_trip_through_the_file() {
        let path = temp("poses");
        let mut s = Settings::default();
        s.avatar = "my-cat".into();
        s.poses.insert("work".into(), pose(7, 0, 6, 6.0));
        save(&path, &s).unwrap();
        assert_eq!(load(&path), (s, None));
    }

    #[test]
    fn save_then_load_round_trips() {
        let path = temp("round");
        let mut s = Settings::default();
        s.timings.idle_sleep_secs = 600;
        save(&path, &s).unwrap();
        assert!(!path.with_extension("json.tmp").exists(), "temp file is renamed away");
        assert_eq!(load(&path), (s, None));
    }

    #[test]
    fn theme_defaults_to_system_and_only_known_themes_are_allowed() {
        assert_eq!(Settings::default().theme, "system");
        for theme in THEMES {
            let s = Settings { theme: theme.to_string(), ..Settings::default() };
            assert!(validate(&s).is_ok(), "{theme}");
        }
        let bad = Settings { theme: "blue".into(), ..Settings::default() };
        assert!(validate(&bad).is_err());
    }

    #[test]
    fn an_old_file_without_a_theme_follows_the_system() {
        let path = temp("no-theme");
        fs::write(&path, r#"{"avatar":"bundled"}"#).unwrap();
        let (s, warning) = load(&path);
        assert_eq!(warning, None);
        assert_eq!(s.theme, "system");
        let _ = fs::remove_file(&path);
    }
}
