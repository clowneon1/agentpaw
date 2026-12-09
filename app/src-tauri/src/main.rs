// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Claude Code runs `agentpaw hook --source claude-code` for each hook event. That only
    // relays one event and exits, so it never starts the app or the single-instance check.
    let args: Vec<String> = std::env::args().collect();
    if args.get(1).map(String::as_str) == Some("hook") {
        std::process::exit(agentpaw_lib::run_hook(&args[2..]));
    }
    agentpaw_lib::run()
}
