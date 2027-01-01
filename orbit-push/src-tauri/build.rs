fn main() {
    // Listing app commands lets the capability file allow them for the localhost page used in release builds.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&["greet", "start_oauth_callback_server", "anilist_login", "anipm_login", "save_backup"]),
    ))
    .expect("failed to run the Tauri build script");
}
