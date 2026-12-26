use super::*;
use crate::vencode::source::SourceInfo;
use crate::vencode::spec::EncodeJob;
use crate::vencode::testkit::{job, paper};

fn movie(dv: &str, plus: bool) -> SourceInfo {
    let mut s = paper();
    let v = &mut s.video;
    v.codec = if dv.starts_with("10") { "av1" } else { "hevc" }.into();
    v.pix_fmt = "yuv420p10le".into();
    v.bits = 10;
    v.dv = dv.into();
    v.plus = plus;
    v.hdr = if dv.is_empty() { "hdr10plus" } else { "dv" }.into();
    if !own_colors(dv) {
        v.transfer = "smpte2084".into();
        v.primaries = "bt2020".into();
        v.matrix = "bt2020nc".into();
    }
    s
}

fn to(encoder: &str, container: &str) -> EncodeJob {
    let nowhere = std::path::Path::new("D:\\x");
    job(nowhere, nowhere, encoder, container)
}

fn told(j: &EncodeJob, s: &SourceInfo) -> Vec<(String, Fate, String)> {
    rows(&VideoJob::new(j, s).unwrap())
        .into_iter()
        .map(|r| (r.name, r.fate, r.why))
        .collect()
}

fn fate(j: &EncodeJob, s: &SourceInfo) -> Fate {
    told(j, s)[0].1
}

/// ที่บอกบนจอกับที่ทำจริงต้องเป็นเรื่องเดียวกันเสมอ
fn agree(j: &EncodeJob, s: &SourceInfo) {
    let v = VideoJob::new(j, s).unwrap();
    let want = wanted(&v);
    for r in rows(&v) {
        let kept = r.fate != Fate::Drop;
        let done = if r.kind == "dv" {
            want.dv.is_some()
        } else {
            want.plus
        };
        assert_eq!(kept, done, "{r:?} {want:?}");
        assert!(kept || !r.why.is_empty(), "ไม่เก็บต้องบอกเหตุผล {r:?}");
    }
}

#[test]
fn each_profile_ends_up_where_players_expect_it() {
    for (dv, encoder, profile, compat, convert) in [
        ("8.1", "x265", 8, 1, false),
        ("8.4", "x265", 8, 4, false),
        ("5.0", "x265", 5, 0, false),
        ("7.6", "x265", 8, 1, true),
        ("8.1", "svt-av1", 10, 1, false),
        ("5.0", "svt-av1", 10, 0, false),
        ("10.0", "x265", 5, 0, false),
        ("10.1", "aom", 10, 1, false),
        ("10.4", "hevc_nvenc", 8, 4, false),
    ] {
        let (j, s) = (to(encoder, "mkv"), movie(dv, false));
        let got = wanted(&VideoJob::new(&j, &s).unwrap()).dv;
        let want = Dovi {
            profile,
            compat,
            convert,
        };
        assert_eq!(got, Some(want), "{dv} {encoder}");
        agree(&j, &s);
    }
    // แบบที่ยังไม่รู้จักบอกตรง ๆ
    for dv in ["4.2", "8.2", "9.2"] {
        let (j, s) = (to("x265", "mkv"), movie(dv, false));
        assert!(told(&j, &s)[0].2.contains(dv), "{dv}");
        agree(&j, &s);
    }
}

#[test]
fn a_disc_says_what_is_lost() {
    let mut s = movie("7.6", true);
    for (el, name, word) in [
        ("fel", "Dolby Vision 7 FEL", "12 บิต"),
        ("mel", "Dolby Vision 7 MEL", "ไม่เสียอะไร"),
        ("", "Dolby Vision 7", "ชั้นเสริมถูกตัดออก"),
    ] {
        s.video.el = el.into();
        let all = told(&to("x265", "mkv"), &s);
        assert_eq!((all[0].0.as_str(), all[0].1), (name, Fate::Convert81));
        assert!(
            all[0].2.contains("8.1") && all[0].2.contains(word),
            "{all:?}"
        );
        assert_eq!(all[1], ("HDR10+".into(), Fate::Keep, String::new()));
    }
}

