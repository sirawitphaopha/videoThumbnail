//! แปลงหนังตัวอย่างที่มี Dolby Vision กับ HDR10+ จริงทั้งทาง แล้วให้ ffmpeg เป็นคนถอดอ่านกลับทีละเฟรม (BUGS ข้อ 1169)
use crate::app::finish::Trouble;
use std::path::{Path, PathBuf};

use dolby_vision::rpu::dovi_rpu::DoviRpu;
use dolby_vision::rpu::extension_metadata::blocks::ExtMetadataBlock;

use super::hevc::split_marked;
use super::testkit::*;
use crate::app::testkit::TempDir;
use crate::vencode::picture::Borders;
use crate::vencode::spec::{EncodeJob, EncodeResult};
use crate::vencode::testkit::{ffmpeg, job, listing, made, read, run, run_with};

fn to(src: &Path, dir: &TempDir, encoder: &str, container: &str) -> EncodeJob {
    let mut j = job(src, dir.path(), encoder, container);
    j.spec.audio.mode = "none".into();
    j
}

fn path(r: &EncodeResult) -> PathBuf {
    PathBuf::from(&r.path)
}

/// RPU ทุกเฟรมของไฟล์ H.265 อ่านด้วยเครตตรง ๆ
fn rpus_of(file: &Path) -> Vec<DoviRpu> {
    let raw = file.with_extension("raw.hevc");
    ffmpeg(
        "-i @ -map 0:V:0 -c copy -bsf:v hevc_mp4toannexb -f hevc",
        &[file],
        &raw,
    );
    let data = std::fs::read(&raw).unwrap();
    std::fs::remove_file(raw).unwrap();
    let units = split_marked(&data);
    assert!(
        units.iter().all(|n| (n[0] >> 1) & 0x3f != 63),
        "ยังมีชั้นเสริมอยู่"
    );
    units
        .iter()
        .filter(|n| (n[0] >> 1) & 0x3f == 62)
        .map(|n| DoviRpu::parse_unspec62_nalu(n).unwrap())
        .collect()
}

/// ขอบดำบน ขวา ล่าง ซ้าย ที่จดไว้
fn bars(rpu: &DoviRpu) -> [u16; 4] {
    let Some(ExtMetadataBlock::Level5(b)) = rpu.vdr_dm_data.as_ref().unwrap().get_block(5) else {
        panic!("ไม่มีขอบดำ");
    };
    let (left, right, top, bottom) = b.get_offsets();
    [top, right, bottom, left]
}

/// ทุกตัวเข้ารหัสที่บอกว่าเก็บได้ ลองจริงทั้ง MKV กับ MP4 · การ์ดจอที่เครื่องนี้ไม่มีข้ามไป
#[test]
fn every_encoder_keeps_both_kinds_on_every_frame() {
    let dir = TempDir::new("venc-dyn-all");
    let src = film(dir.path(), "ต้น", Sample::default());
    assert_eq!(seen(&src).dv, rising(DV_FROM, 48), "หนังตัวอย่างต้องถูกก่อน");
    let plain = dir.path().join("ธรรมดา.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=640x360:r=24:d=0.5 -pix_fmt yuv420p10le -c:v ffv1",
        &[],
        &plain,
    );
    let mut tried = vec![];
    for encoder in ["x265", "svt-av1", "aom", "rav1e", "hevc_nvenc", "av1_nvenc"] {
        let out = TempDir::new("venc-dyn-one");
        if encoder.contains("nvenc") {
            let trial = TempDir::new("venc-dyn-try");
            let mut j = to(&plain, &trial, encoder, "mkv");
            j.spec.video.bits = 10;
            if run(&j).is_err() {
                continue;
            }
        }
        for container in ["mkv", "mp4", "mov"] {
            if container == "mov" && encoder != "x265" {
                continue;
            }
            let (r, info) = made(&to(&src, &out, encoder, container));
            let who = format!("{encoder} {container} {:?}", r.notes);
            let got = seen(&path(&r));
            assert_eq!(got.dv, rising(DV_FROM, 48), "{who}");
            assert_eq!(got.plus, rising(PLUS_FROM, 48), "{who}");
            let want = if info.video.codec == "av1" {
                "10.1"
            } else {
                "8.1"
            };
            assert_eq!(
                (info.video.dv.as_str(), info.video.plus),
                (want, true),
                "{who}"
            );
            assert_eq!(info.video.transfer, "smpte2084", "{who}");
            assert_eq!(listing(out.path()).len(), 1, "{who} เหลือไฟล์ค้าง");
            std::fs::remove_file(&r.path).unwrap();
        }
        tried.push(encoder);
    }
    println!("ลองจริง {tried:?}");
    assert!(tried.len() >= 4, "{tried:?}");
}

