//! ไล่ทุกชุดตั้งต้นกับไฟล์เทสหนึ่งนาที และการ์ดจอของเครื่องที่รัน (BUGS ข้อ 1068)
//! ใช้เวลาหลายสิบนาที จึงติด ignore ไว้ สั่งเองด้วย `cargo test --lib full_presets -- --ignored --nocapture`
//! VENC_ONLY=คำในชื่อ เลือกบางชุด ผลของชุดอื่นในตารางเดิมยังอยู่ · VENC_SECONDS=n ใช้แค่ n วินาทีแรก ตารางแยกไฟล์
//! VENC_MISSING=1 ทำเฉพาะชุดที่ยังไม่มีผลหรือเคยตก · รันพร้อมกันหลายหน้าต่างได้ แต่ละตัวมีโฟลเดอร์ผลของตัวเอง
use std::collections::HashMap;
use std::path::{Path, PathBuf};

use super::presets::{self, Preset};
use super::testkit::*;
use crate::app::testkit::{TempDir, tools};

const RATE: f64 = 24.0;

fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("..")
}

/// การ์ดจอของเครื่องนี้ทำตัวนี้ได้ไหม ลองเข้ารหัสจริงหนึ่งวินาที · ไม่ได้คืนเหตุผล
fn card_refuses(encoder: &str, bits: u8) -> Option<String> {
    let dir = TempDir::new("venc-card");
    let src = clip(dir.path(), "ลอง.mkv", "yuv420p");
    let mut j = job(&src, dir.path(), encoder, "mkv");
    j.spec.video.bits = bits;
    run(&j).err().map(|p| p.detail[0].clone())
}

/// ภาพขาวดำของแถบเลขเฟรม แถวเดียวต่อเฟรม 12 จุด กลางช่องละจุด
/// ชุดแนวตั้งตัดกลางเต็มความสูงแล้วย่อ ตำแหน่งจึงคิดจากความสูงเทียบ 1080 รอบกลางภาพ
fn frame_numbers(file: &Path) -> Vec<Option<u32>> {
    let v = read(&file.to_string_lossy()).video;
    let k = f64::from(v.height) / 1080.0;
    let (w, x) = (384.0 * k, f64::from(v.width) / 2.0 - 192.0 * k);
    // ตัดขอบช่องออก เหลือแถบกลางช่องแล้วย่อเหลือ 12 จุด
    let vf = format!(
        "crop={w:.0}:{:.0}:{x:.0}:{:.0},scale=12:1:flags=area,format=gray",
        (16.0 * k).max(2.0),
        40.0 * k
    );
    let args = [
        "-v",
        "error",
        "-i",
        &file.to_string_lossy(),
        "-map",
        "0:V:0",
        "-vf",
        &vf,
        "-f",
        "rawvideo",
        "-fps_mode",
        "passthrough",
        "-",
    ];
    let out = crate::app::tools::run_tool_timeout(
        &tools(),
        "ffmpeg",
        args,
        std::time::Duration::from_secs(900),
    )
    .unwrap();
    out.stdout
        .as_chunks::<12>()
        .0
        .iter()
        .map(number_in)
        .collect()
}

/// ขาวคือ 1 ช่อง 0 ถึง 10 เป็นเลขเริ่มจากบิตต่ำสุด ช่อง 11 ทำให้จำนวนช่องขาวเป็นเลขคี่
fn number_in(row: &[u8; 12]) -> Option<u32> {
    let on = |i: usize| u32::from(row[i] > 127);
    let white: u32 = (0..12).map(on).sum();
    (white % 2 == 1).then(|| (0..11).map(|i| on(i) << i).sum())
}

#[test]
fn the_number_strip_is_read_low_bit_first() {
    let row = |bits: &[usize]| -> [u8; 12] {
        std::array::from_fn(|i| if bits.contains(&i) { 235 } else { 16 })
    };
    assert_eq!(number_in(&row(&[0, 3, 11])), Some(9));
    assert_eq!(number_in(&row(&[11])), Some(0));
    assert_eq!(number_in(&row(&[1])), Some(2));
    assert_eq!(number_in(&row(&[1, 2])), None, "จำนวนช่องขาวเป็นเลขคู่ คืออ่านผิด");
}

