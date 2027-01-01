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
    // แท็บเว็บมีโปรไฟล์ของตัวเอง ใช้ชุดเดียวกันบวกทางออกเน็ต (net_args)
    for (file, src, args) in [
        (
            "browser.rs",
            include_str!("javmeta/browser.rs"),
            "WEBVIEW_ARGS",
        ),
        (
            "browser_tab.rs",
            include_str!("javmeta/browser_tab.rs"),
            "&args",
        ),
    ] {
        let built = src.matches("WebviewBuilder::new(").count();
        let shared = src
            .matches(&format!(".additional_browser_args({args})"))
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

/// หน้าต่างเว็บต้องออกเน็ตทางเดียวกับตัวดึง และค่าจากช่องพิมพ์ต้องแทรกค่าอื่นไม่ได้ (BUGS ข้อ 1526)
#[test]
fn the_proxy_is_added_and_nothing_else() {
    let way = |p: &str| {
        let all = with_proxy(p);
        let rest = all.strip_prefix(WEBVIEW_ARGS).unwrap().trim();
        rest.trim_start_matches("--proxy-server=").to_string()
    };
    assert_eq!(way(" http://127.0.0.1:7890 "), "http://127.0.0.1:7890");
    assert_eq!(way("socks5h://127.0.0.1:1080"), "socks5://127.0.0.1:1080");
    assert_eq!(
        way("http://me:secret@proxy.test:8080/x"),
        "http://proxy.test:8080"
    );
    for none in ["", "ไม่ใช่ที่อยู่", "ftp://x.test", "http://x.test --no-sandbox"]
    {
        assert_eq!(with_proxy(none), WEBVIEW_ARGS, "{none}");
    }
}
