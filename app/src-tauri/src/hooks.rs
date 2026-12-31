//! Installs and removes the petbridge hooks in a Claude Code settings file, and with them the
//! `/hatch` and `/release` commands (commands.rs).
//!
//! Rules: one hook per event, other hooks kept,
//! running it twice changes nothing, removal takes out only our entries, and a backup is kept
//! before any write. Invalid JSON stops the run without writing anything.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;
use serde_json::{json, Value};

use crate::commands;

/// The eight Claude Code hooks the pet listens to.
pub const HOOK_EVENTS: [&str; 8] = [
    "SessionStart",
    "UserPromptSubmit",
    "PreToolUse",
    "PostToolUse",
    "PostToolUseFailure",
    "Notification",
    "Stop",
    "SessionEnd",
];

/// Our hook commands end with this. Older installs ran the Node script instead; both are ours.
const SUFFIX: &str = " hook --source claude-code";
const LEGACY_MARKER: &str = "petbridge.js";

/// What an install or removal would do, or did.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanView {
    pub path: String,
    pub events: Vec<String>,
    /// Claude Code commands to add or remove, such as "hatch".
    pub commands: Vec<&'static str>,
    /// Commands left alone because the user has their own.
    pub taken: Vec<&'static str>,
    pub changed: bool,
    /// The hooks are installed, but by a version that knew fewer of them.
    pub outdated: bool,
    pub backup: Option<String>,
}

/// Where the hooks go: the user's own settings, or one project's `.claude` folder.
pub fn target_for(scope: &str, folder: Option<&str>) -> Result<PathBuf, String> {
    match scope {
        "user" => {
            let home = std::env::var_os("USERPROFILE")
                .or_else(|| std::env::var_os("HOME"))
                .ok_or("cannot find your home folder")?;
            Ok(PathBuf::from(home).join(".claude").join("settings.json"))
        }
        "project" => {
            let folder = folder.ok_or("choose a project folder first")?;
            let dir = PathBuf::from(folder);
            if !dir.is_dir() {
                return Err(format!("not a folder: {folder}"));
            }
            Ok(dir.join(".claude").join("settings.json"))
        }
        other => Err(format!("unknown scope: {other}")),
    }
}

/// The app's own program: the hooks run it in relay mode, so nothing else is needed.
pub fn program() -> Result<String, String> {
    let exe = std::env::current_exe().map_err(|e| format!("cannot find this program: {e}"))?;
    // Forward slashes: the hook shell reads backslashes as escapes.
    Ok(exe.display().to_string().replace('\\', "/"))
}

/// The command a hook runs. The path is quoted so spaces are safe.
pub fn command(program: &str) -> String {
    format!("\"{program}\"{SUFFIX}")
}

fn is_ours(group: &Value) -> bool {
    group
        .get("hooks")
        .and_then(Value::as_array)
        .is_some_and(|hooks| {
            hooks.iter().any(|h| {
                h.get("command").and_then(Value::as_str).is_some_and(|c| {
                    c.ends_with(SUFFIX) || c.contains(LEGACY_MARKER)
                })
            })
        })
}

/// The result of planning: the new settings, and which events change.
#[derive(Debug, PartialEq)]
pub struct Plan {
    pub settings: Value,
    pub events: Vec<String>,
}

/// Some of our hooks are there and some are missing. False when there are none: they were never
/// installed here, or were removed.
fn is_outdated(current: &Value) -> bool {
    let has = |event: &str| current["hooks"][event].as_array().is_some_and(|groups| groups.iter().any(is_ours));
    let installed = HOOK_EVENTS.into_iter().filter(|event| has(event)).count();
    (1..HOOK_EVENTS.len()).contains(&installed)
}

/// Adds (or removes) our hook for each event. Pure: the input is not changed.
pub fn plan(current: &Value, script: &str, remove: bool) -> Result<Plan, String> {
    let mut settings = if current.is_null() { json!({}) } else { current.clone() };
    let root = settings
        .as_object_mut()
        .ok_or("the settings file must hold a JSON object")?;
    let mut hooks = match root.get("hooks") {
        None => json!({}),
        Some(h) if h.is_object() => h.clone(),
        Some(_) => return Err("\"hooks\" in the settings file must be an object".into()),
    };
    let mut events = Vec::new();

    for event in HOOK_EVENTS {
        let before = match hooks.get(event) {
            None => json!([]),
            Some(v) if v.is_array() => v.clone(),
            Some(_) => return Err(format!("hooks.{event} must be a list")),
        };
        let mut groups: Vec<Value> = before.as_array().cloned().unwrap_or_default();
        groups.retain(|g| !is_ours(g));
        if !remove {
            groups.push(json!({
                "hooks": [{ "type": "command", "command": command(script), "timeout": 5 }]
            }));
        }
        let after = Value::Array(groups);
        if after != before {
            events.push(event.to_string());
        }
        let map = hooks.as_object_mut().expect("hooks is an object");
        if after.as_array().is_some_and(|a| a.is_empty()) {
            map.remove(event);
        } else {
            map.insert(event.to_string(), after);
        }
    }

    if hooks.as_object().is_some_and(|m| m.is_empty()) {
        root.remove("hooks");
    } else {
        root.insert("hooks".into(), hooks);
    }
    Ok(Plan { settings, events })
}

