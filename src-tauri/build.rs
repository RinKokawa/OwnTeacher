fn main() {
    if std::env::var("PROFILE").as_deref() == Ok("debug") {
        let windows = tauri_build::WindowsAttributes::new().window_icon_path("icons/dev.ico");
        tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(windows)).unwrap();
    } else {
        tauri_build::build()
    }
}
