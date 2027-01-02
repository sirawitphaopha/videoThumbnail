use super::{Confidence, parse_code};
use super::{same_code, split_cid};

#[test]
fn standard_codes_with_domain_and_tags() {
    let r = parse_code("hhd800.com@SSIS-001-C.mkv");
    assert_eq!(r.code, "SSIS-001");
    assert_eq!(r.kind, "standard");
    assert_eq!(r.confidence, Confidence::Exact);
    assert_eq!(r.dmm_cid.as_deref(), Some("ssis00001"));

    let r2 = parse_code("E:\\Collection\\Adult\\[1080p] [FHD] JUQ-640_uncensored.mp4");
    assert_eq!(r2.code, "JUQ-640");
    assert_eq!(r2.kind, "standard");
    assert_eq!(r2.confidence, Confidence::Exact);
    assert_eq!(r2.dmm_cid.as_deref(), Some("juq00640"));
}

#[test]
fn non_hyphenated_codes_are_guess() {
    let r = parse_code("4k2.me@MIDV408_ch.mkv");
    assert_eq!(r.code, "MIDV-408");
    assert_eq!(r.kind, "standard");
    assert_eq!(r.confidence, Confidence::Guess);
    assert_eq!(r.dmm_cid.as_deref(), Some("midv00408"));

    let r2 = parse_code("ssis001c.mp4");
    assert_eq!(r2.code, "SSIS-001");
    assert_eq!(r2.confidence, Confidence::Guess);
}

#[test]
fn mgs_and_prestige_codes() {
    let r = parse_code("[FHD] ABW-312_uncensored.mp4");
    assert_eq!(r.code, "ABW-312");
    assert_eq!(r.kind, "mgs");
    assert_eq!(r.confidence, Confidence::Exact);
    assert_eq!(r.dmm_cid, None);

    let r2 = parse_code("200GANA-2814.mkv");
    assert_eq!(r2.code, "200GANA-2814");
    assert_eq!(r2.kind, "mgs");
    assert_eq!(r2.confidence, Confidence::Exact);

    let r3 = parse_code("300MIUM-567.mp4");
    assert_eq!(r3.code, "300MIUM-567");
    assert_eq!(r3.kind, "mgs");

    let r4 = parse_code("SIRO-4910.mp4");
    assert_eq!(r4.code, "SIRO-4910");
    assert_eq!(r4.kind, "mgs");
}

#[test]
fn fc2_and_uncensored_codes() {
    let r = parse_code("FC2-PPV-3910421.mp4");
    assert_eq!(r.code, "FC2-PPV-3910421");
    assert_eq!(r.kind, "fc2");
    assert_eq!(r.confidence, Confidence::Exact);

    let r2 = parse_code("fc2_3910421_1080p.mkv");
    assert_eq!(r2.code, "FC2-PPV-3910421");
    assert_eq!(r2.kind, "fc2");

    let r3 = parse_code("HEYZO-3210.mp4");
    assert_eq!(r3.code, "HEYZO-3210");
    assert_eq!(r3.kind, "uncensored");

    let r4 = parse_code("010123-001_1080p.mp4");
    assert_eq!(r4.code, "010123-001");
    assert_eq!(r4.kind, "uncensored");

    // 1Pondo ใช้ขีดล่าง คงไว้ ไม่แปลงเป็นขีดกลางของ Caribbeancom (เลขเดียวกันคนละเรื่อง BUGS ข้อ 471.3)
    let r5 = parse_code("1pon 010123_001.mp4");
    assert_eq!(r5.code, "010123_001");
    assert_eq!(r5.kind, "uncensored");
}

#[test]
fn non_av_filenames_return_none() {
    let r = parse_code("Shin Godzilla (2016) [1080p x264].mkv");
    assert_eq!(r.code, "");
    assert_eq!(r.confidence, Confidence::None);

    let r2 = parse_code("ดาวเหนือ (2023).mkv");
    assert_eq!(r2.code, "");
    assert_eq!(r2.confidence, Confidence::None);
}