/// ทุกชุดได้เฟรมครบ เลขบนภาพเรียงไม่ขาดไม่ซ้ำ
#[test]
#[ignore = "ใช้ไฟล์เทสหนึ่งนาทีและเวลาหลายสิบนาที สั่งเอง"]
fn full_presets() {
    let src = root().join("test-media/สร้าง/encode/เทส-1นาที-24fps.mkv");
    assert!(
        src.exists(),
        "ยังไม่มีไฟล์เทส {} สร้างด้วย scripts/make-test-media.mjs",
        src.display()
    );
    let only = std::env::var("VENC_ONLY").unwrap_or_default();
    let secs: Option<f64> = std::env::var("VENC_SECONDS")
        .ok()
        .and_then(|s| s.parse().ok());
    let missing = std::env::var("VENC_MISSING").is_ok();
    let out = root().join(format!(
        "test-media/ผลเทส/encode-คืนนี้/ลองชุดตั้งต้น-{}",
        std::process::id()
    ));
    std::fs::create_dir_all(&out).unwrap();
    let print = hash(&src);
    let report = Report::open(secs);
    let mut bad = vec![];
    for p in presets::all().unwrap() {
        if !only.is_empty() && !format!("{} {} {}", p.group, p.name, p.id).contains(&only) {
            continue;
        }
        if missing && report.has(&p) {
            continue;
        }
        let t0 = std::time::Instant::now();
        let line = one(&p, &src, &out, secs);
        let took = t0.elapsed().as_secs_f64();
        let (frames, size, result) = match line {
            Ok((frames, size)) => (
                frames.to_string(),
                format!("{:.1} MB", size as f64 / 1e6),
                "ผ่าน".to_string(),
            ),
            Err(Trouble::Skip(why)) => ("—".into(), "—".into(), format!("ข้าม {why}")),
            Err(Trouble::Bad(why)) => {
                bad.push(format!("{} {} {why}", p.group, p.name));
                ("—".into(), "—".into(), format!("🔴 {why}"))
            }
        };
        println!(
            "{} {} {frames} {size} {took:.1} วินาที {result}",
            p.group, p.name
        );
        report.add(&p, &format!("{frames} | {size} | {took:.1} | {result}"));
        assert!(
            listing(&out).is_empty(),
            "{} เหลือไฟล์ {:?}",
            p.name,
            listing(&out)
        );
    }
    std::fs::remove_dir(&out).unwrap();
    assert_eq!(hash(&src), print, "ไฟล์เทสต้องไม่ถูกแตะ");
    assert!(bad.is_empty(), "ไม่ผ่าน {} ชุด\n{}", bad.len(), bad.join("\n"));
}

/// ตารางผล เขียนทุกชุด ปิดเครื่องกลางทางแล้วยังมีผลที่ทำไป
struct Report {
    path: PathBuf,
    secs: Option<f64>,
}

impl Report {
    fn open(secs: Option<f64>) -> Self {
        let part = secs.map_or(String::new(), |s| format!("-{s}วิ"));
        let path = root().join(format!("test-media/ผลเทส/encode-คืนนี้/1.1-ชุดตั้งต้น{part}.md"));
        Self { path, secs }
    }

    /// กลุ่มกับชื่อชุด คู่กับส่วนที่เหลือของแถว · อ่านใหม่ทุกครั้ง ตัวที่รันพร้อมกันเขียนไฟล์เดียวกัน
    fn rows(&self) -> HashMap<String, String> {
        std::fs::read_to_string(&self.path)
            .unwrap_or_default()
            .lines()
            .filter_map(|l| {
                let mut cells = l.strip_prefix("| ")?.strip_suffix(" |")?.splitn(3, " | ");
                let (group, name) = (cells.next()?, cells.next()?);
                Some((format!("{group} | {name}"), cells.next()?.to_string()))
            })
            .collect()
    }