/// Reads a settings file. A missing or empty file is an empty object.
pub fn read_settings(path: &Path) -> Result<Value, String> {
    let text = match fs::read_to_string(path) {
        Ok(t) => t,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(json!({})),
        Err(e) => return Err(format!("could not read {}: {e}", path.display())),
    };
    if text.trim().is_empty() {
        return Ok(json!({}));
    }
    serde_json::from_str(&text).map_err(|e| format!("{} is not valid JSON, nothing was changed: {e}", path.display()))
}

/// Shows what an install or removal would do, without writing.
pub fn preview(path: &Path, remove: bool) -> Result<PlanView, String> {
    let current = read_settings(path)?;
    let program = command_script()?;
    let plan = plan(&current, &program, remove)?;
    let commands = commands::plan(folder_of(path)?, &program, remove);
    Ok(PlanView {
        path: path.display().to_string(),
        changed: !plan.events.is_empty() || !commands.change.is_empty(),
        outdated: is_outdated(&current),
        events: plan.events,
        commands: commands.change,
        taken: commands.taken,
        backup: None,
    })
}

/// Makes the change. Keeps a backup of the existing file first.
pub fn apply(path: &Path, remove: bool) -> Result<PlanView, String> {
    let current = read_settings(path)?;
    let program = command_script()?;
    let plan = plan(&current, &program, remove)?;
    let dir = folder_of(path)?;
    let commands = commands::apply(dir, &program, remove)?;
    let mut view = PlanView {
        path: path.display().to_string(),
        changed: !plan.events.is_empty() || !commands.change.is_empty(),
        outdated: false,
        events: plan.events.clone(),
        commands: commands.change,
        taken: commands.taken,
        backup: None,
    };
    if plan.events.is_empty() {
        return Ok(view);
    }

    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    if path.exists() {
        let stamp = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
        let backup = path.with_file_name(format!("settings.json.bak-{stamp}"));
        fs::copy(path, &backup).map_err(|e| format!("could not keep a backup: {e}"))?;
        view.backup = Some(backup.display().to_string());
    }

    let text = serde_json::to_string_pretty(&plan.settings).map_err(|e| e.to_string())? + "\n";
    let tmp = path.with_file_name("settings.json.tmp");
    fs::write(&tmp, text).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())?;
    Ok(view)
}

/// The `.claude` folder the settings file is in.
fn folder_of(path: &Path) -> Result<&Path, String> {
    path.parent().ok_or_else(|| "settings path has no folder".into())
}