#[test]
fn alphanumeric_prefix_like_t28() {
    let r = parse_code("T28-612.mp4");
    assert_eq!(r.code, "T28-612");
    assert_eq!(r.confidence, Confidence::Exact);
}

#[test]
fn legacy_tokyohot_dmm_and_sod_codes() {
    let th = parse_code("Tokyo-Hot n0789 FHD.mp4");
    assert_eq!(th.code, "n0789");
    assert_eq!(th.kind, "uncensored");

    let dmm = parse_code("ssis00001.mp4");
    assert_eq!(dmm.code, "SSIS-001");
    assert_eq!(dmm.dmm_cid.as_deref(), Some("ssis00001"));

    let sod = parse_code("1STARS-123.mkv");
    assert_eq!(sod.code, "STARS-123");
    assert_eq!(sod.dmm_cid.as_deref(), Some("stars00123"));
}

/// ชื่อรูปปกที่โหลดจาก FANZA แกะรหัสได้ (BUGS ข้อ 370 · เดิมแกะได้ 0 จาก 118 ไฟล์ในโฟลเดอร์ดาวน์โหลดของพี่กัน)
#[test]
fn fanza_cover_image_names() {
    let cases = [
        ("snos145pl.jpg", "SNOS-145", "standard"),
        ("1start290pl.jpg", "START-290", "standard"),
        ("118abf387pl.jpg", "ABF-387", "mgs"),
        ("13dsvr02036pl.jpg", "DSVR-2036", "standard"),
        ("h_346rebd1086pl.jpg", "REBD-1086", "standard"),
        ("h_346rebdb1072pl.jpg", "REBDB-1072", "standard"),
        ("h_1814nmsl030pl.jpg", "NMSL-030", "standard"),
        ("n_707mbdd2202pl.jpg", "MBDD-2202", "standard"),
        ("mida882pl (1).jpg", "MIDA-882", "standard"),
        ("1murikuri021pl.jpg", "MURIKURI-021", "standard"),
        ("ssis00001ps.jpg", "SSIS-001", "standard"),
        ("ipzz942jp-3.jpg", "IPZZ-942", "standard"),
    ];
    for (name, code, kind) in cases {
        let r = parse_code(name);
        assert_eq!(r.code, code, "{name}");
        assert_eq!(r.kind, kind, "{name}");
        assert_eq!(r.confidence, Confidence::Exact, "{name}");
    }
    // 118ABF ห้ามกลายเป็นรหัส MGS แบบมีเลขนำหน้า 118ABF-387
    assert_ne!(parse_code("118abf387pl.jpg").code, "118ABF-387");
    assert_eq!(
        parse_code("snos145pl.jpg").dmm_cid.as_deref(),
        Some("snos145")
    );
    // รหัส MGS ที่มีเลขนำหน้าจริงยังแกะแบบเดิม
    assert_eq!(parse_code("200GANA-2814.mp4").code, "200GANA-2814");
    // รูปที่ไม่ใช่ปก FANZA ไม่ถูกเดาเป็นรหัส
    assert_eq!(
        parse_code("Gemini_Generated_Image_1534361534361534.png").confidence,
        Confidence::None
    );
    assert_eq!(
        parse_code("493287966_10018336424845586_7173808950126191519_n.jpg").confidence,
        Confidence::None
    );
}

