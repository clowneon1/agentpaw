//! User settings, kept in `settings.json` next to the bridge files.
//!
//! The file is optional. A missing, unreadable or invalid file never stops the pet: the
//! defaults are used and a warning is returned so the settings window can show it.
//! Saves are checked first and written through a temp file, so a crash can't leave half a file.

use std::fs;
use std::path::Path;
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::config;

/// Seconds for each timer that the bridge runs.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Timings {
    /// Idle with no events for this long goes to sleep.
    pub idle_sleep_secs: u64,
    /// Success and error fall back to idle after this long.
    pub short_state_secs: u64,
    /// Work and think fall back to idle after this long with no new event.
    pub stuck_state_secs: u64,
}

impl Default for Timings {
    fn default() -> Self {
        Timings {
            idle_sleep_secs: config::IDLE_SLEEP_SECS,
            short_state_secs: 4,
            stuck_state_secs: 30,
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
    pub fn stuck_state(&self) -> Duration {
        Duration::from_secs(self.stuck_state_secs)
    }
}

/// Interaction and attention settings used by the pet window (see `app/src/config.ts`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct UiTimings {
    /// Idle and untouched for this long: one subtle hop (the nudge).
    pub nudge_after_secs: u64,
    /// Minimum time between two nudges.
    pub nudge_cooldown_secs: u64,
    /// This many clicks inside the window count as rapid; rapid clicks get no reaction.
    pub rapid_click_count: u32,
    pub rapid_click_window_secs: u64,
    /// A click on an idle pet makes one small hop.
    pub click_hop_when_idle: bool,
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
            nudge_after_secs: 60,
            nudge_cooldown_secs: 300,
            rapid_click_count: 4,
            rapid_click_window_secs: 3,
            click_hop_when_idle: true,
            slow_repeat_enabled: true,
            slow_repeat_after_secs: 600,
            slow_repeat_secs: 300,
            calm_error_count: 3,
            calm_error_window_secs: 300,
        }
    }
}

/// Everything the user can change. Unknown keys in the file are ignored.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub timings: Timings,
    pub ui: UiTimings,
}

/// Limits for each value. Outside these, a save is refused with the reason.
pub fn validate(settings: &Settings) -> Result<(), String> {
    let t = &settings.timings;
    check("idleSleepSecs", t.idle_sleep_secs, 10, 86_400)?;
    check("shortStateSecs", t.short_state_secs, 1, 60)?;
    check("stuckStateSecs", t.stuck_state_secs, 5, 3_600)?;
    if t.short_state_secs >= t.stuck_state_secs {
        return Err("shortStateSecs must be less than stuckStateSecs".into());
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
    Ok(())
}

fn check(name: &str, value: u64, min: u64, max: u64) -> Result<(), String> {
    if value < min || value > max {
        return Err(format!("{name} must be between {min} and {max} (got {value})"));
    }
    Ok(())
}

/// Reads settings from `path`. Returns the settings to use and a warning if the file was
/// present but not used.
pub fn load(path: &Path) -> (Settings, Option<String>) {
    let text = match fs::read_to_string(path) {
        Ok(text) => text,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return (Settings::default(), None),
        Err(e) => return (Settings::default(), Some(format!("could not read settings: {e}"))),
    };
    let parsed: Settings = match serde_json::from_str(&text) {
        Ok(s) => s,
        Err(e) => return (Settings::default(), Some(format!("settings file is not valid JSON: {e}"))),
    };
    match validate(&parsed) {
        Ok(()) => (parsed, None),
        Err(reason) => (Settings::default(), Some(format!("settings not applied: {reason}"))),
    }
}

/// Checks and then writes `settings` to `path`. The file is written to a temp name and renamed,
/// so an interrupted save can't leave a half-written file.
pub fn save(path: &Path, settings: &Settings) -> Result<(), String> {
    validate(settings)?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let text = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())? + "\n";
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, text).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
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
        assert_eq!(s.timings.stuck_state_secs, 30);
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
    fn short_state_must_be_shorter_than_stuck_state() {
        let mut s = Settings::default();
        s.timings.short_state_secs = 40;
        s.timings.stuck_state_secs = 30;
        assert!(validate(&s).unwrap_err().contains("shortStateSecs must be less"));
    }

    #[test]
    fn save_refuses_bad_values_and_writes_nothing() {
        let path = temp("refuse");
        let mut s = Settings::default();
        s.timings.stuck_state_secs = 99_999;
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
        assert_eq!((u.nudge_after_secs, u.nudge_cooldown_secs), (60, 300));
        assert_eq!((u.rapid_click_count, u.rapid_click_window_secs), (4, 3));
        assert_eq!((u.slow_repeat_after_secs, u.slow_repeat_secs), (600, 300));
        assert_eq!((u.calm_error_count, u.calm_error_window_secs), (3, 300));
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
}
