//! Tunable timings for the pet. Change values here and rebuild.

/// Seconds with no events before an idle pet goes to sleep.
/// Default: 10 minutes. The user can change it in Settings, Timings.
pub const IDLE_SLEEP_SECS: u64 = 600;

/// Default for the most pet windows open at once (one per project). The user can change it.
pub const DEFAULT_MAX_PET_WINDOWS: u32 = 8;
