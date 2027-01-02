use super::super::testkit::{ALL, around, real};
use super::super::tongue::TONGUES;
use super::*;
use crate::app::testkit::TempDir;

fn lines(text: &str) -> Vec<String> {
    text.lines().map(String::from).collect()
}

/// ข้อความจริงของแต่ละตัว 24 ธ.ค. 2569
#[test]
fn every_version_text_is_understood() {
    for (text, codec, name, version) in [
        (
            "x264 0.165.3222 b35605a\n(libswscale 9.0.100)",
            "x264",
            "x264",
            "0.165.3222 b35605a",
        ),
        (
            "x264 0.165.3223+44-518da5b [Mod by Patman]",
            "x264",
            "x264 Mod by Patman",
            "0.165.3223+44-518da5b",
        ),
        (
            "x265 [info]: HEVC encoder version 4.4\nx265 [info]: build info",
            "x265",
            "x265",
            "4.4",
        ),
        (
            "x265 [info]: HEVC encoder version 4.3+22+73-1e85ca6eb [Mod by Patman]",
            "x265",
            "x265 Mod by Patman",
            "4.3+22+73-1e85ca6eb",
        ),
        ("SVT-AV1 v4.3.1 (release)", "svt-av1", "SVT-AV1", "4.3.1"),
        (
            "SVT-AV1-HDR v4.3.1-3-g5ccaa5912 (release)\nHDR Release: N/A",
            "svt-av1",
            "SVT-AV1-HDR",
            "4.3.1-3-g5ccaa5912",
        ),
        (
            "rav1e 0.8.1 (v0.8.1) (release)\nrustc 1.87.0",
            "rav1e",
            "rav1e",
            "0.8.1",
        ),
    ] {
        let want = Some((codec, name.to_string(), version.to_string()));
        assert_eq!(who(&lines(text)), want, "{text}");
    }
    for other in [
        "vvencapp version 1.15.0-dev",
        "ffmpeg version 9.1 Copyright (c) 2000-2026",
        "git version 2.51.0.windows.1",
        "",
    ] {
        assert_eq!(who(&lines(other)), None, "{other}");
    }
}

/// นับเฉพาะชื่อที่ help แนะนำ ไม่นับชื่อที่ถูกพูดถึงในคำอธิบาย ของบันทึก และที่ต้นฉบับมีอยู่แล้ว
#[test]
fn only_new_names_count_as_additions() {
    let help = "Syntax: x265 [options] infile [-o] outfile
-o/--output <filename>           Bitstream output file name
   --log-file <filename>         Save log to file
   --[no-]auto-aq                Automatically decides the AQ Mode, overrides --fake-name
   --aq-bias-strength <float>    Sets the bias to dark strength
   --[no-]sao                    Enable Sample Adaptive Offset
   --[no-]-hrd-concat            Set HRD concatenation flag
   --[no-]new-slices <integer>   Something new with a value
   --scc <integer>               Enable screen content coding
                                 --not-this one";
    let x265 = TONGUES.iter().find(|t| t.codec == "x265").unwrap();
    let (adds, switches) = added(x265, &lines(help));
    assert_eq!(adds, ["aq-bias-strength", "auto-aq", "new-slices"]);
    assert_eq!(switches, ["auto-aq"], "มีช่องให้ใส่ค่าไม่ใช่สวิตช์");
}

/// ตัวจริงทุกตัวในเครื่อง · ต้นฉบับต้องไม่มีค่าเพิ่ม ไม่งั้นขึ้นป้าย mod ผิดตัว
#[test]
fn the_real_encoders_are_recognised() {
    for (codec, path, name, adds) in ALL {
        let Some(path) = real(path) else { continue };
        let who = around(&|| false, |cx| identify(&path, cx)).unwrap();
        assert_eq!((who.codec, who.name.as_str()), (codec, name));
        assert!(
            who.version.starts_with(|c: char| c.is_ascii_digit()),
            "{who:?}"
        );
        assert_eq!(who.modded, !adds.is_empty(), "{who:?}");
        if adds.is_empty() {
            assert!(who.adds.is_empty(), "{name} {:?}", who.adds);
        }
        for a in adds {
            assert!(who.adds.iter().any(|x| x == a), "{name} ไม่มี {a} {who:?}");
        }
    }
}