#[test]
fn a_cut_takes_the_data_of_its_own_frames() {
    let dir = TempDir::new("venc-dyn-cut");
    let src = film(dir.path(), "ต้น", Sample::default());
    let out = TempDir::new("venc-dyn-cut-out");
    for encoder in ["x265", "svt-av1"] {
        let mut j = to(&src, &out, encoder, "mkv");
        j.cut = Some([0.5, 1.5]);
        let (r, _) = made(&j);
        let got = seen(&path(&r));
        assert_eq!(got.dv, rising(DV_FROM + 12, 24), "{encoder}");
        assert_eq!(got.plus, rising(PLUS_FROM + 12, 24), "{encoder}");
    }
}

/// จดขอบดำไว้ 24 บนกับล่าง ภาพ 640 × 360
#[test]
fn black_bars_are_noted_where_they_end_up() {
    let dir = TempDir::new("venc-dyn-crop");
    let sample = Sample {
        frames: 24,
        ..Sample::default()
    };
    let src = film(dir.path(), "ต้น", sample);
    let out = TempDir::new("venc-dyn-crop-out");
    let b = BARS as u32;
    for (top, bottom, short, want) in [
        (b, b, 0, [0; 4]),
        (b - 10, b, 0, [10, 0, 0, 0]),
        (0, 0, 180, [12, 0, 12, 0]),
        (0, 0, 0, [BARS, 0, BARS, 0]),
    ] {
        let mut j = to(&src, &out, "x265", "mkv");
        j.crop = Some(Borders {
            top,
            bottom,
            ..Borders::default()
        });
        j.spec.picture.short = short;
        let (r, _) = made(&j);
        let all = rpus_of(&path(&r));
        assert_eq!(all.len(), 24);
        assert!(
            all.iter().all(|x| bars(x) == want),
            "{:?} {want:?}",
            bars(&all[0])
        );
        assert_eq!(seen(&path(&r)).dv, rising(DV_FROM, 24));
    }
}

#[test]
fn a_disc_becomes_one_layer() {
    for kind in ["7mel", "7fel"] {
        let dir = TempDir::new("venc-dyn-7");
        let sample = Sample {
            dv: kind,
            frames: 24,
            ..Sample::default()
        };
        let src = film(dir.path(), "ต้น", sample);
        let info = read(&src.to_string_lossy());
        assert!(info.video.dv.starts_with("7."), "{}", info.video.dv);
        assert_eq!(info.video.el, kind[1..], "ต้องบอกได้ว่าชั้นเสริมเป็นแบบไหน");
        let out = TempDir::new("venc-dyn-7-out");
        for container in ["mkv", "mp4"] {
            let (r, info) = made(&to(&src, &out, "x265", container));
            assert_eq!(info.video.dv, "8.1", "{kind} {container}");
            assert!(!header(&path(&r)).1, "หัวไฟล์ต้องไม่บอกว่ามีชั้นเสริม");
            let all = rpus_of(&path(&r));
            assert!(all.iter().all(|x| x.dovi_profile == 8), "{kind}");
            assert_eq!(seen(&path(&r)).dv, rising(DV_FROM, 24));
        }
    }
}