fn command_script() -> Result<String, String> {
    program()
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCRIPT: &str = "C:/apps/petbridge.js";

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("agentpaw-hooks-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn user_hook() -> Value {
        json!({"hooks": [{"type": "command", "command": "echo mine"}]})
    }

    #[test]
    fn install_adds_all_eight_and_keeps_the_users_hooks() {
        let current = json!({"model": "x", "hooks": {"Stop": [user_hook()]}});
        let plan = plan(&current, SCRIPT, false).unwrap();
        assert_eq!(plan.events.len(), 8);
        assert_eq!(plan.settings["model"], "x");
        let stop = plan.settings["hooks"]["Stop"].as_array().unwrap();
        assert_eq!(stop[0], user_hook(), "the user's hook comes first");
        assert!(is_ours(&stop[1]));
        assert_eq!(current["hooks"]["Stop"].as_array().unwrap().len(), 1, "input unchanged");
    }

    #[test]
    fn installing_twice_changes_nothing_the_second_time() {
        let once = plan(&json!({}), SCRIPT, false).unwrap().settings;
        let twice = plan(&once, SCRIPT, false).unwrap();
        assert!(twice.events.is_empty());
        assert_eq!(twice.settings, once);
    }

    #[test]
    fn an_older_install_gets_only_the_hook_it_misses() {
        let mut older = plan(&json!({}), SCRIPT, false).unwrap().settings;
        older["hooks"].as_object_mut().unwrap().remove("PostToolUseFailure");
        assert_eq!(plan(&older, SCRIPT, false).unwrap().events, ["PostToolUseFailure"]);
    }

    #[test]
    fn only_an_install_that_misses_a_hook_is_outdated() {
        let dir = temp("outdated");
        let path = dir.join("settings.json");
        let look = |settings: &Value| {
            fs::write(&path, settings.to_string()).unwrap();
            preview(&path, false).unwrap().outdated
        };
        assert!(!look(&json!({})), "never installed");
        assert!(!look(&json!({"hooks": {"Stop": [user_hook()]}})), "only the user's own hooks");
        let full = plan(&json!({"hooks": {"Stop": [user_hook()]}}), SCRIPT, false).unwrap().settings;
        assert!(!look(&full));
        let mut older = full.clone();
        older["hooks"].as_object_mut().unwrap().remove("PostToolUseFailure");
        assert!(look(&older));
        older["hooks"]["PostToolUseFailure"] = json!([user_hook()]);
        assert!(look(&older), "the user's own hook is not ours");
        apply(&path, false).unwrap();
        assert!(!preview(&path, false).unwrap().outdated, "installing brings it up to date");
    }

    #[test]
    fn removal_takes_only_ours_and_drops_empty_keys() {
        let installed = plan(&json!({"hooks": {"Stop": [user_hook()]}}), SCRIPT, false).unwrap().settings;
        let removed = plan(&installed, SCRIPT, true).unwrap();
        assert_eq!(removed.settings, json!({"hooks": {"Stop": [user_hook()]}}));
        let clean = plan(&plan(&json!({}), SCRIPT, false).unwrap().settings, SCRIPT, true).unwrap();
        assert_eq!(clean.settings, json!({}));
    }

    #[test]
    fn bad_shapes_are_refused() {
        assert!(plan(&json!([1, 2]), SCRIPT, false).is_err());
        assert!(plan(&json!({"hooks": []}), SCRIPT, false).is_err());
        assert!(plan(&json!({"hooks": {"Stop": {}}}), SCRIPT, false).is_err());
    }

    #[test]
    fn command_quotes_a_path_with_spaces() {
        assert_eq!(command("C:/My Apps/agentpaw.exe"), "\"C:/My Apps/agentpaw.exe\" hook --source claude-code");
    }

    #[test]
    fn our_entries_are_recognised_new_and_legacy_but_not_the_users() {
        assert!(is_ours(&json!({"hooks": [{"command": command("C:/a/agentpaw.exe")}]})));
        assert!(is_ours(&json!({"hooks": [{"command": "node \"C:/x/petbridge.js\" emit --source claude-code"}]})));
        assert!(!is_ours(&user_hook()));
    }

    #[test]
    fn a_legacy_node_install_is_replaced_by_the_app_command() {
        let legacy = json!({"hooks": {"Stop": [{"hooks": [{"type": "command",
            "command": "node \"C:/x/petbridge.js\" emit --source claude-code"}]}]}});
        let replaced = plan(&legacy, SCRIPT, false).unwrap();
        let stop = replaced.settings["hooks"]["Stop"].as_array().unwrap();
        assert_eq!(stop.len(), 1);
        assert_eq!(stop[0]["hooks"][0]["command"], command(SCRIPT));
    }

    #[test]
    fn preview_lists_the_change_and_writes_nothing() {
        let dir = temp("preview");
        let path = dir.join("settings.json");
        let view = preview(&path, false).unwrap();
        assert_eq!(view.events.len(), 8);
        assert!(view.changed && view.backup.is_none());
        assert!(!path.exists(), "preview does not create the file");
    }

    #[test]
    fn apply_backs_up_writes_and_a_second_apply_is_a_no_op() {
        let dir = temp("apply");
        let path = dir.join("settings.json");
        let original = "{\n  \"hooks\": {\"Stop\": []}\n}\n";
        fs::write(&path, original).unwrap();

        let first = apply(&path, false).unwrap();
        assert_eq!(first.events.len(), 8);
        let backup = first.backup.expect("the existing file is backed up");
        assert_eq!(fs::read_to_string(&backup).unwrap(), original);
        assert!(read_settings(&path).unwrap()["hooks"]["SessionStart"].is_array());
        assert!(!dir.join("settings.json.tmp").exists(), "temp file is renamed away");

        let second = apply(&path, false).unwrap();
        assert!(second.events.is_empty() && second.backup.is_none());
    }

    #[test]
    fn invalid_json_is_refused_and_the_file_is_left_alone() {
        let dir = temp("invalid");
        let path = dir.join("settings.json");
        fs::write(&path, "{ nope").unwrap();
        assert!(read_settings(&path).unwrap_err().contains("nothing was changed"));
        assert_eq!(fs::read_to_string(&path).unwrap(), "{ nope");
    }

    #[test]
    fn project_scope_needs_an_existing_folder() {
        assert!(target_for("project", None).is_err());
        assert!(target_for("project", Some("Z:/definitely/not/here")).is_err());
        let dir = temp("scope");
        let target = target_for("project", Some(dir.to_str().unwrap())).unwrap();
        assert!(target.ends_with(".claude/settings.json") || target.ends_with(".claude\\settings.json"));
        assert!(target_for("elsewhere", None).is_err());
    }

    #[test]
    fn program_is_this_executable_with_forward_slashes() {
        let program = program().unwrap();
        assert!(!program.is_empty() && !program.contains('\\'), "{program}");
    }
}
