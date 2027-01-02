//! เทสของ vidplay.rs · แยกออกจากท้ายไฟล์ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 ขั้น 11) เนื้อเทสไม่เปลี่ยน
use super::*;

#[test]
fn play_args_seek_and_size() {
    // 12.3456785 ในเลขฐานสองเก็บได้ต่ำกว่าเล็กน้อย ปัดได้ .345678 จึงใช้ค่าที่ปัดชัดเจน
    let s = play_args(Path::new("tools"), "D:\\หนัง\\a.mkv", 12.3456789, 541).join(" ");
    assert!(s.contains("-ss 12.345679 "), "{s}");
    assert!(s.contains("scale=-2:540"), "ความสูงเป็นเลขคู่ {s}");
    assert!(
        s.contains("-fps_mode passthrough"),
        "ทุกเฟรมตามไฟล์ ไม่เพิ่มไม่ทิ้ง {s}"
    );
    assert!(
        play_args(Path::new("tools"), "a.mkv", -5.0, 9999)
            .join(" ")
            .contains("-ss 0.000000 ")
    );
    assert!(
        play_args(Path::new("tools"), "a.mkv", 0.0, 9999)
            .join(" ")
            .contains("scale=-2:1080")
    );
}

#[test]
fn take_jpegs_keeps_partial_image() {
    // ภาพเล็กสองภาพ ภาพที่สองยังมาไม่ครบ
    let img: Vec<u8> = vec![0xFF, 0xD8, 0xFF, 0xDA, 0x00, 0x02, 0x11, 0x22, 0xFF, 0xD9];
    let mut b = img.clone();
    b.extend_from_slice(&img[..5]);
    let (v, used) = take_jpegs(&b);
    assert_eq!(v.len(), 1);
    assert_eq!(used, img.len());
}

/// กดเล่นแล้วภาพต้องเหมือนตอนหยุด หนัง HDR แปลงแสง DVD แก้สัดส่วน (BUGS ข้อ 1526)
#[test]
fn playing_looks_like_the_still() {
    let plain = ColorInfo {
        matrix: "bt709".into(),
        ..ColorInfo::default()
    };
    assert_eq!(play_filter(&plain, 540), frames_filter(&plain, 540));
    let hdr = ColorInfo {
        hdr: true,
        ..plain.clone()
    };
    let filter = play_filter(&hdr, 540);
    assert!(
        filter.contains("tonemap") && filter.contains("gt(sar,1)"),
        "{filter}"
    );
    assert!(!filter.ends_with(',') && !filter.contains(",,"), "{filter}");
    let (shrink, light) = (filter.find("scale=-2:540"), filter.find("zscale"));
    assert!(shrink < light, "ย่อก่อนแปลงแสง {filter}");
    // คำสั่งที่เล่นจริงอ่านสีจากไฟล์หนังเอง
    let tools = Path::new(env!("CARGO_MANIFEST_DIR")).join("tools");
    let t = crate::app::testkit::TempDir::new("play-hdr");
    let film = t.path().join("a.mkv");
    let line = "-v error -f lavfi -i testsrc=s=64x36:d=1 -c:v ffv1 -vf \
                format=yuv420p10le,setparams=color_trc=smpte2084:color_primaries=bt2020:colorspace=bt2020nc";
    let args = line
        .split_whitespace()
        .map(std::ffi::OsStr::new)
        .chain([film.as_os_str()]);
    let made = crate::app::tools::run_tool(&tools, "ffmpeg", args).unwrap();
    assert!(made.status.success(), "{made:?}");
    let args = play_args(&tools, &film.to_string_lossy(), 0.0, 540).join(" ");
    assert!(args.contains("tonemap"), "{args}");
}
