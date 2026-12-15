//! เทสชื่อไฟล์ชนกันในรอบเดียว การย้ายไฟล์ย้อนกลับ การอ่านท่อของเครื่องมือ และค่าขอบ (BUGS ข้อ 601.9.1)
//! ที่มา docs/review/REVIEW-media-extract.md
use super::tests::{Temp, names_in, sha, tools};
use super::*;

fn item(kind: &str, nth: usize, ext: &str) -> Item {
    Item {
        kind: kind.into(),
        nth,
        ext: ext.into(),
        lang: Some("th".into()),
        name: None,
        of: None,
    }
}

/// หนังสั้นที่มีเสียงไทย AC-3 สองแทร็กเนื้อต่างกัน
fn two_thai_tracks(d: &Path) -> PathBuf {
    let f = d.join("สองเสียง.mkv");
    let mut a: Vec<OsString> = [
        "-v",
        "error",
        "-threads",
        "2",
        "-f",
        "lavfi",
        "-i",
        "sine=440:d=1",
    ]
    .map(Into::into)
    .to_vec();
    a.extend(
        [
            "-f",
            "lavfi",
            "-i",
            "sine=880:d=1",
            "-map",
            "0",
            "-map",
            "1",
            "-c:a",
            "ac3",
        ]
        .map(Into::into),
    );
    a.extend(
        [
            "-metadata:s:a:0",
            "language=tha",
            "-metadata:s:a:1",
            "language=tha",
        ]
        .map(Into::into),
    );
    a.push(f.clone().into());
    let o = crate::app::tools::run_tool(&tools(), "ffmpeg", a).unwrap();
    assert!(o.status.success(), "{}", String::from_utf8_lossy(&o.stderr));
    f
}

/// ตั้งชื่อแบบเดียวกับ extract_start ด้วยรูปแบบที่ไม่มี {Number}
fn plan(dir: &Path, policy: &str, taken: &mut Taken) -> Vec<Pending> {
    let mut v = vec![];
    for (i, nth) in [1, 2].into_iter().enumerate() {
        let it = item("audio", nth, "ac3");
        let name = out_name_with("หนัง", &it, "{Filename}.{Type}.{Language}", None, None);
        let Pick::Use { target, .. } = pick_name(dir.join(name), false, policy, taken) else {
            panic!("ต้องได้ชื่อ");
        };
        taken.reserve(&target, false);
        v.push(Pending {
            i,
            it,
            target,
            vobsub: false,
        });
    }
    v
}

/// บั๊กเดิม สองแทร็กได้ชื่อเดียวกัน mkvextract ตอบรหัส 2 ไม่ได้ไฟล์เลยทั้งกลุ่ม
#[test]
fn same_name_tracks_in_one_run_both_come_out() {
    let d = Temp::new("ชั้นหนัง-แยกชื่อซ้ำ");
    let src = two_thai_tracks(&d);
    let out = d.join("ออก");
    std::fs::create_dir_all(&out).unwrap();
    let j = mkv_json(&tools(), &src).unwrap();
    let group = plan(&out, "ask", &mut Taken::default());
    assert_eq!(group[0].target, out.join("หนัง.Audio.th.ac3"));
    assert_eq!(group[1].target, out.join("หนัง.Audio.th 2.ac3"));
    let m = place_many(&tools(), &src, Some(&j), &group, &|_| {}, &|| false)
        .unwrap()
        .unwrap();
    assert!(m.move_err.is_none() && m.done.len() == 2);
    assert_eq!(names_in(&out), ["หนัง.Audio.th 2.ac3", "หนัง.Audio.th.ac3"]);
    // ไฟล์ละแทร็กจริง ตรงกับที่แยกทีละชิ้น
    for p in &group {
        let alone = d.join(format!("เดี่ยว{}.ac3", p.i));
        extract_one(&tools(), &src, &p.it, &alone, &|_| {}, &|| false).unwrap();
        assert_eq!(sha(&alone), sha(&p.target), "แทร็กที่ {}", p.it.nth);
    }
    assert_ne!(sha(&group[0].target), sha(&group[1].target));
}

/// ใช้ผล mkvmerge -J ที่ส่งมา ไม่อ่านไฟล์ซ้ำ · ส่งผลที่สลับเลขแทร็ก ต้องได้ไฟล์สลับกัน
#[test]
fn group_uses_the_identify_result_it_was_given() {
    let d = Temp::new("ชั้นหนัง-แยกผลเดิม");
    let src = two_thai_tracks(&d);
    let run = |sub: &str, j: Option<&Value>| {
        let out = d.join(sub);
        std::fs::create_dir_all(&out).unwrap();
        let g = plan(&out, "ask", &mut Taken::default());
        assert!(
            place_many(&tools(), &src, j, &g, &|_| {}, &|| false)
                .unwrap()
                .is_some()
        );
        g.iter().map(|p| sha(&p.target)).collect::<Vec<_>>()
    };
    let mut swapped = mkv_json(&tools(), &src).unwrap();
    swapped["tracks"].as_array_mut().unwrap().reverse();
    let (fresh, given) = (run("อ่านเอง", None), run("ส่งมา", Some(&swapped)));
    assert_eq!(given, fresh.into_iter().rev().collect::<Vec<_>>());
}

