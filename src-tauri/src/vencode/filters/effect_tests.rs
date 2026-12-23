//! ผลของตัวกรองที่แก้สี ความคม นอยส์ และการเข้าออกจอดำ วัดจากจุดภาพจริง (BUGS ข้อ 1074)
use std::path::Path;

use super::real_tests::{Film, render, render_with, shot};
use super::{Borders, NNEDI_WEIGHTS, planar};
use crate::app::testkit::tools;

#[test]
fn colour_controls_push_the_right_way() {
    let source = "color=0x6080A0:s=64x48:r=24:d=0.1";
    let look = |json: &str| render(source, &shot(json, (64, 48))).mean(0);
    let base = look("{}");
    let light = |c: [f64; 3]| c.iter().sum::<f64>();
    let spread = |c: [f64; 3]| c[2] - c[0];
    let color = |k: &str, v: &str| look(&format!(r#"{{ "color": {{ "{k}": {v} }} }}"#));
    assert!(light(color("brightness", "30")) > light(base) + 60.0);
    assert!(light(color("brightness", "-30")) < light(base) - 60.0);
    assert!(
        light(color("gamma", "40")) > light(base) + 20.0,
        "แกมมาบวกคือสว่างขึ้น"
    );
    assert!(spread(color("saturation", "60")) > spread(base) + 15.0);
    assert!(
        spread(color("saturation", "-100")).abs() < 3.0
            && spread(color("gray", "true")).abs() < 3.0
    );
    let (warm, cool) = (color("temperature", "60"), color("temperature", "-60"));
    assert!(
        warm[0] > base[0] + 5.0 && warm[2] < base[2] - 5.0,
        "อุ่นคือแดงขึ้นน้ำเงินลง {warm:?}"
    );
    assert!(cool[2] > base[2] && cool[0] < base[0] - 5.0, "{cool:?}");
    let mids = color("mids", "[40, 0, 0]");
    assert!(
        mids[0] > base[0] + 10.0 && (mids[2] - base[2]).abs() < 4.0,
        "{mids:?}"
    );
    // แต่ละส่วนมีผลกับช่วงของตัวเอง ดำกับขาวไม่ถูกส่วนอื่นลาก
    let push = |tint: &str, part: &str| {
        let source = format!("color={tint}:s=64x48:r=24:d=0.1");
        let was = render(&source, &shot("{}", (64, 48))).mean(0)[0];
        let set = format!(r#"{{ "color": {{ "{part}": [50, 0, 0] }} }}"#);
        render(&source, &shot(&set, (64, 48))).mean(0)[0] - was
    };
    assert!(push("0x101010", "shadows") > 15.0 && push("0x101010", "highs").abs() < 3.0);
    assert!(push("0xC0C0C0", "highs") > 10.0 && push("0xC0C0C0", "shadows") < 5.0);
    assert!(push("black", "mids").abs() < 2.0 && push("gray", "mids") > 15.0);
    // คอนทราสต์ดันออกจากเทากลาง
    let dark = render(
        "color=0x303030:s=64x48:r=24:d=0.1",
        &shot(r#"{ "color": { "contrast": 50 } }"#, (64, 48)),
    );
    assert!(dark.light(0) < 30.0, "{}", dark.light(0));
}

/// ผ่าน RGB ไปกลับโดยแทบไม่ปรับ ภาพต้องแทบไม่เปลี่ยน และสี 4:2:0 ต้องไม่เบลอ
#[test]
fn the_rgb_round_trip_is_nearly_free() {
    let source = "testsrc2=s=320x180:r=24:d=0.1";
    let was = render(source, &shot("{}", (320, 180)));
    let now = render(
        source,
        &shot(r#"{ "color": { "shadows": [0.0001, 0, 0] } }"#, (320, 180)),
    );
    let off: Vec<i32> = was
        .data
        .iter()
        .zip(&now.data)
        .map(|(a, b)| (i32::from(*a) - i32::from(*b)).abs())
        .collect();
    let mean = off.iter().sum::<i32>() as f64 / off.len() as f64;
    assert!(mean < 0.6, "เฉลี่ยต่าง {mean}");
}

/// ดำสนิทที่เฟรมแรกกับเฟรมสุดท้าย กลางเรื่องไม่ถูกแตะ
#[test]
fn fades_start_and_end_in_black() {
    let mut s = shot(r#"{ "fadeIn": 0.5, "fadeOut": 0.5 }"#, (64, 48));
    s.clock.secs = 2.0;
    let film = render("color=0xC0C0C0:s=64x48:r=24:d=2", &s);
    assert_eq!(film.len(), 48);
    assert_eq!((film.light(0), film.light(47)), (0.0, 0.0));
    let plain = render("color=0xC0C0C0:s=64x48:r=24:d=0.1", &shot("{}", (64, 48))).light(0);
    assert!(
        (film.light(24) - plain).abs() < 1.0,
        "{} {plain}",
        film.light(24)
    );
    let up: Vec<f64> = (0..12).map(|i| film.light(i)).collect();
    assert!(
        up.windows(2).all(|w| w[0] <= w[1]) && up[6] > 60.0 && up[6] < 130.0,
        "{up:?}"
    );
}

/// ความต่างของจุดข้างกันเฉลี่ย มากคือคมหรือมีนอยส์
fn roughness(film: &Film, frame: usize) -> f64 {
    let mut sum = 0;
    for y in 0..film.h {
        for x in 1..film.w {
            sum += (film.px(frame, x, y)[1] - film.px(frame, x - 1, y)[1]).abs();
        }
    }
    f64::from(sum) / (film.w * film.h) as f64
}

#[test]
fn denoising_smooths_and_sharpening_does_the_opposite() {
    let noisy = "color=gray:s=160x96:r=24:d=0.5,noise=alls=8:allf=t:all_seed=5";
    let run = |src: &str, json: &str| roughness(&render(src, &shot(json, (160, 96))), 6);
    let was = run(noisy, "{}");
    for kind in ["hqdn3d", "nlmeans", "bm3d"] {
        let of = |n: u8| {
            run(
                noisy,
                &format!(r#"{{ "noise": {{ "kind": "{kind}", "level": {n} }} }}"#),
            )
        };
        let (soft, hard) = (of(1), of(5));
        assert!(
            hard < was * 0.6 && soft <= was && hard < soft,
            "{kind} {was} {soft} {hard}"
        );
    }
    let detail = "testsrc2=s=160x96:r=24:d=0.5,gblur=1";
    let was = run(detail, "{}");
    for kind in ["unsharp", "cas"] {
        let of = |n: u8| {
            run(
                detail,
                &format!(r#"{{ "sharpen": {{ "kind": "{kind}", "level": {n} }} }}"#),
            )
        };
        assert!(of(1) > was && of(5) > of(1), "{kind}");
    }
}

/// ไล่สีหยาบที่เป็นขั้นสี่ระดับ เกลี่ยแล้วขั้นต้องเล็กลง · รอยต่อบล็อกทุกแปดจุดต้องจางลงแม้ตัดขอบไปแล้ว
#[test]
fn banding_and_blocks_fade_away() {
    // ขั้นบันไดกว้าง 20 จุด ต่างกันขั้นละ 3
    let steps = "nullsrc=s=160x96:r=24:d=0.1,format=gray,geq=lum='90+3*floor(X/20)'";
    let biggest = |json: &str| {
        let film = render(steps, &shot(json, (160, 96)));
        (1..160)
            .map(|x| (film.px(0, x, 48)[1] - film.px(0, x - 1, 48)[1]).abs())
            .max()
            .unwrap()
    };
    assert!(biggest(r#"{ "deband": 4 }"#) < biggest("{}"));
    let blocks = "nullsrc=s=160x96:r=24:d=0.1,format=gray,geq=lum='120+6*mod(floor(X/8),2)'";
    let mut s = shot(r#"{ "deblock": 4 }"#, (160, 96));
    s.crop = Some(Borders {
        left: 6,
        ..Borders::default()
    });
    let seam = |film: &Film| (film.px(0, 18, 48)[1] - film.px(0, 17, 48)[1]).abs();
    let soft = seam(&render(blocks, &s));
    s.spec.filters.deblock = 0;
    let hard = seam(&render(blocks, &s));
    assert!(soft < hard, "ขอบบล็อกยังอยู่ {hard} เป็น {soft}");
}

/// ไฟล์น้ำหนักของ nnedi มากับเครื่องมือ หรือยังอยู่ใน vendor ก่อนแตกเครื่องมือ
fn nnedi_home() -> std::path::PathBuf {
    let vendor = Path::new(env!("CARGO_MANIFEST_DIR")).join("../vendor/nnedi3");
    let homes = [tools(), vendor];
    let found = homes.into_iter().find(|d| d.join(NNEDI_WEIGHTS).is_file());
    found.expect("ไม่มีไฟล์น้ำหนัก nnedi รัน scripts/fetch-tools.ps1 ก่อน")
}

/// แก้สลับเส้นสองเท่าแล้วเฟรมเดินหน้าตามลำดับเดิม ทั้งครึ่งบนมาก่อนและครึ่งล่างมาก่อน ทุกตัวแก้ ทั้ง 8 และ 10 บิต
/// ถือลำดับผิดแล้วภาพเดินหน้าถอยหลังสลับกันทุกเฟรม จำนวนเฟรมยังถูก ตัวตรวจผลจึงจับไม่ได้
#[test]
fn doubled_frames_stay_in_order() {
    let film = "testsrc2=s=320x180:r=60:d=0.5,gblur=1.2";
    let truth = render(film, &shot("{}", (320, 180)));
    let home = nnedi_home();
    for (how, field, order) in [
        ("interleave_top", "tff", "tt"),
        ("interleave_bottom", "bff", "bb"),
    ] {
        for deint in ["bwdif", "yadif", "nnedi"] {
            for bits in [8, 10] {
                let set = format!(r#"{{ "scan": "deint", "deint": "{deint}", "double": true }}"#);
                let mut s = shot(&set, (320, 180));
                s.src.field_order = order.into();
                s.src.bits = bits;
                s.src.pix_fmt = planar(bits, "420");
                let made = render_with(
                    &format!("{film},tinterlace={how},setfield={field}"),
                    &s,
                    &home,
                );
                assert_eq!(made.len(), truth.len(), "{deint} {field} {bits}");
                for i in 1..made.len() - 1 {
                    let off = |j: usize| far(&made, i, &truth, j);
                    assert!(
                        off(i) < off(i - 1) && off(i) < off(i + 1),
                        "{deint} {field} {bits} เฟรม {i}"
                    );
                }
            }
        }
    }
}

/// ต่างกันรวมกี่ระดับ ระหว่างเฟรม i ของเรื่องหนึ่งกับเฟรม j ของอีกเรื่อง
fn far(a: &Film, i: usize, b: &Film, j: usize) -> u64 {
    let size = a.w * a.h * 3;
    let (a, b) = (&a.data[i * size..][..size], &b.data[j * size..][..size]);
    a.iter()
        .zip(b)
        .map(|(x, y)| u64::from(x.abs_diff(*y)))
        .sum()
}

/// ภาพกะพริบสว่างมืดสลับเฟรม ต้องนิ่งขึ้น
#[test]
fn flicker_settles() {
    let source = "color=gray:s=64x48:r=24:d=1,format=gray,geq=lum='120+30*mod(N,2)'";
    let swing = |json: &str| {
        let film = render(source, &shot(json, (64, 48)));
        (film.light(12) - film.light(13)).abs()
    };
    let (was, now) = (swing("{}"), swing(r#"{ "deflicker": true }"#));
    assert!(was > 25.0 && now < was * 0.4, "{was} {now}");
}