/// content id ของ FANZA แยกเป็นรหัสได้ และเทียบรหัสสองแบบว่าเรื่องเดียวกันไหม (BUGS ข้อ 370.7)
#[test]
fn split_cid_and_same_code() {
    assert_eq!(split_cid("cawb00040"), Some(("CAWB".into(), "040".into())));
    assert_eq!(split_cid("118abf387"), Some(("ABF".into(), "387".into())));
    assert_eq!(
        split_cid("h_346rebd01086"),
        Some(("REBD".into(), "1086".into()))
    );
    assert_eq!(
        split_cid("1start00608"),
        Some(("START".into(), "608".into()))
    );
    assert_eq!(split_cid("hello"), None);
    assert!(same_code("cawb00040", "CAWB-040"));
    assert!(same_code("SSIS-001", "ssis00001"));
    assert!(same_code("h_346rebd01086", "REBD-1086"));
    assert!(same_code("FC2-PPV-1234567", "fc2-ppv-1234567"));
    // ของที่ r18.dev ส่งผิดมาจริง ต้องไม่ผ่าน
    assert!(!same_code("cawb00004", "CAWB-040"));
    assert!(!same_code("fway00015", "FWAY-105"));
    assert!(!same_code("snos00024", "SNOS-240"));
    assert!(!same_code("SSIS-001", "SSNI-001"));
    // Z กับ E เป็นส่วนของรหัส ตัวท้ายอื่นคือแผ่นหรือป้าย (BUGS ข้อ 1534 รายงานตรวจรอบ 3 ข้อ 72)
    assert!(!same_code("IBW-123Z", "IBW-123"));
    assert!(!same_code("ibw00123", "IBW-123Z"));
    assert!(same_code("ibw00123z", "IBW-123Z"));
    assert!(same_code("h_286ibw00123ze", "IBW-123ZE"));
    assert!(same_code("ssis00001a", "SSIS-001"));
}

/// ชื่อไฟล์แบบที่ตัวแกะของ Javinizer (Convert-JVTitle.ps1) รับได้ แต่ของเราเคยแกะไม่ออก (BUGS ข้อ 471.4)
#[test]
fn javinizer_style_names() {
    for (name, code) in [
        ("SSIS-001A.mp4", "SSIS-001"),  // อักษรแผ่นติดท้ายเลข
        ("SSIS-001Z.mp4", "SSIS-001Z"), // Z เป็นส่วนของรหัส
        ("SSIS-001E.mp4", "SSIS-001E"), // E เป็นส่วนของรหัส
        ("t28123.mp4", "T28-123"),      // T28 ไม่มีขีด
        ("r18456.mp4", "R18-456"),
        ("SSIS-1.mp4", "SSIS-001"),     // เลขสั้นเติมศูนย์เป็น 3 หลัก
        ("SSIS-0001.mp4", "SSIS-001"),  // ศูนย์นำหน้าเกินตัดออก
        ("SSIS-001ch.mp4", "SSIS-001"), // ซับจีนติดท้ายเลข
        ("fhdssis001.mp4", "SSIS-001"), // FHD ติดหน้ารหัส
        ("FHD-SSIS001.mp4", "SSIS-001"),
        ("DMM-070807-1.mp4", "DMM-070807"), // เลข 6 หลักแบบวันที่คงเดิม
        ("heyzo_hd_1234.mp4", "HEYZO-1234"),
        ("SSIS-1234.mp4", "SSIS-1234"), // เลข 4 หลักไม่มีศูนย์นำหน้าคงเดิม
    ] {
        assert_eq!(parse_code(name).code, code, "{name}");
    }
    assert_eq!(
        parse_code("SSIS-1.mp4").dmm_cid.as_deref(),
        Some("ssis00001")
    );
    for name in ["Season-1.mkv", "EP-03.mp4", "Track-12.flac", "Scene-2.mp4"] {
        assert_eq!(
            parse_code(name).confidence,
            Confidence::None,
            "{name} ไม่ใช่รหัสหนัง"
        );
    }
}

/// ข้อ 572 วงเล็บไม่ปิด รหัสในวงเล็บ รหัสหน้า @ รหัสมีขีดก่อน Tokyo-Hot นามสกุลไฟล์ติดเลข HEYZO ตัวคั่นหลายตัว
#[test]
fn gemini_572_edge_names() {
    for (name, want) in [
        ("[FHD SSIS-001.mkv", "SSIS-001"),
        ("[SSIS-001] Title.mkv", "SSIS-001"),
        ("SSIS-001@1080p.mkv", "SSIS-001"),
        ("SSIS-001_K2026.mkv", "SSIS-001"),
        ("SSIS-001 N1080.mkv", "SSIS-001"),
        ("hhd800.com@SSIS-001.mkv", "SSIS-001"),
        ("HEYZO - HD - 1234.mp4", "HEYZO-1234"),
        ("Tokyo Hot n1234.mkv", "n1234"),
    ] {
        assert_eq!(parse_code(name).code, want, "{name}");
    }
    assert_eq!(
        parse_code("MP4-1080.mkv").confidence,
        Confidence::None,
        "นามสกุลไฟล์ติดเลขไม่ใช่รหัส"
    );
    assert_ne!(parse_code("001CD-001.mkv").kind, "mgs", "เลขแผ่นไม่ใช่รหัส MGS");
}

