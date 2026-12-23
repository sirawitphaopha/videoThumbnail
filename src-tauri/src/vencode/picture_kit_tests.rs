//! ของใช้ในเทสที่ปรับภาพกับเครื่องยนต์จริง หนังลอง ซับลอง และตัวเทียบภาพทีละจุด (BUGS ข้อ 1074)
use std::path::{Path, PathBuf};

use super::Ctx;
use super::picture::PictureFilters;
use super::preview::{EncodeShot, Shelf, shoot};
use super::source;
use super::spec::EncodeJob;
use super::testkit::*;
use crate::app::finish::ApplyProblem;
use crate::app::testkit::{TempDir, tools};

/// งานแบบไม่เสียคุณภาพ เทียบทีละจุดได้
pub(super) fn exact(src: &Path, dir: &Path, filters: &str) -> EncodeJob {
    let mut j = job(src, dir, "ffv1", "mkv");
    j.spec.video.rate.mode = "lossless".into();
    j.spec.audio.mode = "none".into();
    j.spec.picture.filters = set(filters);
    j
}

pub(super) fn set(json: &str) -> PictureFilters {
    serde_json::from_str(json).unwrap_or_else(|e| panic!("{e} {json}"))
}

/// ภาพเบลอเล็กน้อยแบบภาพถ่าย ลายคมจัดของ testsrc2 ดูเหมือนเส้นหวี
pub(super) const FILM: &str = "testsrc2=s=320x180:r=24000/1001:d=4,gblur=1.2";

pub(super) const TV: &str = "testsrc2=s=320x180:r=60000/1001:d=2,gblur=1.2";

pub(super) fn ffv1(dir: &Path, name: &str, source: &str) -> PathBuf {
    let out = dir.join(name);
    ffmpeg(&format!("-f lavfi -i {source} -c:v ffv1 -g 24"), &[], &out);
    out
}

/// ภาพสลับเส้นจากไฟล์ฟิล์ม แบบ 3:2
pub(super) fn telecined(dir: &Path, film: &Path, first: &str, field: &str) -> PathBuf {
    let out = dir.join(format!("tele-{field}.mkv"));
    ffmpeg(
        &format!(
            "-i @ -vf telecine=pattern=23:first_field={first},setfield={field} -c:v ffv1 -g 24"
        ),
        &[film],
        &out,
    );
    out
}

pub(super) fn with_ctx<T>(
    work: &TempDir,
    stop: &(dyn Fn() -> bool + Sync),
    run: impl FnOnce(&Ctx) -> T,
) -> T {
    run(&Ctx {
        tools: &tools(),
        work: work.path(),
        user_encoders: work.path(),
        priority: "normal",
        expect: None,
        stop,
        emit: &|_| {},
    })
}

pub(super) struct Booth {
    pub dir: TempDir,
    pub shelf: Shelf,
}

impl Booth {
    pub fn new() -> Self {
        let dir = TempDir::new("venc-shots");
        let shelf = Shelf::new(dir.path().join("รูป")).unwrap();
        Self { dir, shelf }
    }
    pub fn try_shoot(
        &self,
        job: &EncodeJob,
        at: f64,
        stop: &(dyn Fn() -> bool + Sync),
    ) -> Result<EncodeShot, ApplyProblem> {
        let src = source::read(&tools(), Path::new(&job.src)).unwrap();
        with_ctx(&self.dir, stop, |cx| shoot(job, at, &src, &self.shelf, cx))
    }
    pub fn shoot(&self, job: &EncodeJob, at: f64) -> EncodeShot {
        self.try_shoot(job, at, &|| false)
            .unwrap_or_else(|p| panic!("{} {:?}\n{job:?}", p.title, p.detail))
    }
}

pub(super) fn pixels(png: &str) -> image::RgbImage {
    image::open(png)
        .unwrap_or_else(|e| panic!("{png} {e}"))
        .to_rgb8()
}

/// เฟรมลำดับนี้ของไฟล์ เป็นสีบนจอแบบเดียวกับภาพตัวอย่าง
pub(super) fn frame_of(file: &Path, n: u64, dir: &Path) -> image::RgbImage {
    let info = source::read(&tools(), file).unwrap();
    let out = dir.join(format!("frame-{n}.png"));
    let color = crate::grab::hdr::ColorInfo {
        transfer: info.video.transfer.clone(),
        matrix: info.video.matrix.clone(),
        range: info.video.range.clone(),
        hdr: info.video.is_hdr(),
        width: info.video.width,
        height: info.video.height,
        ..Default::default()
    };
    ffmpeg(
        &format!(
            "-i @ -map 0:V:0 -vf select=eq(n\\,{n}),{}format=rgb24 -frames:v 1 -update 1",
            crate::grab::hdr::sdr_pre(&color)
        ),
        &[file],
        &out,
    );
    pixels(&out.to_string_lossy())
}

/// ความต่างมากสุดของจุดไหนก็ได้
pub(super) fn apart(a: &image::RgbImage, b: &image::RgbImage) -> u8 {
    assert_eq!(a.dimensions(), b.dimensions());
    a.as_raw()
        .iter()
        .zip(b.as_raw())
        .map(|(x, y)| x.abs_diff(*y))
        .max()
        .unwrap_or(0)
}

