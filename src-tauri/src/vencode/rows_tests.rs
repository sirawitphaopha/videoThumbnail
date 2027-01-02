//! ไล่ทุกแถวของตารางตัวเข้ารหัสด้วยการแปลงจริง (AUDIT encode ข้อ 111) · อยู่ในเทสลึก สั่งเองด้วย
//! `cargo test --lib vencode::rows_tests -- --ignored --nocapture --test-threads 1` · VENC_ONLY=คำในชื่อแถว เลือกบางแถว
//! ผลทุกแถวลงไฟล์ใน test-media/ผลเทส/encode-ทุกแถว ทีละแถว ปิดเครื่องกลางทางแล้วยังมีผลที่ทำไป
use crate::app::finish::Trouble;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Instant;

use super::args::VideoJob;
use super::codecs::{Codec, table};
use super::spec::EncodeJob;
use super::testkit::*;
use super::{gpu, presets, segment::room};
use crate::app::testkit::{TempDir, tools};

/// ตารางผลหนึ่งไฟล์
struct Sheet(Mutex<std::fs::File>);

impl Sheet {
    fn new(name: &str, head: &str) -> Self {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../test-media/ผลเทส/encode-ทุกแถว");
        std::fs::create_dir_all(&dir).unwrap();
        let mut file = std::fs::File::create(dir.join(name)).unwrap();
        let line = "|---".repeat(head.matches('|').count() - 1);
        writeln!(file, "{head}\n{line}|").unwrap();
        Self(Mutex::new(file))
    }

    fn row(&self, cells: &[&str]) {
        let line = format!("| {} |", cells.join(" | "));
        println!("{line}");
        writeln!(self.0.lock().unwrap(), "{line}").unwrap();
    }
}

fn wanted(name: &str) -> bool {
    let only = std::env::var("VENC_ONLY").unwrap_or_default();
    only.is_empty() || name.contains(&only)
}

/// ตัวที่เครื่องนี้ใช้ได้ ไม่นับคัดลอกภาพซึ่งมีเทสของตัวเอง
fn codecs() -> Vec<&'static Codec> {
    let cards = gpu::probe(&tools(), &|| false);
    let ready = |c: &&Codec| {
        let card = cards.iter().find(|s| s.id == c.id);
        !c.is_copy() && (c.hardware.is_empty() || card.is_some_and(|s| s.ok))
    };
    table().codecs.iter().filter(ready).collect()
}

fn with_rate(mut j: EncodeJob, c: &Codec) -> EncodeJob {
    (j.spec.video.rate.mode, j.spec.video.rate.crf) = rate_mode(c.id);
    j
}

/// ทุกตัวเข้ารหัส ทุกกล่อง ทุกแบบต้นฉบับที่เจอในโลกจริง ช่วงสองวินาทีกลางเรื่อง
/// เริ่มไม่ได้ต้องเป็นเพราะค่าใช้ด้วยกันไม่ได้และบอกก่อนเริ่ม เริ่มแล้วต้องจบและครบ
#[test]
#[ignore = "แปลงจริงหลายร้อยแถว สั่งเอง"]
fn every_encoder_box_and_kind_of_film() {
    let films = super::world_tests::films();
    assert!(
        !films.is_empty(),
        "สร้างต้นฉบับก่อน make-test-media.mjs --only=world"
    );
    let mut rows: Vec<(&Codec, &str, &PathBuf, String)> = vec![];
    for c in codecs() {
        let raw = (!c.raw_ext.is_empty()).then_some("raw");
        for container in c.containers.iter().copied().chain(raw) {
            for film in &films {
                let film_name = film.file_stem().unwrap_or_default().to_string_lossy();
                let name = format!("{} {container} {film_name}", c.id);
                if wanted(&name) {
                    rows.push((c, container, film, name));
                }
            }
        }
    }
    let sheet = Sheet::new("ตัวเข้ารหัส-กล่อง-ต้นฉบับ.md", "| แถว | วินาที | ผล |");
    let bad = try_all(&rows, |(c, container, film, name)| {
        let out = TempDir::new("venc-row");
        let mut j = with_rate(job(film, out.path(), c.id, container), c);
        j.cut = Some([3.3, 5.3]);
        if *container != "mkv" {
            // เสียงกับซับของต้นฉบับบางเรื่องใส่กล่องนี้ไม่ได้ มีเทสของตัวเอง
            j.spec.audio.mode = "none".into();
            j.spec.subs = false;
        }
        let began = Instant::now();
        let said = one(&j, c);
        let secs = format!("{:.1}", began.elapsed().as_secs_f64());
        sheet.row(&[name, &secs, said.as_ref().map_or_else(|e| e, |ok| ok)]);
        said.map(drop).map_err(|e| format!("{name} {e}"))
    });
    assert!(
        bad.is_empty(),
        "{} จาก {} แถว\n{}",
        bad.len(),
        rows.len(),
        bad.join("\n")
    );
}