    fn has(&self, p: &Preset) -> bool {
        self.rows()
            .get(&format!("{} | {}", p.group, p.name))
            .is_some_and(|row| !row.contains("🔴"))
    }

    fn add(&self, p: &Preset, rest: &str) {
        let mut rows = self.rows();
        rows.insert(format!("{} | {}", p.group, p.name), rest.into());
        let part = self.secs.map_or(
            "เต็ม 1 นาที 1,440 เฟรม".to_string(),
            |s| format!("{s} วินาทีแรก"),
        );
        let table: String = presets::all()
            .unwrap()
            .iter()
            .filter_map(|p| {
                let key = format!("{} | {}", p.group, p.name);
                rows.get(&key).map(|rest| format!("| {key} | {rest} |\n"))
            })
            .collect();
        let text = format!(
            "# ผลไล่ชุดตั้งต้นทุกชุด (BUGS ข้อ 1068)\n\n\
             > สร้างจากเทส full_presets ใน src-tauri/src/vencode/full_tests.rs · ไฟล์เทส-1นาที-24fps.mkv ใช้ {part}\n\
             > ผ่านคือ เฟรมครบ เลขเฟรมบนภาพเรียงไม่ขาดไม่ซ้ำ และตัวตรวจในงานผ่านทุกข้อ\n\n\
             | กลุ่ม | ชุด | เฟรม | ขนาด | วินาที | ผล |\n|---|---|---|---|---|---|\n{table}"
        );
        std::fs::write(&self.path, text).unwrap();
    }
}

enum Trouble {
    Skip(String),
    Bad(String),
}

fn one(p: &Preset, src: &Path, out: &Path, secs: Option<f64>) -> Result<(u64, u64), Trouble> {
    let codec = super::codecs::find(&p.spec.video.encoder).unwrap();
    if !codec.hardware.is_empty()
        && let Some(why) = card_refuses(codec.id, p.spec.video.bits)
    {
        return Err(Trouble::Skip(format!("เครื่องนี้ใช้ไม่ได้ {why}")));
    }
    let mut j = job(src, out, codec.id, "mkv");
    j.spec = p.spec.clone();
    j.name = p.id.clone();
    j.cut = secs.map(|s| [0.0, s]);
    let want = secs.map_or(1440, |s| (s * RATE).round() as u64);
    let r = run(&j).map_err(|e| Trouble::Bad(format!("{} {}", e.title, e.detail.join(" "))))?;
    let file = PathBuf::from(&r.path);
    let numbers = frame_numbers(&file);
    std::fs::remove_file(&file).unwrap();
    if r.frames != want || numbers.len() as u64 != want {
        return Err(Trouble::Bad(format!("ได้ {} เฟรม ควรได้ {want}", r.frames)));
    }
    let wrong = numbers
        .iter()
        .enumerate()
        .find(|(i, n)| **n != Some(*i as u32));
    if let Some((i, n)) = wrong {
        return Err(Trouble::Bad(format!("เฟรมที่ {i} อ่านเลขได้ {n:?}")));
    }
    Ok((r.frames, r.size))
}

/// การ์ดจอทุกตัวในตาราง ตัวที่เครื่องนี้ไม่มีต้องล้มพร้อมเหตุผล ไม่ใช่ได้ไฟล์เปล่า
#[test]
fn cards_either_work_or_say_why() {
    let mut worked = 0;
    for c in super::codecs::table()
        .codecs
        .iter()
        .filter(|c| !c.hardware.is_empty())
    {
        for bits in c.bits {
            match card_refuses(c.id, *bits) {
                None => {
                    worked += 1;
                    println!("{} {bits} บิต ใช้ได้", c.label);
                }
                Some(why) => {
                    println!("ข้าม {} {bits} บิต {why}", c.label);
                    assert!(why.contains("การ์ดจอ"), "{} บอกเหตุผิด {why}", c.id);
                }
            }
        }
    }
    println!("การ์ดจอใช้ได้ {worked} แบบ");
}