/// โปรไฟล์ 5 ไม่มีภาพ HDR10 ข้างใน หัวไฟล์ต้องบอกตรง ๆ ไม่งั้นเครื่องเล่นเปิดเป็น HDR10 สีเพี้ยน
#[test]
fn dolby_only_colors_are_labelled_so() {
    let dir = TempDir::new("venc-dyn-5");
    let sample = Sample {
        dv: "5",
        plus: false,
        frames: 24,
        ..Sample::default()
    };
    let src = film(dir.path(), "ต้น", sample);
    assert_eq!(read(&src.to_string_lossy()).video.dv, "5.0");
    let out = TempDir::new("venc-dyn-5-out");
    for (encoder, container, want) in [
        ("x265", "mkv", "5.0"),
        ("x265", "mp4", "5.0"),
        ("svt-av1", "mkv", "10.0"),
    ] {
        let (r, info) = made(&to(&src, &out, encoder, container));
        let who = format!("{encoder} {container}");
        assert_eq!(info.video.dv, want, "{who}");
        assert_ne!(
            info.video.transfer, "smpte2084",
            "{who} ต้องไม่อ้างว่าเป็น HDR10"
        );
        assert_eq!(seen(&path(&r)).dv, rising(DV_FROM, 24), "{who}");
        if container == "mp4" {
            assert_eq!(header(&path(&r)).2, "dvh1");
        }
    }
}

#[test]
fn phone_clips_keep_the_hlg_base() {
    let dir = TempDir::new("venc-dyn-84");
    let sample = Sample {
        dv: "84",
        plus: false,
        frames: 24,
        ..Sample::default()
    };
    let src = film(dir.path(), "ต้น", sample);
    let out = TempDir::new("venc-dyn-84-out");
    let (r, info) = made(&to(&src, &out, "x265", "mov"));
    assert_eq!(info.video.dv, "8.4");
    assert_eq!(info.video.transfer, "arib-std-b67");
    assert_eq!(seen(&path(&r)).dv, rising(DV_FROM, 24));
}

/// เหลือครึ่งเฟรมเรต เฟรมที่เหลือต้องได้ข้อมูลของตัวเอง ทั้งสองแบบมาจากเฟรมเดียวกัน
#[test]
fn a_new_frame_rate_pairs_by_time() {
    let dir = TempDir::new("venc-dyn-fps");
    let src = film(dir.path(), "ต้น", Sample::default());
    let out = TempDir::new("venc-dyn-fps-out");
    for (rate, frames, step) in [("12", 24, 2.0), ("48", 96, 0.5), ("60", 120, 0.4)] {
        let mut j = to(&src, &out, "x265", "mkv");
        j.spec.picture.filters.fps.mode = "cfr".into();
        j.spec.picture.filters.fps.value = rate.into();
        let (r, _) = made(&j);
        let got = seen(&path(&r));
        assert!(got.frames.abs_diff(frames) <= 1, "{rate} {}", got.frames);
        for (i, (dv, plus)) in got.dv.iter().zip(&got.plus).enumerate() {
            let (dv, plus) = (dv.unwrap() - DV_FROM, plus.unwrap() - PLUS_FROM);
            assert_eq!(dv, plus, "{rate} เฟรม {i}");
            // เฟรมล่าสุดที่เวลาปัดลงช่องนี้แล้ว (AUDIT encode ข้อ 42)
            let slot = |k: &u32| (f64::from(*k) / step + 0.5).floor() as usize;
            let kept = (0..48u32).rev().find(|k| slot(k) <= i).unwrap();
            assert_eq!(dv, u64::from(kept), "{rate} เฟรม {i}");
        }
    }
}