#[test]
fn pick_name_follows_disk_then_this_run() {
    let d = Temp::new("ชั้นหนัง-เลือกชื่อ");
    let t = d.join("ก.AC3");
    let mut taken = Taken::default();
    let used = |target: PathBuf, renamed| Pick::Use { target, renamed };
    assert_eq!(
        pick_name(t.clone(), false, "ask", &taken),
        used(t.clone(), false)
    );
    taken.reserve(&t, false);
    // Windows ไม่แยกตัวเล็กตัวใหญ่
    assert_eq!(
        pick_name(d.join("ก.ac3"), false, "ask", &taken),
        used(d.join("ก 2.ac3"), true)
    );
    taken.reserve(&d.join("ก 2.ac3"), false);
    assert_eq!(
        pick_name(t.clone(), false, "ask", &taken),
        used(d.join("ก 3.AC3"), true)
    );
    // มีไฟล์บนดิสก์ ผู้ใช้เป็นคนเลือก
    std::fs::write(&t, "ของเดิม").unwrap();
    assert_eq!(
        pick_name(t.clone(), false, "ask", &taken),
        Pick::Conflict(t.clone())
    );
    assert_eq!(pick_name(t.clone(), false, "skip", &taken), Pick::Skip);
    // เลือกต่อท้ายเลขให้สองแทร็กพร้อมกัน ต้องได้คนละเลข
    assert_eq!(
        pick_name(t.clone(), false, "number", &taken),
        used(d.join("ก 3.AC3"), false)
    );
    // VobSub จองทั้ง .idx กับ .sub
    let mut v = Taken::default();
    v.reserve(&d.join("ข.sub"), true);
    assert_eq!(
        pick_name(d.join("ข.idx"), false, "ask", &v),
        used(d.join("ข 2.idx"), true)
    );
}

/// ย้ายไฟล์ที่สองไม่ได้ ลบไฟล์แรกที่ย้ายไปแล้วกับไฟล์ชั่วคราว ไฟล์ของเดิมไม่ถูกแตะ
#[test]
fn move_made_rolls_back_a_half_pair() {
    let d = Temp::new("ชั้นหนัง-ย้ายครึ่งคู่");
    let target = d.join("ก.sub");
    let made = vobsub_outputs(&partial_of(&target, true));
    for m in &made {
        std::fs::write(m, "ใหม่").unwrap();
    }
    std::fs::write(&target, "ของเดิม").unwrap();
    assert!(move_made(&made, &target).is_err());
    assert_eq!(names_in(&d), ["ก.sub"]);
    assert_eq!(std::fs::read_to_string(&target).unwrap(), "ของเดิม");
}

/// ข้อความเพี้ยนกลางทาง บรรทัดหลังจากนั้นยังมาครบ · บรรทัดท้ายไม่มีตัวขึ้นบรรทัดใหม่ก็ได้
#[test]
fn pipe_lines_survive_broken_text() {
    let mut got = vec![];
    each_line(
        &b"first\r\n\xff\xfe bad\n#GUI#progress 12%\nlast"[..],
        |l| got.push(l.to_string()),
    );
    assert_eq!(
        got,
        ["first", "\u{FFFD}\u{FFFD} bad", "#GUI#progress 12%", "last"]
    );
}

#[test]
fn titles_never_recurse() {
    let ts = |of: Option<&str>| {
        title_of(&Item {
            of: of.map(String::from),
            ..item("timestamps", 2, "txt")
        })
    };
    assert_eq!(ts(Some("audio")), "เวลาของแต่ละเฟรม Audio #2");
    assert_eq!(ts(None), "เวลาของแต่ละเฟรม Video");
    assert_eq!(ts(Some("timestamps")), "เวลาของแต่ละเฟรม ");
    assert_eq!(title_of(&item("text", 3, "srt")), "Text #3");
}

/// ลำดับเริ่มที่ 1 · 0 ต้องบอกว่าไม่เจอ ไม่ล้ม
#[test]
fn track_zero_is_not_found() {
    let d = Temp::new("ชั้นหนัง-แทร็กศูนย์");
    let src = two_thai_tracks(&d);
    let mp4 = d.join("เสียง.mp4");
    let o = crate::app::tools::run_tool(
        &tools(),
        "ffmpeg",
        [
            OsStr::new("-v"),
            OsStr::new("error"),
            OsStr::new("-i"),
            src.as_os_str(),
            OsStr::new("-c"),
            OsStr::new("copy"),
            mp4.as_os_str(),
        ],
    );
    assert!(o.unwrap().status.success());
    let mut att = item("attachment", 0, "ttf");
    att.name = Some("a.ttf".into());
    for (file, it) in [
        (&src, item("audio", 0, "ac3")),
        (&src, att),
        (&mp4, item("audio", 0, "ac3")),
    ] {
        let e = extract_one(&tools(), file, &it, &d.join("x"), &|_| {}, &|| false)
            .err()
            .unwrap();
        assert!(e.why.contains("ไม่เจอ"), "{} {e:?}", it.kind);
    }
    let j = mkv_json(&tools(), &src).unwrap();
    assert!(find_track(&j, "audio", 2).is_some() && find_track(&j, "audio", 3).is_none());
    assert!(
        find_track(&j, "menu", 1).is_none(),
        "ชนิดที่ไม่ใช่แทร็กไม่ถูกนับเป็นซับ"
    );
}

/// แท็กบอกขนาดเพี้ยนเป็นเลขใหญ่สุด ต้องต้องการที่ว่างมากสุด ไม่วนกลับเป็นเลขน้อย
#[test]
fn absurd_sizes_do_not_wrap() {
    assert_eq!(need_space("audio", 0, Some(u64::MAX)), u64::MAX);
    assert_eq!(need_space("text", u64::MAX, None), 256 << 20);
    assert_eq!(need_space("audio", u64::MAX, None), u64::MAX / 4);
}

#[test]
fn attachment_fallback_extension_is_clean() {
    let att = |ext: &str| safe_att_name(&item("attachment", 3, ext));
    assert_eq!(att("ttf"), "attachment3.ttf");
    assert_eq!(att(r"..\x/y:z"), "attachment3.xyz");
    assert_eq!(att("\\/"), "attachment3.bin");
}
