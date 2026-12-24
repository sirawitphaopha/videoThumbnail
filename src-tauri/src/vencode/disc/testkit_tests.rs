//! แผ่น Blu-ray จำลอง คลิปจริงจาก ffmpeg กับรายการเล่นและข้อมูลคลิปที่เขียนเองตามผังของแผ่น (BUGS ข้อ 1170)
use std::fmt::Write as _;
use std::path::{Path, PathBuf};

use crate::app::testkit::TempDir;
use crate::vencode::testkit::ffmpeg;

fn u16b(v: usize) -> [u8; 2] {
    (v as u16).to_be_bytes()
}

fn u32b(v: usize) -> [u8; 4] {
    (v as u32).to_be_bytes()
}

/// ก้อนที่ขึ้นต้นด้วยขนาดของตัวเอง
fn sized(bytes: usize, body: &[u8]) -> Vec<u8> {
    let size = u32b(body.len());
    [&size[4 - bytes..], body].concat()
}

/// H.264 1080p 23.976 ตามที่แผ่นจด
fn video() -> Vec<u8> {
    sized(1, &[0x1b, (6 << 4) | 1, 0, 0, 0])
}

fn sound(lang: &str) -> Vec<u8> {
    sized(1, &[&[0x81, (3 << 4) | 1], lang.as_bytes()].concat())
}

struct Shot {
    name: &'static str,
    secs: usize,
    langs: Vec<&'static str>,
}

/// นาฬิกาของแผ่น ไฟล์ที่ ffmpeg เขียนเริ่มที่ 1.4 วินาที
fn tick(secs: f64) -> usize {
    ((secs + 1.4) * 45_000.0) as usize
}

fn stream(root: &Path, s: &Shot) {
    let mut args = format!(
        "-f lavfi -i testsrc2=s=320x180:r=24000/1001:d={0} -f lavfi -i sine=f=440:r=48000:d={0} -map 0:v",
        s.secs
    );
    for _ in &s.langs {
        args += " -map 1:a";
    }
    args += " -c:v libx264 -preset ultrafast -crf 35 -g 24 -bf 0 -x264-params aud=1 -pix_fmt yuv420p -c:a ac3 -b:a 96k -ac 2 -streamid 0:4113";
    for i in 0..s.langs.len() {
        let _ = write!(args, " -streamid {}:{}", i + 1, 4352 + i);
    }
    args += " -f mpegts -mpegts_m2ts_mode 1";
    let to = root.join("BDMV/STREAM").join(format!("{}.m2ts", s.name));
    ffmpeg(&args, &[], &to);
}

fn details(root: &Path, s: &Shot) {
    let head = [
        &[0, 0, 1, 1][..],
        &[0; 4],
        &u32b(3_000_000),
        &u32b(1000),
        &[0; 128],
    ]
    .concat();
    let info = sized(
        4,
        &[&head[..], &u16b(30), &[0x80], b"HDMV", &[0; 25]].concat(),
    );
    let clock = [&[0, 1][..], &[0; 4], &[1, 0], &u16b(0x1001), &[0; 4]].concat();
    let order = sized(
        4,
        &[&clock[..], &u32b(tick(0.0)), &u32b(tick(s.secs as f64))].concat(),
    );
    let mut tracks = [&u16b(0x1011)[..], &video()].concat();
    for (i, lang) in s.langs.iter().enumerate() {
        tracks.extend(u16b(0x1100 + i));
        tracks.extend(sound(lang));
    }
    let count = [s.langs.len() as u8 + 1, 0];
    let program = sized(
        4,
        &[&[0, 1][..], &[0; 4], &u16b(0x100), &count, &tracks].concat(),
    );
    let mut parts = vec![info, order, program, sized(4, &[]), sized(4, &[])];
    let mut at = 40;
    let mut starts = vec![];
    for part in &parts {
        starts.extend(u32b(at));
        at += part.len();
    }
    let head = [&b"HDMV0200"[..], &starts[4..], &[0; 16]].concat();
    parts.insert(0, head);
    let to = root.join("BDMV/CLIPINF").join(format!("{}.clpi", s.name));
    std::fs::write(to, parts.concat()).unwrap();
}

fn playlist(root: &Path, no: u32, shots: &[&Shot]) {
    let entry = |pid: usize| sized(1, &[&[1][..], &u16b(pid), &[0; 6]].concat());
    let items: Vec<u8> = shots
        .iter()
        .flat_map(|s| {
            let mut tracks = [entry(0x1011), video()].concat();
            for (i, lang) in s.langs.iter().enumerate() {
                tracks.extend([entry(0x1100 + i), sound(lang)].concat());
            }
            let counts = [0, 0, 1, s.langs.len() as u8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
            let table = sized(2, &[&counts[..], &tracks].concat());
            let times = [u32b(tick(0.0)), u32b(tick(s.secs as f64))].concat();
            let name = format!("{}M2TS", s.name);
            sized(
                2,
                &[name.as_bytes(), &[0, 1, 0], &times, &[0; 12], &table].concat(),
            )
        })
        .collect();
    let list = sized(
        4,
        &[&[0, 0][..], &u16b(shots.len()), &[0, 0], &items].concat(),
    );
    let marks: Vec<u8> = (0..shots.len())
        .flat_map(|i| {
            [
                &[0, 1][..],
                &u16b(i),
                &u32b(tick(0.0)),
                &[0xff, 0xff],
                &[0; 4],
            ]
            .concat()
        })
        .collect();
    let marks = sized(4, &[&u16b(shots.len())[..], &marks].concat());
    let app = sized(4, &[&[0, 1][..], &[0; 12]].concat());
    let (from, to) = (40 + app.len(), 40 + app.len() + list.len());
    let head = [&b"MPLS0200"[..], &u32b(from), &u32b(to), &[0; 24]].concat();
    let file = root.join("BDMV/PLAYLIST").join(format!("{no:05}.mpls"));
    std::fs::write(file, [head, app, list, marks].concat()).unwrap();
}

/// แผ่นที่มีหนัง 70 วินาทีสองคลิป เสียงอังกฤษกับญี่ปุ่น รายการเล่นซ้ำอีกเลขหนึ่ง และของแถม 20 วินาที
pub fn bluray(dir: &TempDir) -> PathBuf {
    let root = dir.path().join("แผ่น 'ลอง'");
    for folder in ["PLAYLIST", "CLIPINF", "STREAM"] {
        std::fs::create_dir_all(root.join("BDMV").join(folder)).unwrap();
    }
    std::fs::write(root.join("BDMV/index.bdmv"), "INDX0200").unwrap();
    let shot = |name, secs, langs| Shot { name, secs, langs };
    let first = shot("00001", 40, vec!["eng", "jpn"]);
    let second = shot("00002", 30, vec!["eng", "jpn"]);
    let extra = shot("00003", 20, vec!["eng"]);
    for s in [&first, &second, &extra] {
        stream(&root, s);
        details(&root, s);
    }
    playlist(&root, 1, &[&extra]);
    playlist(&root, 800, &[&first, &second]);
    playlist(&root, 801, &[&first, &second]);
    root
}