/// ขาดนิดเดียวเติมให้แล้วบอก ขาดเยอะเหลือ HDR10 ไม่ล้มทั้งงาน
#[test]
fn holes_in_the_source_are_told() {
    let dir = TempDir::new("venc-dyn-hole");
    let out = TempDir::new("venc-dyn-hole-out");
    let small = film(
        dir.path(),
        "ขาดหนึ่ง",
        Sample {
            frames: 240,
            hole: [100, 101],
            ..Sample::default()
        },
    );
    let (r, _) = made(&to(&small, &out, "x265", "mkv"));
    let mut want = rising(DV_FROM, 240);
    want[100] = want[99];
    assert_eq!(seen(&path(&r)).dv, want);
    assert!(
        ["Dolby Vision", "HDR10+"].iter().all(|kind| {
            let told = format!("{kind} ขาดไป 1 เฟรม");
            r.notes.iter().any(|n| n.contains(&told))
        }),
        "{:?}",
        r.notes
    );

    let big = Sample {
        hole: [10, 20],
        ..Sample::default()
    };
    let (r, info) = made(&to(&film(dir.path(), "ขาดสิบ", big), &out, "x265", "mkv"));
    assert_eq!((info.video.dv.as_str(), info.video.plus), ("", false));
    assert_eq!(info.video.transfer, "smpte2084");
    assert!(
        r.notes.iter().any(|n| n.contains("ขาดหาย 10 จาก 48 เฟรม")),
        "{:?}",
        r.notes
    );

    // คลิปมือถือพื้นเป็น HLG ห้ามบอกว่าเหลือ HDR10
    let phone = Sample {
        dv: "84",
        plus: false,
        hole: [10, 20],
        ..Sample::default()
    };
    let (r, _) = made(&to(&film(dir.path(), "มือถือ", phone), &out, "x265", "mkv"));
    assert!(
        r.notes.iter().any(|n| n.contains("จึงเหลือ HLG")),
        "{:?}",
        r.notes
    );

    // ไม่มีภาพ HDR10 ให้เหลือ ต้องบอกก่อนเข้ารหัส ไม่ใช่ได้ไฟล์สีเพี้ยน
    let five = Sample {
        dv: "5",
        plus: false,
        hole: [10, 20],
        ..Sample::default()
    };
    let e = run(&to(&film(dir.path(), "ห้า", five), &out, "x265", "mkv")).unwrap_err();
    assert!(format!("{:?}", e.detail).contains("ขาดหาย 10"), "{e:?}");
}

/// เลือกให้เหลือ HDR10 ต้องไม่มีอะไรติดไป รวมถึงตัวที่ ffmpeg พาไปเอง
#[test]
fn choosing_plain_hdr10_leaves_nothing_behind() {
    let dir = TempDir::new("venc-dyn-off");
    let src = film(dir.path(), "ต้น", Sample::default());
    let out = TempDir::new("venc-dyn-off-out");
    for encoder in ["x265", "svt-av1", "aom", "vp9"] {
        let mut j = to(&src, &out, encoder, "mkv");
        j.spec.video.hdr = "hdr10".into();
        let (r, info) = made(&j);
        let got = seen(&path(&r));
        assert!(
            got.dv.iter().chain(&got.plus).all(Option::is_none),
            "{encoder} {got:?}"
        );
        assert_eq!(info.video.dv, "", "{encoder}");
        assert_eq!(info.video.transfer, "smpte2084", "{encoder}");
    }
}

/// คัดลอกภาพ ข้อมูลอยู่ครบทั้งสองกล่อง รวมกล่องที่ต้องจดโปรไฟล์ในหัวไฟล์เอง
#[test]
fn copying_the_picture_keeps_everything() {
    let dir = TempDir::new("venc-dyn-copy");
    let src = film(dir.path(), "ต้น", Sample::default());
    let out = TempDir::new("venc-dyn-copy-out");
    for container in ["mkv", "mp4"] {
        let (r, info) = made(&to(&src, &out, "copy", container));
        assert_eq!(info.video.dv, "8.1", "{container}");
        let got = seen(&path(&r));
        assert_eq!(got.dv, rising(DV_FROM, 48), "{container}");
        assert_eq!(got.plus, rising(PLUS_FROM, 48), "{container}");
    }
}

