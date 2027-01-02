//! เทสตัวทดสอบเว็บทุกวัน (BUGS ข้อ 584.130 · site_health.rs)

use super::*;

/// ข้อความผิดพลาดจริงของตัวดึงแต่ละแบบ จัดเป็นสถานะที่ถูก
#[test]
fn classify_real_error_texts() {
    assert_eq!(classify("รหัส SSIS-001 ไม่ได้ลองเว็บ FANZA"), "skip");
    assert_eq!(
        classify("MGStage บล็อก IP นอกญี่ปุ่น (ตั้ง Proxy ญี่ปุ่นในตั้งค่าได้)"),
        "blocked"
    );
    assert_eq!(
        classify("JavLibrary ติด Cloudflare เปิดเว็บนี้ในหน้าต่างเว็บผ่านด่านครั้งหนึ่ง"),
        "blocked"
    );
    assert_eq!(
        classify("curl: (22) The requested URL returned error: 403"),
        "blocked"
    );
    assert_eq!(classify("ไม่พบรหัส SSIS-001 บน JavDB"), "notfound");
    assert_eq!(classify("DLgetchu ไม่มีเรื่อง SSIS-001"), "notfound");
    assert_eq!(
        classify("curl: (22) The requested URL returned error: 404"),
        "notfound"
    );
    assert_eq!(
        classify("หาเว็บปลายทางไม่เจอ ทั้ง DNS ของเครื่องและ DNS ของ Cloudflare"),
        "down"
    );
    assert_eq!(classify("curl: (28) Operation timed out"), "down");
}

/// นับช่องหลักที่ได้
#[test]
fn field_count_counts_core_fields() {
    let mut m = JavMeta::default();
    assert_eq!(field_count(&m), 0);
    m.title_en = "x".into();
    m.cover_url = "https://x".into();
    m.studio = "S1".into();
    assert_eq!(field_count(&m), 3);
}

/// เก็บแค่ 31 วันล่าสุด ตัดวันเก่าทิ้ง
#[test]
fn keep_only_31_recent_days() {
    let mut log = HealthLog::default();
    for d in 1..=40 {
        log.days.insert(format!("2026-11-{d:02}"), vec![]);
    }
    keep_recent(&mut log);
    assert_eq!(log.days.len(), 31);
    assert_eq!(
        log.days.keys().next().map(String::as_str),
        Some("2026-11-10")
    );
}

/// ทุกเว็บตัวอย่างมีรหัส ไม่ซ้ำชื่อ
#[test]
fn samples_have_codes_and_unique_sites() {
    let mut seen = std::collections::HashSet::new();
    for (s, c) in SAMPLES {
        assert!(!c.is_empty(), "{s} ไม่มีรหัสตัวอย่าง");
        assert!(seen.insert(s), "{s} ซ้ำ");
    }
}

/// วันที่ของผลทดสอบตรงกับวันตามนาฬิกาเครื่อง (หน้าจอใช้วันตามเครื่องเช็กว่าวันนี้ลองแล้วหรือยัง)
/// เดิมใช้วันตามเวลาสากล ช่วงเที่ยงคืนถึงเจ็ดโมงเช้าเวลาไทยได้วันก่อน ลองซ้ำทุกครั้งที่เปิดโปรแกรม (BUGS ข้อ 584.130)
#[test]
fn run_day_is_local_day() {
    assert_eq!(run_day(), crate::app::actlog::now_local().ymd());
}

/// ถามถี่เกิน หรือขึ้นข้อสอบกันบอต นับเป็นเว็บกันเครื่องเรา (Gemini รอบสอง BUGS ข้อ 584.239)
#[test]
fn classify_rate_limit_as_blocked() {
    assert_eq!(classify("HTTP 429 Too Many Requests"), "blocked");
    assert_eq!(classify("หน้าเว็บขึ้น captcha"), "blocked");
}

/// ทดสอบเว็บรันซ้อนไม่ได้ ปลดป้ายเองเมื่อจบ (Gemini รอบสอง BUGS ข้อ 584.239)
#[test]
fn run_guard_blocks_second_run() {
    let first = RunGuard::take();
    assert!(first.is_some());
    assert!(RunGuard::take().is_none(), "รอบที่สองต้องเข้าไม่ได้");
    drop(first);
    assert!(RunGuard::take().is_some(), "จบแล้วเข้าใหม่ได้");
}

/// เว็บตอบแต่แกะช่องหลักไม่ได้ ไม่นับว่าได้ข้อมูล (Gemini ชุดแรก BUGS ข้อ 588.2)
#[test]
fn zero_fields_is_broken() {
    assert_eq!(ok_status(0), "broken");
    assert_eq!(ok_status(3), "ok");
}

/// เลขในรหัสหนังไม่ใช่สถานะของเว็บ (BUGS ข้อ 1526)
#[test]
fn numbers_in_a_code_are_not_a_status() {
    let say = |why: &str| {
        classify(&format!(
            "ดึงข้อมูล HEYDOUGA-4030-1594 ไม่สำเร็จ ({why}) · ใช้เวลา 1.0 วินาที"
        ))
    };
    assert_eq!(say("Heydouga: ไม่มีเรื่องนี้ในเว็บ"), "notfound");
    assert_eq!(say(&format!("Heydouga: {NO_ANSWER} (ตรวจ Wi-Fi)")), "down");
    assert_eq!(
        say("Heydouga: curl: (22) The requested URL returned error: 500"),
        "down"
    );
    assert_eq!(
        say("Heydouga: curl: (22) The requested URL returned error: 403"),
        "blocked"
    );
    assert_eq!(classify("ดึงข้อมูล ABC-404 ไม่สำเร็จ"), "down");
    assert_eq!(classify("ดึงข้อมูล ABC-429 ไม่สำเร็จ"), "down");
}

/// เว็บที่ปิดไว้ในหน้าตั้งค่าไม่ถูกถาม ขึ้นว่าไม่ได้ลอง (BUGS ข้อ 1534 รายงานตรวจรอบ 1 ข้อ 102)
#[test]
fn a_site_turned_off_is_not_asked() {
    let (open, closed) = to_try(&["FC2".into()], "2027-01-02");
    assert_eq!(open.len() + 1, SAMPLES.len());
    assert!(!open.iter().any(|(site, _)| *site == "FC2"));
    assert_eq!((closed.len(), closed[0].site.as_str()), (1, "FC2"));
    assert_eq!(closed[0].status, "skip");
}
