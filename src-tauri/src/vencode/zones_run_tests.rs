//! เข้ารหัสจริงแล้วอ่าน QP รายเฟรมจาก log ของตัวเข้ารหัส ช่วงเวลาต้องเริ่มและจบตรงเฟรมที่ภาพเปลี่ยน (BUGS ข้อ 1075)
//! หนังลองเป็นภาพมืดที่สว่างขึ้นเฉพาะช่วงหนึ่ง ตั้งช่วงเวลาตามเวลาของฉากนั้น เฟรมที่ถูกล็อก QP ต้องเป็นเฟรมที่สว่างพอดีทุกเฟรม
use std::path::{Path, PathBuf};

use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::{run_tool_timeout, tool_command, tool_succeeded};
use crate::vencode::args::Pass;
use crate::vencode::picture_kit::{ffv1, set, telecined, with_ctx};
use crate::vencode::scratch::Scratch;
use crate::vencode::spec::EncodeJob;
use crate::vencode::testkit::{PATIENCE, ffmpeg, try_all};
use crate::vencode::{setup, source};

/// QP ที่ล็อก สูงกว่าที่ crf 20 เลือกเองมาก
const LOCKED: f64 = 45.0;

/// ฟิล์ม 23.976 สว่างตั้งแต่เฟรม from ถึงก่อนเฟรม to
fn film(dir: &Path, name: &str, frames: u32, [from, to]: [u32; 2]) -> PathBuf {
    let picture = format!(
        "testsrc2=s=320x180:r=24000/1001,trim=end_frame={frames},geq=lum='lum(X,Y)/8+if(gte(N,{from})*lt(N,{to}),180,40)'"
    );
    ffv1(dir, name, &picture)
}

/// เฟรมที่สว่างในไฟล์
fn lit_frames(file: &Path) -> Vec<u64> {
    let args = "-v error -i @ -vf format=yuv420p,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=- -f null -";
    let words = args.split(' ').map(|w| {
        if w == "@" {
            file.to_string_lossy().into()
        } else {
            w.to_string()
        }
    });
    let out = run_tool_timeout(&tools(), "ffmpeg", words, PATIENCE).unwrap();
    let text = String::from_utf8_lossy(&out.stdout).to_string();
    let levels = text
        .lines()
        .filter_map(|l| l.split_once("YAVG=")?.1.parse::<f64>().ok());
    levels
        .enumerate()
        .filter(|(_, y)| *y > 120.0)
        .map(|(n, _)| n as u64)
        .collect()
}

/// ผลของการเข้ารหัสแบบเดียวกับงานจริง
struct Made {
    file: PathBuf,
    /// เฟรมที่ QP ถูกล็อก
    locked: Vec<u64>,
    /// x265 ไม่บอก QP ของเฟรมที่ทุกบล็อกเหมือนเฟรมก่อน
    unsaid: Vec<u64>,
}

fn encode(j: &EncodeJob, dir: &TempDir) -> Made {
    let src = source::read(&tools(), Path::new(&j.src)).unwrap();
    let mut v = VideoJob::new(j, &src).unwrap();
    let out = dir.path().join(format!(
        "{}-{}.mkv",
        v.codec.id,
        crate::cover::poster_image::unique()
    ));
    let logs = TempDir::new("venc-zone-log");
    with_ctx(dir, &|| false, |cx| {
        let scratch = Scratch::new(dir.path(), "zones", dir.path()).unwrap();
        setup::ready(&mut v, j, cx, &scratch, j.cut)
            .unwrap_or_else(|p| panic!("{} {:?}", p.title, p.detail));
    });
    let args = v.args(Pass::Single, 0, &out.to_string_lossy());
    // เงื่อนไขเดียวที่ต่างจากงานจริงคือให้ตัวเข้ารหัสเล่า QP ของทุกเฟรม
    let args = args.into_iter().map(|a| match a.as_str() {
        "level+info" => "level+debug".into(),
        _ if a.contains("zones=") && v.codec.id == "x265" => a + ":csv=q.csv:csv-log-level=1",
        _ => a,
    });
    let made = tool_command(&tools(), "ffmpeg", args)
        .current_dir(logs.path())
        .output()
        .unwrap();
    let told = String::from_utf8_lossy(&made.stderr).to_string();
    assert!(tool_succeeded("ffmpeg", &made.status), "{told}");
    let each: Vec<(u64, f64)> = if v.codec.id == "x265" {
        let csv = std::fs::read_to_string(logs.path().join("q.csv")).unwrap();
        csv.lines().filter_map(csv_row).collect()
    } else {
        told.lines().filter_map(log_row).collect()
    };
    let limit = LOCKED + v.qp_shift() - 0.5;
    let pick = |wanted: &dyn Fn(f64) -> bool| {
        let mut all: Vec<u64> = each
            .iter()
            .filter(|(_, q)| wanted(*q))
            .map(|(n, _)| *n)
            .collect();
        all.sort_unstable();
        all
    };
    let made = Made {
        file: out,
        locked: pick(&|q| q > limit),
        unsaid: pick(&f64::is_nan),
    };
    assert!(
        each.len() > made.locked.len(),
        "ไม่ได้อ่าน QP ของทุกเฟรม\n{told}"
    );
    made
}

