//! ของใช้ในเทสของระบบ encode สร้างหนังสั้นเอง สั่งงาน แล้วอ่านผล (BUGS ข้อ 1068)
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::Duration;

use super::args::{Pass, VideoJob};
use super::source::{self, AudioTrack, SourceInfo, VideoTrack};
use super::spec::{EncodeJob, EncodeResult, EncodeSpec, VideoSpec};
use super::timing::Rational;
use super::{Ctx, Step};
use crate::app::finish::ApplyProblem;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::{run_tool_timeout, tool_succeeded};

/// ffmpeg ในเทสมีความสำคัญต่ำ ตอนเครื่องกำลังคอมไพล์อยู่ด้วยคลิปวินาทีเดียวก็รอเป็นนาทีได้
pub(super) const PATIENCE: Duration = Duration::from_secs(400);

/// ffmpeg ต้องสำเร็จ · เขียนอาร์กิวเมนต์เป็นข้อความเดียว ที่อยู่ไฟล์ส่งแยก
pub(crate) fn ffmpeg(args: &str, inputs: &[&Path], out: &Path) {
    let mut a: Vec<OsString> = vec![];
    let mut files = inputs.iter();
    for word in format!("-nostdin -v error -y {args}").split(' ') {
        if word == "@" {
            a.push(files.next().unwrap().into());
        } else {
            a.push(word.replace('~', " ").into());
        }
    }
    a.push(out.into());
    let r = run_tool_timeout(&tools(), "ffmpeg", &a, PATIENCE).unwrap();
    assert!(
        tool_succeeded("ffmpeg", &r.status),
        "{a:?}\n{}",
        String::from_utf8_lossy(&r.stderr)
    );
}

/// จำนวนเฟรมในไฟล์ นับจากไฟล์จริง
pub(crate) fn frames_in(file: &Path) -> Result<u64, super::count::Miss> {
    let work = std::env::temp_dir();
    let cx = Ctx {
        tools: &tools(),
        work: &work,
        user_encoders: &work,
        priority: "normal",
        expect: None,
        stop: &|| false,
        emit: &|_| {},
    };
    super::count::frames(&cx, file)
}

impl VideoJob<'_> {
    /// คำทั้งหมดของคำสั่งที่ ffmpeg เข้ารหัสเอง ไม่แยกว่ามาจากช่องไหน
    pub(super) fn args(&self, pass: Pass, kbps: u32, out: &str) -> Vec<String> {
        self.line(pass, kbps, out).words()
    }
}

/// ภาพสองวินาที 48 เฟรม พร้อมเสียงหนึ่งแทร็ก · pix คือรูปแบบภาพ
pub(super) fn clip(dir: &Path, name: &str, pix: &str) -> PathBuf {
    let out = dir.join(name);
    ffmpeg(
        &format!(
            "-f lavfi -i testsrc2=s=320x180:r=24000/1001:d=2 -f lavfi -i sine=f=440:d=2:r=48000 \
             -map 0:v -map 1:a -pix_fmt {pix} -c:v ffv1 -c:a flac"
        ),
        &[],
        &out,
    );
    out
}

