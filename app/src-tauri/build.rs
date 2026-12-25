fn main() {
    // Tauri puts the icons in the program but doesn't watch them, so a new icon needs this to show.
    println!("cargo:rerun-if-changed=icons");
    tauri_build::build()
}