/// ข้อ 1396.8 ชื่อไฟล์จริง 37 แบบที่เคยอ่านไม่ได้หรืออ่านผิด ย่อเหลือแบบละชื่อ
#[test]
fn names_with_things_glued_to_the_code() {
    for (name, code) in [
        // เลขของเว็บนำหน้า รหัสจริงอยู่ต้นหรือท้ายชื่อเรื่อง
        (
            "Avgle_107608_SDDE-379-日常-学園生活_20180726_012358_2.mp4",
            "SDDE-379",
        ),
        (
            "Avgle_123881_潮吹き美少女2穴OK-初美沙希-MIGD-645_20180726_012313.mp4",
            "MIGD-645",
        ),
        (
            "Avgle_181901_「真面目そうな」VOL-1-DANDY-608_20180823_015219.mp4",
            "DANDY-608",
        ),
        (
            "Avgle_193642_奴隷-04-美顔、精子20発-TKI-083_20180726_011948.mp4",
            "TKI-083",
        ),
        // เดือนวันกับ FHD ติดรหัส
        ("1007mide472.mp4", "MIDE-472"),
        ("0826chn083.avi", "CHN-083"),
        ("1030abp383FHD.mp4", "ABP-383"),
        ("mide379FHD.mp4", "MIDE-379"),
        ("TEK-077FHD.mp4", "TEK-077"),
        ("TEK-077HD.mp4", "TEK-077"),
        // วิดีโอตัวอย่างของ FANZA
        ("1fcdss106mhb.mp4", "FCDSS-106"),
        ("apak331mhb.mp4", "APAK-331"),
        ("nnpj00580mhb.mp4", "NNPJ-580"),
        // ต้นชื่อขาด
        ("2PPV-3165262 - Watch.ts", "FC2-PPV-3165262"),
        ("ppv-2934579.mp4", "FC2-PPV-2934579"),
        // ค่ายที่เขียนไม่เหมือนใคร
        ("hey-4030-1594.wmv", "HEYDOUGA-4030-1594"),
        ("[Thz.la]heydouga4030-1642.wmv", "HEYDOUGA-4030-1642"),
        ("heydouga-4030-PPV1642.wmv", "HEYDOUGA-4030-1642"),
        ("1pondo022113_536@site.com.avi", "022113_536"),
        ("S-cute-453_Yuuna.MP4", "S-CUTE-453"),
        ("MKD-S75.avi", "MKD-S75"),
        ("(KIRARI)(MKBD-S143)KIRARI 143_1.mp4", "MKBD-S143"),
        ("[Reducing Mosaic]MURIKURI-013 Two.mp4", "MURIKURI-013"),
        // ของเดิมที่หน้าตาใกล้กัน ต้องได้เหมือนเดิม
        ("HEY-034.mp4", "HEY-034"),
        ("SCUTE-431.wmv.MP4", "SCUTE-431"),
        ("229SCUTE-1028 つぐみ(24) S-Cute H.mp4", "229SCUTE-1028"),
        ("300MIUM-567.mp4", "300MIUM-567"),
        ("SSIS-001.22.10.23.1080p.mp4", "SSIS-001"),
        ("SSIS_001.mp4", "SSIS-001"),
        ("GVG-270_2.mp4", "GVG-270"),
    ] {
        assert_eq!(parse_code(name).code, code, "{name}");
    }
}