/// frame=  24 QP=45.00 NAL=2 Slice:P Poc:48
fn log_row(line: &str) -> Option<(u64, f64)> {
    let (_, rest) = line.split_once("frame=")?;
    let (number, rest) = rest.split_once(" QP=")?;
    Some((
        number.trim().parse().ok()?,
        rest.split(' ').next()?.parse().ok()?,
    ))
}

/// คอลัมน์ที่สี่คือลำดับที่แสดง ที่ห้าคือ QP
fn csv_row(line: &str) -> Option<(u64, f64)> {
    let mut cells = line.split(',').skip(3).map(str::trim);
    Some((cells.next()?.parse().ok()?, cells.next()?.parse().ok()?))
}

struct Case {
    name: &'static str,
    src: PathBuf,
    /// เวลาของฉากสว่างในต้นฉบับ
    lit: [f64; 2],
    cut: Option<[f64; 2]>,
    filters: &'static str,
    /// จำนวนเฟรมสว่างที่ควรได้
    want: usize,
}

const FILM_FPS: f64 = 24_000.0 / 1001.0;

fn job(case: &Case, encoder: &str, bits: u8) -> EncodeJob {
    let mut j = EncodeJob {
        src: case.src.to_string_lossy().into(),
        cut: case.cut,
        zones: vec![Zone {
            from: case.lit[0],
            to: case.lit[1],
            mode: "qp".into(),
            value: LOCKED,
        }],
        ..EncodeJob::default()
    };
    let v = &mut j.spec.video;
    v.encoder = encoder.into();
    v.bits = bits;
    // ไม่มีเฟรม B กับตัวที่ขยับ QP รายบล็อก QP ของแต่ละเฟรมจึงเป็นของเฟรมนั้นเอง
    let tree = if encoder == "x264" {
        "mbtree"
    } else {
        "cutree"
    };
    for (name, value) in [
        ("preset", "ultrafast"),
        ("bframes", "0"),
        ("aq-mode", "0"),
        (tree, "0"),
    ] {
        v.params.insert(name.into(), value.into());
    }
    j.spec.picture.filters = set(case.filters);
    j
}

#[test]
fn quality_changes_exactly_where_the_picture_does() {
    let dir = TempDir::new("venc-zones");
    let d = dir.path();
    let at = |frame: u32| f64::from(frame) / FILM_FPS;
    let plain = film(d, "film.mkv", 48, [14, 31]);
    let tele = telecined(d, &plain, "top", "tff");
    // เฟรมขาดกลางเรื่องแบบไฟล์อัดทีวี ก่อนถึงฉากสว่าง
    let gap = d.join("gap.mkv");
    ffmpeg(
        "-i @ -vf select=not(between(n\\,4\\,9)) -fps_mode passthrough -c:v ffv1 -g 24",
        &[&plain],
        &gap,
    );
    // ตั้งแต่เฟรมที่ 16 ทุกเฟรมห่างเท่าครึ่ง
    let uneven = d.join("vfr.mkv");
    ffmpeg(
        "-i @ -vf setpts=if(lt(N\\,16)\\,N\\,16+(N-16)*1.5)/FRAME_RATE/TB -fps_mode passthrough -enc_time_base 1/1000 -c:v ffv1 -g 24",
        &[&plain],
        &uneven,
    );
    let lit = [at(14), at(31)];
    let case = |name, src: &Path, cut, filters, want| Case {
        name,
        src: src.into(),
        lit,
        cut,
        filters,
        want,
    };
    let cases = [
        case("ทั้งเรื่อง", &plain, None, "{}", 17),
        case("ตัดช่วงตรงเฟรม", &plain, Some([at(6), at(40)]), "{}", 17),
        case(
            "ตัดช่วงกลางเฟรม",
            &plain,
            Some([at(6) + 0.02, at(24)]),
            "{}",
            10,
        ),
        case("คืนฟิล์ม", &tele, None, r#"{ "scan": "ivtc" }"#, 17),
        case(
            "คืนฟิล์มกับตัดช่วง",
            &tele,
            Some([at(8), at(40)]),
            r#"{ "scan": "ivtc" }"#,
            17,
        ),
        case("เฟรมขาดกลางเรื่อง", &gap, None, "{}", 17),
        Case {
            lit: [at(14), 38.5 / FILM_FPS],
            ..case("เฟรมเรตแปรผัน", &uneven, None, "{}", 17)
        },
        case(
            "ทำเป็น 30 เฟรม",
            &plain,
            None,
            r#"{ "fps": { "mode": "cfr", "value": "30" } }"#,
            21,
        ),
    ];
    let mut all = vec![];
    for case in &cases {
        all.push((case, "x264", 8));
        all.push((case, "x265", 8));
    }
    all.push((&cases[0], "x264", 10));
    let bad = try_all(&all, |(case, encoder, bits)| {
        let made = encode(&job(case, encoder, *bits), &dir);
        let lit = lit_frames(&made.file);
        let said: Vec<u64> = lit
            .iter()
            .copied()
            .filter(|n| !made.unsaid.contains(n))
            .collect();
        if lit.len().abs_diff(case.want) > 1 || said != made.locked || said.len() * 2 < lit.len() {
            let (locked, unsaid) = (made.locked, made.unsaid);
            return Err(format!(
                "{} {encoder} {bits} บิต\n  สว่าง {lit:?}\n  ล็อก {locked:?}\n  ไม่บอก {unsaid:?}",
                case.name
            ));
        }
        Ok(())
    });
    assert!(bad.is_empty(), "{}", bad.join("\n"));
}
