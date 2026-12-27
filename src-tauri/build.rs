fn main() {
    println!("cargo:rerun-if-changed=app.manifest");
    // ใบประกาศตั้งต้นของ Tauri เพิ่มบอกว่ารองรับ Windows 10 ขึ้นไป หน้าต่างลูกโปร่งใสของภาพตัวอย่างต้องใช้ (video/mpvplay/peekwin.rs BUGS ข้อ 1260)
    // ห้ามมีอักษรไทยในไฟล์นั้น Windows อ่านใบประกาศไม่ออกแล้วเปิดโปรแกรมไม่ได้เลย (error 14001)
    let windows = tauri_build::WindowsAttributes::new().app_manifest(include_str!("app.manifest"));
    let app = tauri_build::Attributes::new().windows_attributes(windows);
    if let Err(e) = tauri_build::try_build(app) {
        println!("cargo:warning={e:#}");
        std::process::exit(1);
    }
}