/// ตั้งขนาดไฟล์ไว้ ข้อมูลที่ใส่ทีหลังต้องไม่ทำให้เกิน
#[test]
fn a_size_limit_counts_the_data_too() {
    let dir = TempDir::new("venc-dyn-size");
    let sample = Sample {
        frames: 240,
        ..Sample::default()
    };
    let src = film(dir.path(), "ต้น", sample);
    let out = TempDir::new("venc-dyn-size-out");
    let mut j = to(&src, &out, "x265", "mkv");
    j.spec.video.rate.mode = "size".into();
    j.spec.video.rate.size_mb = 0.6;
    let (r, _) = made(&j);
    assert!(r.size <= 600_000, "{} ไบต์", r.size);
    assert_eq!(seen(&path(&r)).dv, rising(DV_FROM, 240));
}

/// กดหยุดตอนอ่านหรือตอนใส่ข้อมูล หยุดจริงและไม่เหลืออะไร
#[test]
fn stopping_midway_leaves_nothing() {
    let dir = TempDir::new("venc-dyn-stop");
    let sample = Sample {
        frames: 240,
        ..Sample::default()
    };
    let src = film(dir.path(), "ต้น", sample);
    for word in ["กำลังอ่านข้อมูลความสว่าง", "กำลังเข้ารหัสภาพ"]
    {
        let out = TempDir::new("venc-dyn-stop-out");
        let hit = std::sync::atomic::AtomicBool::new(false);
        let order = std::sync::atomic::Ordering::SeqCst;
        let e = run_with(&to(&src, &out, "x265", "mkv"), &|| hit.load(order), &|s| {
            if s.phase.contains(word) {
                hit.store(true, order);
            }
        })
        .unwrap_err();
        assert_eq!(e.kind, Trouble::Cancelled, "{word} {e:?}");
        assert!(
            listing(out.path()).is_empty(),
            "{word} {:?}",
            listing(out.path())
        );
    }
}

/// ไฟล์ที่ check-encode-dynamic-live.mjs ใช้ · สั่งผ่าน node scripts/make-test-media.mjs --only=dynamic
/// ชื่อกับจำนวนเฟรมตรงกับ scripts/make-test-media/dynamic-files.mjs
#[test]
#[ignore = "สร้างไฟล์ลงโฟลเดอร์หนังทดสอบ ไม่ใช่ข้อตรวจ"]
fn films_for_the_live_check() {
    let Some(out) = std::env::var_os("MEDIKAMMER_SAMPLES").map(PathBuf::from) else {
        return;
    };
    let dir = TempDir::new("venc-dyn-samples");
    for (name, dv, plus) in [
        ("เทส-DolbyVision-แผ่น-HDR10+", "7fel", true),
        ("เทส-DolbyVision-8.1", "81", false),
        ("เทส-DolbyVision-5", "5", false),
        ("เทส-HDR10+", "", true),
    ] {
        let sample = Sample {
            dv,
            plus,
            frames: 240,
            ..Sample::default()
        };
        let made = film(dir.path(), name, sample);
        std::fs::copy(&made, out.join(format!("{name}.mkv"))).unwrap();
    }
}

/// หนังจริงเก็บเฟรมสลับลำดับ ข้อมูลต้องตามลำดับที่ขึ้นจอ ทั้งตัวเข้ารหัสที่สลับและไม่สลับ (AUDIT encode ข้อ 98)
#[test]
fn frames_stored_out_of_order_keep_their_own_data() {
    let dir = TempDir::new("venc-dyn-b");
    let sample = Sample {
        b_frames: true,
        ..Sample::default()
    };
    let src = film(dir.path(), "ต้น", sample);
    assert_eq!(seen(&src).dv, rising(DV_FROM, 48), "หนังตัวอย่างต้องถูกก่อน");
    let out = TempDir::new("venc-dyn-b-out");
    for (encoder, container) in [("x265", "mkv"), ("x265", "mp4"), ("svt-av1", "mkv")] {
        for cut in [None, Some([0.5, 1.5])] {
            let mut j = to(&src, &out, encoder, container);
            j.cut = cut;
            let (r, _) = made(&j);
            let (from, frames) = if cut.is_some() { (12, 24) } else { (0, 48) };
            let got = seen(&path(&r));
            let who = format!("{encoder} {container} {cut:?}");
            assert_eq!(got.dv, rising(DV_FROM + from, frames), "{who}");
            assert_eq!(got.plus, rising(PLUS_FROM + from, frames), "{who}");
        }
    }
}

