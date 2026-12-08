//! Tunable timings for the pet. Change values here and rebuild.

/// Seconds with no events before an idle pet goes to sleep.
/// Production value is 600 (10 minutes). Set to 120 for testing.
pub const IDLE_SLEEP_SECS: u64 = 120;

/// Default for the most pet windows open at once (one per project). The user can change it.
pub const DEFAULT_MAX_PET_WINDOWS: u32 = 8;
