//! Start with Windows: a value under the current user's Run key, so no admin rights are
//! needed. The registry is the only record; nothing is kept in settings.json.

const RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
const VALUE: &str = "agentpaw";

/// Arguments for reg.exe: query, add or delete our value.
pub fn reg_args(action: &str, program: &str) -> Vec<String> {
    let mut args = vec![action.to_string(), RUN_KEY.to_string(), "/v".into(), VALUE.into()];
    match action {
        "add" => args.extend(["/t".into(), "REG_SZ".into(), "/d".into(), format!("\"{program}\""), "/f".into()]),
        "delete" => args.push("/f".into()),
        _ => {}
    }
    args
}

#[cfg(windows)]
fn reg(args: &[String]) -> Result<bool, String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let status = std::process::Command::new("reg")
        .args(args)
        .creation_flags(CREATE_NO_WINDOW)
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status()
        .map_err(|e| format!("could not run reg.exe: {e}"))?;
    Ok(status.success())
}

#[cfg(not(windows))]
fn reg(_args: &[String]) -> Result<bool, String> {
    Err("start with Windows is only available on Windows".into())
}

/// True if agentpaw starts when the user signs in.
pub fn is_enabled() -> bool {
    reg(&reg_args("query", "")).unwrap_or(false)
}

/// Turns starting with Windows on or off for this program.
pub fn set(enabled: bool) -> Result<(), String> {
    if enabled {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let ok = reg(&reg_args("add", &exe.display().to_string()))?;
        if !ok {
            return Err("Windows refused the change".into());
        }
    } else if is_enabled() && !reg(&reg_args("delete", ""))? {
        return Err("Windows refused the change".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn add_quotes_the_program_and_forces_the_write() {
        let args = reg_args("add", r"C:\Program Files\agentpaw\agentpaw.exe");
        assert_eq!(args[0], "add");
        assert_eq!(args[1], RUN_KEY);
        assert_eq!(&args[2..4], ["/v", "agentpaw"]);
        assert!(args.contains(&r#""C:\Program Files\agentpaw\agentpaw.exe""#.to_string()));
        assert_eq!(args.last().unwrap(), "/f");
    }

    #[test]
    fn query_and_delete_name_only_our_value() {
        assert_eq!(reg_args("query", ""), vec!["query", RUN_KEY, "/v", "agentpaw"]);
        assert_eq!(reg_args("delete", ""), vec!["delete", RUN_KEY, "/v", "agentpaw", "/f"]);
    }
}