/// ข้อ 1396.8 ไฟล์ที่ไม่มีรหัส เดิมได้รหัสมั่วแบบมั่นใจ
#[test]
fn names_without_a_code_stay_empty() {
    for name in [
        "MVI_1234.MP4",
        "IMG_0001.MOV",
        "2019_04_28_15_27_IMG_0002.MOV",
        "VID_20210611_180225_HSR_120.mp4",
        "VID_48861022_132230_323.mp4",
        "VID-20151101-WA0012 - clip.ts",
        "Record_2018-07-03-14-54-46.mp4",
        "Show.S01E01.1080p.BluRay.REMUX.VC-1.TrueHD.5.1-NOGRP.mkv",
        "Holiday Tour_2.mp4",
        "Holiday Tour_12.mp4",
        "Episode-001.mkv",
        "Studio.21.08.15.First.Last-1.mkv",
        "studio.18.01.20.first.last.title [EBBD016F].mp4",
        "meeting (2021-08-28 at 15_02 GMT-7).mp4",
    ] {
        let r = parse_code(name);
        assert_eq!(
            (r.code.as_str(), r.confidence),
            ("", Confidence::None),
            "{name}"
        );
    }
}

/// ข้อ 1396.9 S-Cute-453 ของเว็บค่ายกับ SCUTE-453 ของร้านเป็นคนละเรื่อง libredmm เคยส่งคนละคนมา
#[test]
fn scute_site_number_is_not_the_shop_number() {
    assert!(!same_code("S-CUTE-453", "SCUTE-453"));
    assert!(same_code("S-CUTE-453", "s-cute-453"));
    assert!(same_code("SCUTE-453", "scute00453"));
}

/// ข้อ 1518 ชื่อค่ายในชื่อไฟล์ของรหัสแบบวันที่ · คำยาวไม่โดนคำสั้นแย่ง คำที่บังเอิญมีในชื่ออื่นไม่นับ
#[test]
fn date_code_house_comes_from_the_file_name() {
    for (name, want) in [
        ("010123_001-1pon-1080p", Some("1Pondo")),
        ("1pondo022113_536@site.com", Some("1Pondo")),
        ("010123_001-paco", Some("pacopacomama")),
        ("pacopacomama-010123_001", Some("pacopacomama")),
        ("caribpr 010120_001", Some("CaribbeancomPR")),
        ("Caribbeancompr_010120_001", Some("CaribbeancomPR")),
        ("carib-010123-001", Some("Caribbeancom")),
        ("010123_01-10mu-720p", Some("10musume")),
        ("010123_001", None),
        ("Pacopaco Story 010123_001", None),
    ] {
        assert_eq!(super::date_house(name), want, "{name}");
    }
    // 10musume เลขท้ายสองหลัก รับเมื่อชื่อบอกค่าย หรือพิมพ์รหัสล้วน
    assert_eq!(parse_code("010123_01-10mu-720p.mp4").code, "010123_01");
    assert_eq!(parse_code("010123_01").code, "010123_01");
    assert_ne!(parse_code("holiday 010123_01 backup.mp4").code, "010123_01");
    assert_eq!(parse_code("010123_001-1pon.mp4").code, "010123_001");
}

/// คำบอกคุณภาพของไฟล์ไม่ใช่รหัสหนัง ไม่ว่าคำหน้าเป็นอะไร (BUGS ข้อ 1526)
#[test]
fn picture_quality_is_not_a_code() {
    for name in [
        "เรื่อง - S01E02 - ตอน WEBDL-1080p.mkv",
        "Movie (2020) Bluray-1080p.mkv",
        "Movie 2020 REMUX-2160p.mkv",
        "Show EP01-720p.mkv",
        "Show BD1080p.mkv",
        "Show NEWKIND-1080i.mkv",
    ] {
        assert_eq!(parse_code(name).code, "", "{name}");
    }
    assert_eq!(parse_code("SSIS-001 WEBDL-1080p.mkv").code, "SSIS-001");
    assert_eq!(parse_code("SSIS-720.mkv").code, "SSIS-720");
}
