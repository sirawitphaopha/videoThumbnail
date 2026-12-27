//! ผลหรือหมายเหตุที่เคยไม่ตรงกับไฟล์ที่ได้ แปลงจริงกับคลิปที่สร้างเอง (BUGS ข้อ 1267 · AUDIT encode ข้อ 62 64 68)
use std::path::{Path, PathBuf};

use super::picture::Burn;
use super::picture_kit::{Booth, exact, frame_of, pixels};
use super::spec::{AudioRule, TrackPick};
use super::testkit::{aac, ffmpeg, job, made, read};
use crate::app::testkit::TempDir;

/// ภาพ RGB ช่องแดง เขียว น้ำเงิน เทา เรียงจากซ้าย ช่องละหนึ่งในสี่
fn inks(dir: &Path, w: u32, h: u32) -> PathBuf {
    let out = dir.join(format!("สี-{w}.mkv"));
    let ink = |name: &str| format!("-f lavfi -i color={name}:s={}x{h}:r=24:d=0.5", w / 4);
    let all = ["0xFF0000", "0x00FF00", "0x0000FF", "0x808080"].map(ink);
    ffmpeg(
        &format!(
            "{} -filter_complex [0][1][2][3]hstack=4,format=gbrp -c:v ffv1",
            all.join(" ")
        ),
        &[],
        &out,
    );
    out
}

const INKS: [[u8; 3]; 4] = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [128, 128, 128]];

/// สีกลางช่องต่างจากที่ควรเป็นมากสุดเท่าไหร่
fn stray(shot: &image::RgbImage) -> u8 {
    let (w, h) = shot.dimensions();
    let far = |i: usize| {
        let seen = shot.get_pixel(w / 8 + w / 4 * i as u32, h / 2).0;
        let gaps = seen.iter().zip(INKS[i]).map(|(a, b)| a.abs_diff(b));
        gaps.max().unwrap_or(0)
    };
    (0..4).map(far).max().unwrap_or(0)
}

/// 🔴 ต้นฉบับ RGB แปลงแล้วสีต้องเท่าเดิมเมื่อเปิดตามป้ายของไฟล์ และภาพตัวอย่างต้องเหมือนกัน (AUDIT encode ข้อ 68)
#[test]
fn rgb_keeps_its_colours() {
    let dir = TempDir::new("venc-rgb");
    let booth = Booth::new();
    for (w, h, matrix) in [(1280, 720, "bt709"), (640, 360, "bt470bg")] {
        let src = inks(dir.path(), w, h);
        assert_eq!(read(&src.to_string_lossy()).video.chroma, "rgb");
        for (encoder, filters) in [("x264", "{}"), ("x265", r#"{ "chroma": 1 }"#)] {
            let mut j = job(&src, dir.path(), encoder, "mkv");
            j.spec.audio.mode = "none".into();
            j.spec.video.rate.crf = 4.0;
            j.spec.picture.filters = super::picture_kit::set(filters);
            let (r, s) = made(&j);
            assert_eq!(
                (s.video.matrix.as_str(), s.video.range.as_str()),
                (matrix, "tv"),
                "{encoder} {w}"
            );
            let off = stray(&frame_of(Path::new(&r.path), 6, dir.path()));
            assert!(off <= 6, "{encoder} {w} ต่าง {off}");
            let shot = booth.shoot(&j, 0.25);
            let off = stray(&pixels(&shot.after));
            assert!(off <= 6, "ภาพตัวอย่าง {encoder} {w} ต่าง {off}");
        }
    }
}

/// ป้ายชื่อกลุ่มที่ค้างบนจอ 140 วินาที ตัดฉากที่วินาทีที่ 100 ต้องยังอยู่ ทั้งซับที่ฝังและซับที่เก็บเป็นแทร็ก (AUDIT encode ข้อ 64)
#[test]
fn a_line_held_for_minutes_reaches_the_cut() {
    let dir = TempDir::new("venc-held");
    let ass = dir.path().join("a.ass");
    std::fs::write(
        &ass,
        "[Script Info]\nScriptType: v4.00+\nPlayResX: 160\nPlayResY: 90\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, BorderStyle, Outline, Alignment\nStyle: Default,Tahoma,20,&H00FFFFFF,1,0,7\n[Events]\nFormat: Layer, Start, End, Style, Text\nDialogue: 0,0:00:02.00,0:02:22.00,Default,{\\pos(20,20)\\p1}m 0 0 l 60 0 60 40 0 40\n",
    )
    .unwrap();
    let src = dir.path().join("ยาว.mkv");
    ffmpeg(
        "-f lavfi -i color=0x303030:s=160x90:r=12:d=150 -i @ -map 0 -map 1 -c:v libx264 -preset ultrafast -g 24 -c:s copy",
        &[&ass],
        &src,
    );
    let mut j = exact(&src, dir.path(), "{}");
    j.cut = Some([100.0, 102.0]);
    let kept = made(&j).1.subs[0].stream;
    let shown = dir.path().join("แทร็ก.srt");
    let film = made(&j).0.path;
    ffmpeg(
        &format!("-i @ -map 0:{kept} -c:s copy -f ass"),
        &[Path::new(&film)],
        &shown,
    );
    let lines = std::fs::read_to_string(&shown).unwrap();
    assert!(lines.contains("Dialogue:"), "ซับที่เก็บเป็นแทร็กหาย\n{lines}");

    j.burn = Some(Burn::Track {
        stream: read(&j.src).subs[0].stream,
    });
    let first = frame_of(Path::new(&made(&j).0.path), 0, dir.path());
    let [r, ..] = first.get_pixel(40, 40).0;
    assert!(r > 200, "ซับที่ฝังหาย จุดกลางป้ายสว่างแค่ {r}");
}

/// คัดลอกแทร็กแรก แปลงแทร็กที่สอง หมายเหตุต้องชี้แทร็กที่สองของต้นฉบับ (AUDIT encode ข้อ 62)
#[test]
fn a_silent_track_is_named_by_its_place_in_the_film() {
    let dir = TempDir::new("venc-silent");
    let src = dir.path().join("สองเสียง.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=320x180:r=24:d=2 -f lavfi -i sine=f=440:d=2:r=48000 -f lavfi -i anullsrc=r=48000:cl=stereo:d=2 \
         -map 0 -map 1 -map 2 -c:v ffv1 -c:a flac -metadata:s:a:1 language=tha",
        &[],
        &src,
    );
    let mut loud = aac(128);
    loud.loudnorm = true;
    let pick = |stream, audio| TrackPick {
        stream,
        keep: true,
        audio,
        ..TrackPick::default()
    };
    let mut j = job(&src, dir.path(), "x264", "mkv");
    j.tracks = vec![
        pick(1, None),
        pick(
            2,
            Some(AudioRule {
                mode: "convert".into(),
                spec: loud,
                ..AudioRule::default()
            }),
        ),
    ];
    let (r, s) = made(&j);
    assert_eq!(s.audio.len(), 2);
    let told = r.notes.iter().find(|n| n.contains("เงียบทั้งแทร็ก"));
    let told = told.unwrap_or_else(|| panic!("ไม่ได้บอก {:?}", r.notes));
    assert!(told.starts_with("เสียงที่ 2 ภาษาไทย"), "{told}");
}