fn one(j: &EncodeJob, c: &Codec) -> Result<String, String> {
    let r = match run(j) {
        Ok(r) => r,
        Err(p) if p.kind == Trouble::Settings => {
            return Ok(format!("ไม่เริ่ม {}", p.detail.join(" ")));
        }
        // การ์ดบางรุ่นทำ 10 บิตไม่ได้ทั้งที่ทำ 8 บิตได้
        Err(p) if !c.hardware.is_empty() && p.detail[0].contains("การ์ดจอ") => {
            return Ok(format!("การ์ดทำไม่ได้ {}", p.detail[0]));
        }
        // ภาพนิ่งกับตัวที่ทิ้งเฟรมนิ่ง ไม่ผ่านถูกแล้ว แต่ต้องบอกว่าเพราะอะไร
        Err(p) if c.ways.drops_still && p.detail.iter().any(|d| d.contains("ภาพนิ่ง")) =>
        {
            return Ok(format!("บอกเหตุ {}", p.detail.join(" ")));
        }
        Err(p) => return Err(format!("🔴 {} {}", p.title, p.detail.join(" "))),
    };
    let info = read(&r.path).video;
    let odd = ["เสีย", "ขาด", "ไม่ครบ", "เลื่อน"];
    let told = r.notes.iter().find(|n| odd.iter().any(|w| n.contains(w)));
    if let Some(note) = told {
        return Err(format!("🔴 {note}"));
    }
    if r.damaged || r.lacks() || r.frames < 30 || info.codec != c.codec {
        return Err(format!("🔴 {} เฟรม {} {:?}", r.frames, info.codec, r.proof));
    }
    Ok(format!("ผ่าน {} เฟรม {}", r.frames, info.pix_fmt))
}

/// ภาพมีเกรนกับของขยับ บีบง่ายเกินไปแล้วแรมกับเวลาไม่เหมือนหนัง
fn film(dir: &Path, (height, bits, frames): (u32, u8, u32), hdr: bool) -> PathBuf {
    let out = dir.join(format!("{height}-{bits}-{hdr}.mkv"));
    let width = height * 16 / 9;
    let pix = if bits > 8 { "yuv420p10le" } else { "yuv420p" };
    let color = if hdr {
        ",setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc:range=tv"
    } else {
        ""
    };
    let codec = if hdr {
        "libx265 -preset ultrafast -x265-params log-level=error:hdr10=1:repeat-headers=1:master-display=G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,1):max-cll=1000,400"
    } else {
        "libx264 -preset ultrafast -crf 20"
    };
    ffmpeg(
        &format!(
            "-f lavfi -i testsrc2=s={width}x{height}:r=24 -f lavfi -i sine=f=440:r=48000 \
             -frames:v {frames} -shortest -vf noise=alls=8:allf=t,format={pix}{color} -c:v {codec} -c:a flac"
        ),
        &[],
        &out,
    );
    out
}

/// ทุกชุดตั้งต้นกับหนัง HDR 4K ครึ่งวินาที · ชุดที่ไม่เริ่มต้องบอกว่าเพราะ HDR ชุดที่เริ่มต้องได้สีถูก
#[test]
#[ignore = "แปลงจริงทุกชุดที่ 4K สั่งเอง"]
fn every_preset_on_a_4k_hdr_film() {
    let dir = TempDir::new("venc-row-hdr");
    let src = film(dir.path(), (2160, 10, 12), true);
    let ready: Vec<&str> = codecs().iter().map(|c| c.id).collect();
    let sheet = Sheet::new("ชุดตั้งต้น-HDR-4K.md", "| ชุด | วินาที | ผล |");
    let mut bad = vec![];
    for p in presets::all().unwrap() {
        let name = format!("{} {}", p.group, p.name);
        let c = codecs_of(&p.spec.video.encoder);
        if !wanted(&name) {
            continue;
        }
        if !c.is_copy() && !ready.contains(&c.id) {
            sheet.row(&[&name, "0", "ข้าม เครื่องนี้ไม่มีการ์ดจอของตัวนี้"]);
            continue;
        }
        let out = TempDir::new("venc-row");
        let mut j = job(&src, out.path(), c.id, "mkv");
        j.spec = p.spec.clone();
        let began = Instant::now();
        let said = match run(&j) {
            Err(e) if e.kind == Trouble::Settings && e.detail.iter().any(|d| d.contains("HDR")) => {
                Ok(format!("ไม่เริ่ม {}", e.detail[0]))
            }
            Err(e) => Err(format!("🔴 {} {}", e.title, e.detail.join(" "))),
            Ok(r) => {
                let v = read(&r.path).video;
                let right = if v.hdr.is_empty() {
                    v.transfer != "smpte2084" && v.primaries != "bt2020"
                } else {
                    v.bits >= 10
                };
                let line = format!("{} เฟรม {} {} {}", r.frames, v.pix_fmt, v.hdr, v.transfer);
                if right && r.frames > 0 && !r.damaged {
                    Ok(format!("ผ่าน {line}"))
                } else {
                    Err(format!("🔴 {line}"))
                }
            }
        };
        let secs = format!("{:.1}", began.elapsed().as_secs_f64());
        sheet.row(&[&name, &secs, said.as_ref().map_or_else(|e| e, |ok| ok)]);
        bad.extend(said.err().map(|e| format!("{name} {e}")));
    }
    assert!(bad.is_empty(), "{}", bad.join("\n"));
}

