// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Claude Code runs `agentpaw hook --source claude-code` for each hook event. That only
    // relays one event and exits, so it never starts the app or the single-instance check.
    let args: Vec<String> = std::env::args().collect();
    match args.get(1).map(String::as_str) {
        Some("hook") => std::process::exit(agentpaw_lib::run_hook(&args[2..])),
        // `agentpaw hatch [project]` gives a project its own pet; `release` hands it back.
        Some("hatch") => std::process::exit(agentpaw_lib::run_hatch(&args[2..], true)),
        Some("release") => std::process::exit(agentpaw_lib::run_hatch(&args[2..], false)),
        // `agentpaw say Hi there!` makes the main pet (or --project's pet) wave and say it.
        Some("say") => std::process::exit(agentpaw_lib::run_say(&args[2..])),
        _ => {}
    }
    agentpaw_lib::run()
}
