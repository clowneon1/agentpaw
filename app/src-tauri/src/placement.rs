//! Where each project's pet window was last left, and which projects have their own pet.
//!
//! Kept in `placements.json` next to the settings. A missing or broken file means no saved
//! positions and no hatched pets. Positions are physical pixels, as the OS reports them.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::Path;

use serde::{Deserialize, Serialize};

/// A window must show at least this many pixels on some monitor to count as on screen.
const MIN_VISIBLE: i64 = 48;
/// Where a pet goes when its saved spot is off every monitor: this far from the top-left corner.
const FALLBACK_MARGIN: i32 = 40;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Spot {
    pub x: i32,
    pub y: i32,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Store {
    /// Last position per project.
    pub spots: BTreeMap<String, Spot>,
    /// Projects the user hatched a pet for. Other projects have no pet.
    pub hatched: BTreeSet<String>,
    /// Each pet's name, by project. Kept after a release, so a pet
    /// hatched again gets its old name back.
    pub names: BTreeMap<String, String>,
    /// A hatched pet's own avatar id, by project. Missing means the avatar setting.
    pub avatars: BTreeMap<String, String>,
    /// How large each pet is, in percent, by project. Missing means 100.
    pub sizes: BTreeMap<String, u32>,
    /// When each pet was last hatched, in ms since 1970. The window plays the hatch once.
    pub born: BTreeMap<String, u64>,
    /// Where the settings window was last left. Missing until it is moved.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub settings_window: Option<Spot>,
}

/// A monitor's work area, or a window's rectangle, in physical pixels.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Area {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

/// Reads the store. Anything missing or unreadable gives an empty store.
pub fn load(path: &Path) -> Store {
    match fs::read_to_string(path) {
        Ok(text) => serde_json::from_str(&text).unwrap_or_else(|e| {
            eprintln!("agentpaw: placements.json is not valid, ignoring it: {e}");
            Store::default()
        }),
        Err(_) => Store::default(),
    }
}

/// Gives pets another avatar where `swap` names one, and saves the store if any changed.
pub fn swap_avatars(path: &Path, swap: impl Fn(&str) -> Option<&'static str>) -> Result<(), String> {
    let mut store = load(path);
    let mut changed = false;
    for avatar in store.avatars.values_mut() {
        if let Some(new) = swap(avatar) {
            *avatar = new.to_string();
            changed = true;
        }
    }
    if changed { save(path, &store) } else { Ok(()) }
}

/// Writes the store through a temp file, so a crash can't leave half a file.
pub fn save(path: &Path, store: &Store) -> Result<(), String> {
    let text = serde_json::to_string_pretty(store).map_err(|e| e.to_string())?;
    let temp = path.with_extension("json.tmp");
    fs::write(&temp, text).map_err(|e| e.to_string())?;
    fs::rename(&temp, path).map_err(|e| e.to_string())
}

/// Where a window of `size` should go so that it is on one of the `monitors`.
///
/// Keeps `wanted` when enough of the window shows on some monitor. Otherwise it moves the
/// window to the first monitor's corner. With no monitors known, `wanted` is kept.
pub fn fit(wanted: Spot, size: (i32, i32), monitors: &[Area]) -> Spot {
    let Some(first) = monitors.first() else { return wanted };
    let visible = monitors.iter().any(|m| {
        let w = overlap(wanted.x, size.0, m.x, m.w);
        let h = overlap(wanted.y, size.1, m.y, m.h);
        w >= MIN_VISIBLE && h >= MIN_VISIBLE
    });
    if visible {
        wanted
    } else {
        Spot { x: first.x + FALLBACK_MARGIN, y: first.y + FALLBACK_MARGIN }
    }
}

/// True if a window of this size covers a whole work area: maximized, so not a place to remember.
pub fn fills(size: (i32, i32), monitors: &[Area]) -> bool {
    monitors.iter().any(|m| size.0 >= m.w && size.1 >= m.h)
}

/// Where a window that is at `here` should move to, or None if it can stay.
pub fn correction(here: Spot, size: (i32, i32), monitors: &[Area]) -> Option<Spot> {
    let fitted = fit(here, size, monitors);
    (fitted != here).then_some(fitted)
}

/// Length of the overlap of two ranges, each given as start and length.
fn overlap(a_start: i32, a_len: i32, b_start: i32, b_len: i32) -> i64 {
    let start = i64::from(a_start.max(b_start));
    let end = i64::from((a_start + a_len).min(b_start + b_len));
    (end - start).max(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_settings_window_position_is_kept_and_an_old_file_has_none() {
        let old: Store = serde_json::from_str(r#"{"spots":{"api":{"x":1,"y":2}}}"#).unwrap();
        assert_eq!(old.settings_window, None);
        assert!(!serde_json::to_string(&old).unwrap().contains("settingsWindow"));
        let store = Store { settings_window: Some(Spot { x: -900, y: 40 }), ..old };
        let text = serde_json::to_string(&store).unwrap();
        assert_eq!(serde_json::from_str::<Store>(&text).unwrap(), store);
    }

    #[test]
    fn a_maximized_window_fills_a_monitor() {
        let monitors = [Area { x: 0, y: 0, w: 1920, h: 1040 }];
        assert!(fills((1936, 1056), &monitors));
        assert!(!fills((620, 1040), &monitors), "tall, but not maximized");
        assert!(!fills((620, 660), &monitors));
    }

    const MAIN: Area = Area { x: 0, y: 0, w: 1920, h: 1040 };
    const SECOND: Area = Area { x: 1920, y: 0, w: 1920, h: 1040 };

    #[test]
    fn a_spot_on_a_monitor_is_kept() {
        assert_eq!(fit(Spot { x: 100, y: 200 }, (256, 256), &[MAIN]), Spot { x: 100, y: 200 });
    }

    #[test]
    fn a_spot_on_the_second_monitor_is_kept() {
        assert_eq!(fit(Spot { x: 2000, y: 100 }, (256, 256), &[MAIN, SECOND]), Spot { x: 2000, y: 100 });
    }

    #[test]
    fn a_spot_that_is_gone_moves_to_the_first_monitor() {
        // An unplugged monitor left the window far to the right.
        assert_eq!(
            fit(Spot { x: 5000, y: 100 }, (256, 256), &[MAIN]),
            Spot { x: FALLBACK_MARGIN, y: FALLBACK_MARGIN }
        );
    }

    #[test]
    fn a_sliver_on_screen_is_not_enough() {
        // Only 20 px of the window is still on the monitor: move it back.
        assert_eq!(
            fit(Spot { x: 1900, y: 100 }, (256, 256), &[MAIN]),
            Spot { x: FALLBACK_MARGIN, y: FALLBACK_MARGIN }
        );
    }

    #[test]
    fn a_visible_window_needs_no_correction() {
        assert_eq!(correction(Spot { x: 100, y: 100 }, (256, 256), &[MAIN]), None);
    }

    #[test]
    fn a_window_off_every_monitor_is_corrected() {
        assert_eq!(
            correction(Spot { x: 9000, y: 9000 }, (256, 256), &[MAIN]),
            Some(Spot { x: FALLBACK_MARGIN, y: FALLBACK_MARGIN })
        );
    }

    #[test]
    fn with_no_monitors_the_spot_is_kept() {
        assert_eq!(fit(Spot { x: -3000, y: 9 }, (256, 256), &[]), Spot { x: -3000, y: 9 });
    }

    #[test]
    fn store_round_trips_and_a_broken_file_is_empty() {
        let dir = std::env::temp_dir().join(format!("agentpaw-placement-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("placements.json");

        let mut store = Store::default();
        store.spots.insert("app".into(), Spot { x: 12, y: -4 });
        store.hatched.insert("docs".into());
        store.names.insert("docs".into(), "Mochi".into());
        store.avatars.insert("docs".into(), "slime".into());
        save(&path, &store).unwrap();
        assert_eq!(load(&path), store);

        fs::write(&path, "{ not json").unwrap();
        assert_eq!(load(&path), Store::default());
        assert_eq!(load(&dir.join("missing.json")), Store::default());

        // A file from before hatching (with a "hidden" list) keeps its spots.
        fs::write(&path, r#"{"spots":{"app":{"x":1,"y":2}},"hidden":["docs"]}"#).unwrap();
        let old = load(&path);
        assert_eq!(old.spots.get("app"), Some(&Spot { x: 1, y: 2 }));
        assert!(old.hatched.is_empty());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn swapping_avatars_changes_only_the_named_ones() {
        let path = std::env::temp_dir().join(format!("agentpaw-swap-{}.json", std::process::id()));
        let mut store = Store::default();
        for (project, avatar) in [("api", "old"), ("web", "my-cat")] {
            store.hatched.insert(project.into());
            store.avatars.insert(project.into(), avatar.into());
        }
        save(&path, &store).unwrap();
        swap_avatars(&path, |id| (id == "old").then_some("slime")).unwrap();
        store.avatars.insert("api".into(), "slime".into());
        assert_eq!(load(&path), store);
        let _ = fs::remove_file(&path);
    }
}