fn row(c: &Codec, height: u32, bits: u8) -> String {
    format!("{} {height} {bits} บิต", c.id)
}

/// แรมสูงสุดจริงเทียบกับที่สูตรคาด ทุกตัว สองขนาด สองความลึก · คาดต่ำกว่าจริงแล้วสองเรื่องพร้อมกันแรมหมด
/// ทีละแถว แรมของแถวอื่นไม่ปน · 120 เฟรมขึ้นไป ยาวกว่าที่ตัวเข้ารหัสเก็บไว้ดูล่วงหน้า
#[test]
#[ignore = "แปลงจริงที่ 4K ทีละตัว สั่งเอง"]
fn the_memory_formula_covers_every_encoder() {
    let dir = TempDir::new("venc-row-ram");
    let sheet = Sheet::new(
        "แรม.md",
        "| แถว | วินาที | จริง MB | สูตร MB | จริงต่อจุดภาพ ไบต์ |",
    );
    let mut low = vec![];
    for (height, bits) in [(1080, 8), (1080, 10), (2160, 8), (2160, 10)] {
        if !codecs().iter().any(|c| wanted(&row(c, height, bits))) {
            continue;
        }
        let src = film(dir.path(), (height, bits, 240 * 1080 / height), false);
        for c in codecs().into_iter().filter(|c| c.bits.contains(&bits)) {
            let name = row(c, height, bits);
            if !wanted(&name) {
                continue;
            }
            let out = TempDir::new("venc-row");
            let mut j = with_rate(job(&src, out.path(), c.id, "mkv"), c);
            // ชุดที่คนใช้จริง ตัวที่ช้ามากใช้ค่าเร็ว แรมส่วนใหญ่คือภาพที่เก็บไว้ดูล่วงหน้า
            match c.id {
                "x264" | "x265" => {
                    j.spec.video.params.insert("preset".into(), "slow".into());
                }
                "svt-av1" => {
                    j.spec.video.params.insert("preset".into(), "6".into());
                }
                _ => {}
            }
            let info = read(&j.src);
            let guess = room::each(&VideoJob::new(&j, &info).unwrap());
            let began = Instant::now();
            let r = match run(&j) {
                Ok(r) => r,
                // การ์ดบางรุ่นทำ 10 บิตไม่ได้ทั้งที่ทำ 8 บิตได้
                Err(p) if !c.hardware.is_empty() && p.detail[0].contains("การ์ดจอ") =>
                {
                    sheet.row(&[&name, "—", "—", "—", &p.detail[0]]);
                    continue;
                }
                Err(p) => panic!("{name} {} {:?}", p.title, p.detail),
            };
            assert!(r.ram > 0, "{name} ไม่ได้จดแรม");
            let pixels = u64::from(info.video.width * info.video.height);
            sheet.row(&[
                &name,
                &format!("{:.1}", began.elapsed().as_secs_f64()),
                &(r.ram >> 20).to_string(),
                &(guess >> 20).to_string(),
                &(r.ram / pixels).to_string(),
            ]);
            // Windows กับโปรแกรมอื่นยังมีที่เผื่ออีกหนึ่ง GB (room::fits)
            if r.ram > guess + guess / 10 {
                low.push(format!(
                    "{name} จริง {} MB สูตร {} MB",
                    r.ram >> 20,
                    guess >> 20
                ));
            }
        }
        std::fs::remove_file(&src).unwrap();
    }
    assert!(low.is_empty(), "สูตรคาดต่ำไป\n{}", low.join("\n"));
}
