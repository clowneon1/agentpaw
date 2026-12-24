//! The `/hatch` and `/release` commands in Claude Code: two small files in the `commands` folder
//! next to the settings file the hooks go in. They are added and removed with the hooks.
//!
//! A command the user made under the same name is never changed or removed.

use std::fs;
use std::path::{Path, PathBuf};

/// Marks a file as ours.
const MARKER: &str = "<!-- made by agentpaw -->";
const NAMES: [&str; 2] = ["hatch", "release"];

/// What an install or removal does to the commands.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Plan {
    /// Commands that will be written or deleted.
    pub change: Vec<&'static str>,
    /// Commands left alone because the user has their own.
    pub taken: Vec<&'static str>,
}

fn file(dir: &Path, name: &str) -> PathBuf {
    dir.join("commands").join(format!("{name}.md"))
}

/// The command file. Claude Code runs the line after `!` before the prompt is read, and
/// `${CLAUDE_PROJECT_DIR}` is the session's own folder even if Claude has moved into another.
fn text(name: &str, program: &str) -> String {
    let (about, hint, args) = match name {
        "hatch" => ("Hatch an agentpaw pet for this folder", "argument-hint: \"[avatar] [name]\"\n", " \"$ARGUMENTS\""),
        _ => ("Close this folder's agentpaw pet", "", ""),
    };
    format!(
        "---\ndescription: {about}\n{hint}allowed-tools: Bash(\"{program}\" {name}:*)\ndisable-model-invocation: true\n---\n\
         {MARKER}\nagentpaw answered:\n\n\
         !`\"{program}\" {name} --dir \"${{CLAUDE_PROJECT_DIR}}\" --claude{args}`\n\n\
         Repeat its answer to the user in one short line. Do nothing else.\n"
    )
}

/// What an install (or removal) would do. `dir` is the `.claude` folder.
pub fn plan(dir: &Path, program: &str, remove: bool) -> Plan {
    let mut plan = Plan::default();
    for name in NAMES {
        let path = file(dir, name);
        let now = fs::read(&path).ok().map(|b| String::from_utf8_lossy(&b).into_owned());
        let ours = now.as_ref().is_some_and(|t| t.contains(MARKER));
        let theirs = (path.exists() && !ours) || dir.join("skills").join(name).exists();
        if remove {
            if ours {
                plan.change.push(name);
            }
        } else if theirs {
            plan.taken.push(name);
        } else if now.as_deref() != Some(text(name, program).as_str()) {
            plan.change.push(name);
        }
    }
    plan
}

/// Makes the change that `plan` describes.
pub fn apply(dir: &Path, program: &str, remove: bool) -> Result<Plan, String> {
    let plan = plan(dir, program, remove);
    for name in &plan.change {
        let path = file(dir, name);
        if remove {
            fs::remove_file(&path).map_err(|e| format!("could not remove {}: {e}", path.display()))?;
        } else {
            fs::create_dir_all(dir.join("commands")).map_err(|e| e.to_string())?;
            fs::write(&path, text(name, program)).map_err(|e| format!("could not write {}: {e}", path.display()))?;
        }
    }
    Ok(plan)
}

#[cfg(test)]
mod tests {
    use super::*;

    const EXE: &str = "C:/Program Files/agentpaw/agentpaw.exe";

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("agentpaw-commands-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn both_commands_are_added_once_updated_and_removed() {
        let dir = temp("both");
        assert_eq!(plan(&dir, EXE, false).change, ["hatch", "release"]);
        assert!(!dir.join("commands").exists(), "planning writes nothing");
        apply(&dir, EXE, false).unwrap();
        let hatch = fs::read_to_string(file(&dir, "hatch")).unwrap();
        let line = r#"!`"C:/Program Files/agentpaw/agentpaw.exe" hatch --dir "${CLAUDE_PROJECT_DIR}" --claude "$ARGUMENTS"`"#;
        assert!(hatch.contains(line), "{hatch}");
        assert_eq!(plan(&dir, EXE, false), Plan::default());
        assert_eq!(plan(&dir, "D:/moved/agentpaw.exe", false).change, ["hatch", "release"]);
        apply(&dir, EXE, true).unwrap();
        assert!(!file(&dir, "hatch").exists() && !file(&dir, "release").exists());
        assert_eq!(plan(&dir, EXE, true), Plan::default());
    }

    #[test]
    fn the_users_own_commands_and_skills_are_left_alone() {
        let dir = temp("own");
        fs::create_dir_all(dir.join("commands")).unwrap();
        fs::create_dir_all(dir.join("skills/release")).unwrap();
        fs::write(file(&dir, "hatch"), "my own").unwrap();
        let done = apply(&dir, EXE, false).unwrap();
        assert_eq!((done.change, done.taken), (vec![], vec!["hatch", "release"]));
        apply(&dir, EXE, true).unwrap();
        assert_eq!(fs::read_to_string(file(&dir, "hatch")).unwrap(), "my own");
        assert!(!file(&dir, "release").exists());
    }
}