/// หนังที่มีของครบ เสียงสองภาษามีชื่อ ซับสองชนิด บท ฟอนต์ ปก · delay คือภาพเริ่มช้ากว่าเสียงกี่วินาที
pub(super) fn full(dir: &Path, name: &str, delay: f64) -> PathBuf {
    let write = |n: &str, text: &str| {
        let p = dir.join(n);
        std::fs::write(&p, text).unwrap();
        p
    };
    let srt = write("a.srt", "1\n00:00:00,200 --> 00:00:01,500\nสวัสดี\n");
    let ass = write(
        "b.ass",
        "[Script Info]\nScriptType: v4.00+\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize\nStyle: Default,Arial,20\n[Events]\nFormat: Layer, Start, End, Style, Text\nDialogue: 0,0:00:00.20,0:00:01.50,Default,สวัสดี\n",
    );
    let meta = write(
        "c.txt",
        ";FFMETADATA1\ntitle=เรื่องลอง\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=0\nEND=1000\ntitle=บทหนึ่ง\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=1000\nEND=2000\ntitle=บทสอง\n",
    );
    let font = write("d.ttf", "ฟอนต์ปลอมไว้ดูว่าไบต์ตามไปครบ");
    let jpg = dir.join("cover.jpg");
    std::fs::write(&jpg, crate::app::testkit::jpg(60, 90, [200, 30, 90])).unwrap();
    let out = dir.join(name);
    ffmpeg(
        &format!(
            "-itsoffset {delay} -f lavfi -i testsrc2=s=320x180:r=24000/1001:d=2 \
             -f lavfi -i sine=f=440:d=2.5:r=48000 -f lavfi -i sine=f=880:d=2.5:r=48000 \
             -i @ -i @ -i @ -map 0:v -map 1:a -map 2:a -map 3:s -map 4:s -map_metadata 5 -map_chapters 5 \
             -pix_fmt yuv420p -c:v libx264 -preset ultrafast -c:a:0 ac3 -c:a:1 flac -c:s copy \
             -metadata:s:a:0 language=jpn -metadata:s:a:0 title=เสียงญี่ปุ่น \
             -metadata:s:a:1 language=tha -metadata:s:a:1 title=พากย์ไทย \
             -metadata:s:s:0 language=tha -metadata:s:s:1 language=eng -metadata:s:s:1 title=Signs \
             -attach {} -metadata:s:t:0 mimetype=image/jpeg -metadata:s:t:0 filename=cover.jpg \
             -attach {} -metadata:s:t:1 mimetype=font/ttf -metadata:s:t:1 filename=d.ttf",
            jpg.display().to_string().replace(' ', "~"),
            font.display().to_string().replace(' ', "~")
        ),
        &[&srt, &ass, &meta],
        &out,
    );
    for p in [srt, ass, meta, font, jpg] {
        std::fs::remove_file(p).unwrap();
    }
    out
}

/// หนัง HDR10 มีข้อมูลจอกับ MaxCLL
pub(super) fn hdr10(dir: &Path) -> PathBuf {
    let out = dir.join("hdr10.mkv");
    ffmpeg(
        "-f lavfi -i testsrc2=s=320x180:r=24:d=1 -f lavfi -i sine=f=440:d=1 \
         -vf format=yuv420p10le,setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc:range=tv \
         -c:v libx265 -preset ultrafast -x265-params log-level=error:hdr10=1:repeat-headers=1:master-display=G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,1):max-cll=1000,400 \
         -c:a flac",
        &[],
        &out,
    );
    out
}

pub(super) fn job(src: &Path, out_dir: &Path, encoder: &str, container: &str) -> EncodeJob {
    EncodeJob {
        src: src.to_string_lossy().to_string(),
        out_dir: out_dir.to_string_lossy().to_string(),
        spec: EncodeSpec {
            container: container.into(),
            video: VideoSpec {
                encoder: encoder.into(),
                params: fast(encoder),
                ..VideoSpec::default()
            },
            ..EncodeSpec::default()
        },
        ..EncodeJob::default()
    }
}

/// ค่าที่เร็วสุดของแต่ละตัว เทสดูว่าได้ไฟล์ถูก ไม่ได้ดูคุณภาพ
pub(super) fn fast(encoder: &str) -> std::collections::BTreeMap<String, String> {
    let pairs: &[(&str, &str)] = match encoder {
        "x264" | "x265" => &[("preset", "ultrafast")],
        "svt-av1" => &[("preset", "12")],
        "aom" => &[("cpu-used", "8")],
        "rav1e" => &[("speed", "10")],
        "vvenc" => &[("preset", "faster")],
        "vp9" | "vp8" => &[("cpu-used", "5")],
        "prores" => &[("profile", "proxy"), ("vendor", "apl0")],
        "dnxhr" => &[("profile", "dnxhr_lb")],
        _ => &[],
    };
    pairs
        .iter()
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect()
}

/// สั่งงานจนจบ
pub(super) fn run(job: &EncodeJob) -> Result<EncodeResult, ApplyProblem> {
    run_with(job, &|| false, &|_| {})
}

pub(super) fn run_with(
    job: &EncodeJob,
    stop: &(dyn Fn() -> bool + Sync),
    emit: &dyn Fn(Step),
) -> Result<EncodeResult, ApplyProblem> {
    let work = TempDir::new("venc-work");
    let users = TempDir::new("venc-users");
    super::run::encode(
        job,
        &Ctx {
            tools: &tools(),
            work: work.path(),
            user_encoders: users.path(),
            priority: "normal",
            expect: None,
            stop,
            emit,
        },
    )
}

