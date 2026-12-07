//! Tunable timings for the pet. Change values here and rebuild.

/// Seconds with no events before an idle pet goes to sleep.
/// Production value is 600 (10 minutes). Set to 120 for testing.
pub const IDLE_SLEEP_SECS: u64 = 120;