/// คลิปมือถือเวลาไม่เท่ากัน คงเวลาเดิมข้อมูลครบทุกเฟรม ทำเป็นเฟรมเรตคงที่ได้ข้อมูลของเฟรมที่ขึ้นจออยู่จริง (AUDIT encode ข้อ 90 98)
#[test]
fn an_uneven_film_keeps_data_with_its_picture() {
    let dir = TempDir::new("venc-dyn-vfr");
    let even = film(dir.path(), "ต้น", Sample::default());
    // ทุกสี่เฟรมมีสองเฟรมลงช่องเดียวกันกับหนึ่งช่องที่ว่าง จำนวนเฟรมที่ 24 ต่อวินาทีจึงเท่าเดิมพอดี แต่ทิ้งกับเติมทุกกลุ่ม
    let times: Vec<f64> = (0..48u32)
        .map(|i| (f64::from(i / 4 * 4) + [0.0, 0.3, 2.0, 3.2][i as usize % 4]) / 24.0)
        .collect();
    let src = with_times(&even, &times);
    assert!(read(&src.to_string_lossy()).video.vfr);
    let out = TempDir::new("venc-dyn-vfr-out");
    let (r, _) = made(&to(&src, &out, "x265", "mkv"));
    assert_eq!(seen(&path(&r)).dv, rising(DV_FROM, 48), "คงเวลาเดิม");
    let mut j = to(&src, &out, "x265", "mkv");
    j.spec.picture.filters.fps.mode = "cfr".into();
    j.spec.picture.filters.fps.value = "24".into();
    let (r, _) = made(&j);
    let got = seen(&path(&r));
    assert!(got.frames.abs_diff(48) <= 1, "{}", got.frames);
    for (i, (dv, plus)) in got.dv.iter().zip(&got.plus).enumerate() {
        let (dv, plus) = (dv.unwrap() - DV_FROM, plus.unwrap() - PLUS_FROM);
        assert_eq!(dv, plus, "เฟรม {i}");
        let slot = |t: &f64| (t * 24.0 + 0.5 + 1e-6).floor() as usize;
        let kept = times.iter().rposition(|t| slot(t) <= i).unwrap();
        assert_eq!(dv, kept as u64, "เฟรม {i}");
    }
}

/// ภาพที่ได้กลับมาเวลายืดเป็นสองเท่า จับคู่ไม่ได้ · โปรไฟล์ 5 ไม่มีภาพ HDR10 ให้เหลือ ต้องล้มตรงนั้น โปรไฟล์ 8 ไปต่อจนตัวตรวจเป็นคนไม่รับ (AUDIT encode ข้อ 98)
#[test]
fn frames_without_a_partner_never_pass() {
    let dir = TempDir::new("venc-dyn-lost");
    for (dv, kind) in [("5", Trouble::Tool), ("81", Trouble::Verify)] {
        let sample = Sample {
            dv,
            plus: false,
            ..Sample::default()
        };
        let src = film(dir.path(), dv, sample);
        let out = TempDir::new("venc-dyn-lost-out");
        let mut j = to(&src, &out, "x265", "mkv");
        j.spec.picture.filters.fps.mode = "cfr".into();
        j.spec.picture.filters.fps.value = "48".into();
        j.spec.video.extra = "-bsf:v setts=ts=TS*3:duration=DURATION*3".into();
        let p = run(&j).unwrap_err();
        assert_eq!(p.kind, kind, "{dv} {p:?}");
        assert_eq!(p.detail[0].contains("ไม่ตรงกับเฟรมไหน"), dv == "5", "{p:?}");
        assert!(listing(out.path()).is_empty());
    }
}
