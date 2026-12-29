use super::*;

#[test]
fn every_configured_window_gets_the_same_args() {
    let mut windows = vec![WindowConfig::default(), WindowConfig::default()];
    apply(&mut windows);
    for w in &windows {
        assert_eq!(w.additional_browser_args.as_deref(), Some(WEBVIEW_ARGS));
    }
}

/// หน้าต่างที่สร้างในโค้ด ลืมใส่แล้วแถบเบราว์เซอร์เปิดไม่ขึ้น เพราะใช้ที่เก็บข้อมูลร่วมกับหน้าหลัก
#[test]
fn every_webview_built_in_code_uses_the_shared_args() {
    for (file, src) in [
        ("browser.rs", include_str!("javmeta/browser.rs")),
        ("browser_tab.rs", include_str!("javmeta/browser_tab.rs")),
    ] {
        let built = src.matches("WebviewBuilder::new(").count();
        let shared = src
            .matches(".additional_browser_args(WEBVIEW_ARGS)")
            .count();
        assert!(built > 0, "{file} ไม่มีหน้าต่างเว็บแล้ว แก้รายชื่อในเทส");
        assert_eq!(built, shared, "{file}");
    }
}

/// พี่กันสั่งให้ใช้ได้กับทุกการ์ดจอ ห้ามมีชื่อยี่ห้อหรือเลขการ์ดของเครื่องใดเครื่องหนึ่ง
#[test]
fn args_name_no_gpu_vendor() {
    let low = WEBVIEW_ARGS.to_lowercase();
    for word in ["nvidia", "geforce", "amd", "radeon", "intel", "luid"] {
        assert!(!low.contains(word), "{word}");
    }
}