/// ภาพหลังของตัวอย่างต้องตรงกับเฟรมเดียวกันในไฟล์ที่แปลงแบบไม่เสียคุณภาพทุกจุด และภาพก่อนต้องเป็นเฟรมต้นฉบับ
pub(super) fn preview_equals_file(
    name: &str,
    job: &EncodeJob,
    times: &[f64],
) -> Result<(), String> {
    let booth = Booth::new();
    let r = run(job).map_err(|p| format!("{name} {} {:?}", p.title, p.detail))?;
    let src = PathBuf::from(&job.src);
    let info = read(&job.src);
    let origin = job.cut.map_or(info.video.first - info.start, |c| c[0]);
    let out = read(&r.path);
    for at in times {
        let shot = booth.shoot(job, *at);
        let made = pixels(&shot.after);
        if made.dimensions() != (shot.width, shot.height)
            || (out.video.width, out.video.height) != (shot.width, shot.height)
        {
            return Err(format!(
                "{name} ที่ {at} ขนาด {:?} บอกว่า {} × {}",
                made.dimensions(),
                shot.width,
                shot.height
            ));
        }
        if shot.frame >= r.frames {
            return Err(format!(
                "{name} ที่ {at} เฟรม {} เกิน {}",
                shot.frame, r.frames
            ));
        }
        let off = apart(
            &made,
            &frame_of(Path::new(&r.path), shot.frame, booth.dir.path()),
        );
        if off > 0 {
            return Err(format!("{name} ที่ {at} เฟรม {} ต่างสุด {off}", shot.frame));
        }
        // ภาพก่อนคือเฟรมต้นฉบับที่แสดงอยู่ตรงเวลาของเฟรมใหม่ เฟรมเรตเปลี่ยนก็ยังเป็นจังหวะเดียวกัน
        let shown = shot.frame as f64 / out.video.fps + origin - (info.video.first - info.start);
        let near = ((shown + 0.002) * info.video.fps).floor().max(0.0) as u64;
        let before = pixels(&shot.before);
        if info.video.rotation == 0
            && !info.video.vfr
            && apart(&before, &frame_of(&src, near, booth.dir.path())) > 0
        {
            return Err(format!("{name} ที่ {at} ภาพก่อนไม่ใช่เฟรม {near}"));
        }
    }
    Ok(())
}

/// สี่เหลี่ยมขาวทึบที่มุมซ้ายบน ขึ้นช่วงเวลาหนึ่ง
pub(super) fn ass_box(from: f64, to: f64) -> String {
    let t = |v: f64| format!("0:00:{v:05.2}");
    format!(
        "[Script Info]\nScriptType: v4.00+\nPlayResX: 320\nPlayResY: 180\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, BorderStyle, Outline, Alignment\nStyle: Default,Tahoma,20,&H00FFFFFF,1,0,7\n[Events]\nFormat: Layer, Start, End, Style, Text\nDialogue: 0,{},{},Default,{{\\pos(20,30)\\p1}}m 0 0 l 60 0 60 40 0 40\n",
        t(from),
        t(to)
    )
}

/// หนังเทาเรียบ 24 เฟรม สี่วินาที มีซับ ASS กับ SRT
pub(super) fn gray_with_subs(dir: &Path, name: &str) -> PathBuf {
    let ass = dir.join("s.ass");
    std::fs::write(&ass, ass_box(1.0, 2.5)).unwrap();
    let srt = dir.join("s.srt");
    std::fs::write(&srt, "1\n00:00:01,000 --> 00:00:02,500\n██████████\n").unwrap();
    let out = dir.join(name);
    ffmpeg(
        "-f lavfi -i color=0x303030:s=320x180:r=24:d=4 -i @ -i @ -map 0 -map 1 -map 2 -c:v ffv1 -g 24 -c:s copy",
        &[&ass, &srt],
        &out,
    );
    out
}

/// ซับภาพ PGS หนึ่งภาพสีขาว · ขึ้นที่วินาที from หายที่ to
pub(super) fn pgs(file: &Path, (cw, ch): (u16, u16), [x, y, w, h]: [u16; 4], from: f64, to: f64) {
    let mut out = vec![];
    let mut put = |at: f64, kind: u8, body: &[u8]| {
        out.extend(b"PG");
        out.extend(((at * 90_000.0) as u32).to_be_bytes());
        out.extend([0; 4]);
        out.push(kind);
        out.extend((body.len() as u16).to_be_bytes());
        out.extend(body);
    };
    let words = |list: &[u16]| -> Vec<u8> { list.iter().flat_map(|v| v.to_be_bytes()).collect() };
    let window = [vec![1, 0], words(&[x, y, w, h])].concat();
    let screen = |n: u16, shown: bool| {
        let mut b = [
            words(&[cw, ch]),
            vec![0x10],
            words(&[n]),
            vec![0x80, 0, 0, u8::from(shown)],
        ]
        .concat();
        if shown {
            b.extend([words(&[0]), vec![0, 0], words(&[x, y])].concat());
        }
        b
    };
    let line = [
        &[0, 0xC0 | (w >> 8) as u8, (w & 0xFF) as u8, 1][..],
        &[0, 0],
    ]
    .concat();
    let picture = [words(&[w, h]), line.repeat(h.into())].concat();
    let long = (picture.len() as u32).to_be_bytes();
    put(from, 0x16, &screen(0, true));
    put(from, 0x17, &window);
    put(from, 0x14, &[0, 0, 1, 235, 128, 128, 255]);
    put(
        from,
        0x15,
        &[&[0, 0, 0, 0xC0][..], &long[1..], &picture].concat(),
    );
    put(from, 0x80, &[]);
    put(to, 0x16, &screen(1, false));
    put(to, 0x17, &window);
    put(to, 0x80, &[]);
    std::fs::write(file, out).unwrap();
}