/// ไฟล์ที่ไม่ใช่ตัวเข้ารหัสบอกตรง ๆ · ตัวที่มีหน้าต่างต้องไม่ถูกรันเลย ไม่งั้น Notepad เด้งขึ้นจอผู้ใช้
#[test]
fn other_programs_are_turned_away() {
    let dir = TempDir::new("venc-probe");
    let text = dir.path().join("ข้อความ.exe");
    std::fs::write(&text, "MZ สั้นเกินไป").unwrap();
    let short = dir.path().join("x265.txt");
    std::fs::copy("C:/Windows/System32/where.exe", &short).unwrap();
    let why = |path: &str| match around(&|| false, |cx| identify(path.as_ref(), cx)) {
        Err(No::Why(why)) => why,
        other => panic!("{other:?}"),
    };
    assert!(why("C:/Windows/System32/notepad.exe").contains("มีหน้าต่าง"));
    assert!(why("C:/Windows/System32/where.exe").contains("ไม่ใช่ตัวเข้ารหัสที่โปรแกรมรู้จัก"));
    for bad in [&text, &short] {
        assert!(why(&bad.to_string_lossy()).contains("ไม่ใช่ไฟล์โปรแกรม"));
    }
    assert!(why("D:/ไม่มี/x265.exe").contains("หาไฟล์ x265.exe ไม่เจอ"));
    if let Some(vvenc) = real("vvenc/vvencapp.exe") {
        assert_eq!(why(&vvenc.to_string_lossy()), NO_H266);
    }
}

/// ค้างแล้วหยุดเองพร้อมบอก · ผู้ใช้กดยกเลิกไม่ใช่ว่าใช้ไม่ได้
#[test]
fn a_silent_program_does_not_hold_the_page() {
    let Some(path) = real("_built/x265.exe") else {
        return;
    };
    let late = around(&|| false, |cx| ask(&path, "--version", cx, Duration::ZERO));
    assert!(
        matches!(&late, Err(No::Why(why)) if why.contains("x265.exe ไม่ตอบภายใน")),
        "{late:?}"
    );
    let stopped = around(&|| true, |cx| ask(&path, "--version", cx, PATIENCE));
    assert_eq!(stopped, Err(No::Stopped));
}

/// ชี้ผิดไฟล์ไปเจอโปรแกรมที่พิมพ์ไม่หยุด เลิกเองเมื่อครบจำนวนบรรทัด แรมไม่โตไปเรื่อย ๆ
/// รอได้นานกว่าของจริง เครื่องที่รันเทสทั้งชุดอยู่ cmd พิมพ์ห้าพันบรรทัดไม่ทันหนึ่งนาที (BUGS ข้อ 1535)
#[test]
fn a_program_that_never_stops_talking_is_refused() {
    let cmd = std::path::PathBuf::from(std::env::var("ComSpec").unwrap());
    let endless = "/c,for,/l,%i,in,(0,0,1),do,@echo,x265";
    let made = around(&|| false, |cx| ask(&cmd, endless, cx, PATIENCE * 10));
    assert!(
        matches!(&made, Err(No::Why(why)) if why.contains("พิมพ์ข้อความไม่หยุด")),
        "{made:?}"
    );
}

#[test]
fn a_program_that_never_opened_says_what_is_missing() {
    let why = |code: u32| never_started("x265.exe", code as i32);
    assert!(why(0xC000_0135).unwrap().contains("ขาดไฟล์ dll"));
    assert!(why(0xC000_0139).unwrap().contains("คนละรุ่น"));
    assert!(why(0xC000_001D).unwrap().contains("ซีพียู"));
    assert_eq!(why(1), None, "help ของ x265 จบด้วยรหัส 1");
}