#[test]
fn every_reason_to_drop_is_said_before_starting() {
    let s = movie("8.1", true);
    let with = |change: fn(&mut EncodeJob)| {
        let mut j = to("x265", "mkv");
        change(&mut j);
        j
    };
    for (word, j) in [
        ("ภาพธรรมดา", with(|j| j.spec.video.hdr = "sdr".into())),
        ("เหลือ HDR10", with(|j| j.spec.video.hdr = "hdr10".into())),
        ("ปรับสี", with(|j| j.spec.picture.filters.color.gamma = 5.0)),
        (
            "ปรับสี",
            with(|j| j.spec.picture.filters.lut = "D:\\a.cube".into()),
        ),
        (
            "ป้ายสี",
            with(|j| j.spec.video.color.transfer = "bt709".into()),
        ),
        ("หมุน", with(|j| j.spec.picture.filters.rotate = 90)),
        ("หมุน", with(|j| j.spec.picture.aspect = "9:16".into())),
        ("H.265 หรือ AV1", to("vvenc", "mkv")),
        ("วิดีโอล้วน", to("x265", "raw")),
    ] {
        for (name, fate, why) in told(&j, &s) {
            assert_eq!(fate, Fate::Drop, "{word} {name}");
            assert!(why.contains(word), "{word} {name} {why}");
        }
        agree(&j, &s);
    }
}

/// Dolby Vision ต้องการมากกว่า HDR10+ · อย่างหนึ่งทิ้งอีกอย่างยังเก็บได้
#[test]
fn the_two_kinds_are_decided_apart() {
    let s = movie("8.1", true);
    let all = told(&to("x265", "ts"), &s);
    assert_eq!((all[0].1, all[1].1), (Fate::Drop, Fate::Keep), "{all:?}");
    assert!(all[0].2.contains("MKV หรือ MP4"));
    agree(&to("x265", "ts"), &s);
}

/// ตัดขอบ ย่อ ลดนอยส์ เปลี่ยนเฟรมเรต ยังเก็บได้
#[test]
fn ordinary_changes_keep_it() {
    let s = movie("8.1", true);
    let mut j = to("x265", "mkv");
    j.spec.picture.short = 720;
    j.spec.picture.filters.noise.kind = "hqdn3d".into();
    j.spec.picture.filters.deband = 2;
    j.spec.picture.filters.fps.mode = "cfr".into();
    j.spec.picture.filters.fps.value = "24000/1001".into();
    j.crop = Some(crate::vencode::picture::Borders {
        top: 132,
        bottom: 132,
        ..Default::default()
    });
    assert_eq!(fate(&j, &s), Fate::Keep);
    agree(&j, &s);
}

/// โปรไฟล์ 5 เก็บสีเฉพาะของ Dolby วาดอะไรทับแล้วสีเพี้ยน
#[test]
fn nothing_may_be_drawn_on_dolby_colors() {
    let mut j = to("x265", "mkv");
    j.spec.picture.filters.text = Some(crate::vencode::picture::TextMark::default());
    assert_eq!(fate(&j, &movie("5.0", false)), Fate::Drop);
    assert_eq!(fate(&j, &movie("8.1", false)), Fate::Keep);
    let plain = told(&to("x265", "mkv"), &movie("5.0", false));
    assert!(plain[0].1 == Fate::Keep && plain[0].2.contains("สีเพี้ยน"));
}

#[test]
fn copying_and_ordinary_movies_need_nothing() {
    let v = movie("7.6", true);
    let j = to("copy", "mkv");
    let all = told(&j, &v);
    assert!(all.iter().all(|r| r.1 == Fate::Keep), "{all:?}");
    assert_eq!(wanted(&VideoJob::new(&j, &v).unwrap()), Wanted::default());
    assert!(told(&to("x265", "mkv"), &paper()).is_empty());
}

/// โปรไฟล์ที่ถอดธรรมดาแล้วสีเพี้ยนมีสองตัว บอกชื่อตามที่คนเรียก (AUDIT encode ข้อ 45)
#[test]
fn only_two_profiles_come_out_with_odd_colors() {
    for dv in ["", "7.6", "8.1", "8.4", "10.1", "10.4"] {
        assert_eq!(odd_colors(dv), None, "{dv}");
    }
    assert!(odd_colors("5.0").unwrap().contains("Profile 5 "));
    assert!(odd_colors("10.0").unwrap().contains("Profile 10.0 "));
}
