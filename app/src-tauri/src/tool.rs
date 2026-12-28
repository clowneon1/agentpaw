//! Runs the small tools that come with Windows, such as reg and icacls.

use std::process::Command;

/// A command that opens no console window. Without this a terminal flashes on the screen, because
/// the app has no console of its own.
pub fn quiet(program: &str) -> Command {
    #[allow(unused_mut)]
    let mut command = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::Path;

    /// Only this file starts programs, and update.rs, which starts the installer: that has a window.
    #[test]
    fn nothing_else_starts_a_program_that_could_flash_a_console() {
        let src = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
        let starts: Vec<String> = fs::read_dir(src)
            .unwrap()
            .map(|file| file.unwrap().path())
            .filter(|path| fs::read_to_string(path).unwrap().contains("Command::new("))
            .map(|path| path.file_name().unwrap().to_string_lossy().into_owned())
            .collect();
        assert!(starts.iter().all(|file| file == "tool.rs" || file == "update.rs"), "use tool::quiet: {starts:?}");
    }
}