pub(super) fn read(path: &str) -> SourceInfo {
    source::read(&tools(), Path::new(path)).unwrap()
}

/// งานที่ต้องสำเร็จ คืนผลกับข้อมูลไฟล์ใหม่
pub(super) fn made(job: &EncodeJob) -> (EncodeResult, SourceInfo) {
    let r = run(job).unwrap_or_else(|p| panic!("{} {:?}\n{job:?}", p.title, p.detail));
    let info = read(&r.path);
    (r, info)
}

/// ชื่อไฟล์และโฟลเดอร์ทุกอย่างในโฟลเดอร์ เรียงตามชื่อ
pub(super) fn listing(dir: &Path) -> Vec<String> {
    let mut all: Vec<String> = std::fs::read_dir(dir)
        .unwrap()
        .map(|e| e.unwrap().file_name().to_string_lossy().to_string())
        .collect();
    all.sort();
    all
}

pub(super) fn hash(path: &Path) -> String {
    crate::app::outfile::sha256_file(path, &|_| {}).unwrap()
}

/// ข้อมูลหนังทั่วไปที่ไม่มีไฟล์จริง 1080p 24 เฟรม 8 บิต เสียง AC-3 ยาว 100 วินาที
pub(super) fn paper() -> SourceInfo {
    SourceInfo {
        path: "D:\\หนัง\\a.mkv".into(),
        name: "a.mkv".into(),
        size: 400_000_000,
        duration: 100.0,
        container: "matroska".into(),
        videos: 1,
        video: VideoTrack {
            codec: "h264".into(),
            width: 1920,
            height: 1080,
            sar: "1:1".into(),
            fps: 24.0,
            avg_fps: 24.0,
            rate: Rational { num: 24, den: 1 },
            pix_fmt: "yuv420p".into(),
            bits: 8,
            chroma: "420".into(),
            ..Default::default()
        },
        audio: vec![AudioTrack {
            stream: 1,
            codec: "ac3".into(),
            channels: 6,
            rate: 48_000,
            bitrate: Some(448_000),
            ..Default::default()
        }],
        ..Default::default()
    }
}

/// สั่งงานหลายงานพร้อมกันสามเธรด คืนข้อความของงานที่ไม่ผ่าน
pub(super) fn try_all<T: Sync>(
    list: &[T],
    one: impl Fn(&T) -> Result<(), String> + Sync,
) -> Vec<String> {
    let next = std::sync::atomic::AtomicUsize::new(0);
    let bad = std::sync::Mutex::new(vec![]);
    std::thread::scope(|s| {
        for _ in 0..3 {
            s.spawn(|| {
                while let Some(x) = list.get(next.fetch_add(1, std::sync::atomic::Ordering::SeqCst))
                {
                    if let Err(e) = one(x) {
                        bad.lock().unwrap().push(e);
                    }
                }
            });
        }
    });
    bad.into_inner().unwrap()
}

pub(super) fn rate_mode(encoder: &str) -> (super::choice::RateMode, f64) {
    let c = codecs_of(encoder);
    (c.rates[0].clone(), c.crf.default)
}

pub(super) fn codecs_of(encoder: &str) -> &'static super::codecs::Codec {
    super::codecs::find(encoder).unwrap()
}

/// ลายนิ้วมือของทุกเฟรม ทำเองไม่ใช้ตัวเทียบของงาน
pub(super) fn frame_hashes(file: &Path) -> Vec<String> {
    let out = run_tool_timeout(
        &tools(),
        "ffmpeg",
        [
            "-v",
            "error",
            "-i",
            &file.to_string_lossy(),
            "-map",
            "0:V:0",
            "-f",
            "framemd5",
            "-fps_mode",
            "passthrough",
            "-",
        ],
        PATIENCE,
    )
    .unwrap();
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .filter(|l| !l.starts_with('#'))
        .map(|l| l.rsplit(',').next().unwrap().trim().to_string())
        .collect()
}

pub(super) fn aac(kbps: u32) -> crate::audio::encode::EncodeSpec {
    let mut p = serde_json::Map::new();
    p.insert("bitrate".into(), kbps.into());
    crate::audio::encode::EncodeSpec {
        codec: "aac".into(),
        encoder: "ffmpeg".into(),
        channels: Some(2),
        p,
        ..Default::default()
    }
}
