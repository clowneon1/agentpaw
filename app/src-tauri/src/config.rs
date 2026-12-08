//! Tunable timings for the pet. Change values here and rebuild.

/// Seconds with no events before an idle pet goes to sleep.
/// Production value is 600 (10 minutes). Set to 120 for testing.
pub const IDLE_SLEEP_SECS: u64 = 120;

/// Most pet windows open at once (one per project, plus the main window).
pub const MAX_PET_WINDOWS: usize = 8;
