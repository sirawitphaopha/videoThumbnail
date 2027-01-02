//! หนัง HDR กับหนัง 10 บิตในหน้าเฟรม (BUGS ข้อ 170.5 ④ · ROADMAP 28.31.4 28.31.5)
//! พี่กันเคาะ บันทึก 10 บิตหรือ HDR ได้ เก็บข้อมูลสีไว้ เปิดดูสีจริงบนจอที่รองรับ · บันทึก HDR ต้องเป็น HEIC ระบบถามก่อน ไม่เปลี่ยนก็บันทึกเป็นภาพธรรมดา 8 บิต
//! ภาพที่ขึ้นบนจอในโปรแกรม (ภาพเล็ก ภาพขยาย ภาพตอนชี้เส้นเวลา) แปลงสีเป็นภาพธรรมดาเสมอ จอธรรมดาเห็นสีไม่ซีด
//! ภาพ HEIC HDR ถอดจากไฟล์หนังเป็น RGB 16 bit ไม่แปลงแสง (ค่ายังเป็นแบบ PQ หรือ HLG ของหนัง) แล้วใส่รหัสสี CICP ของหนังลงไฟล์
//! ซับบนภาพ HDR แปลงสีซับ (sRGB) เป็นแสงของหนังที่ความสว่างขาวมาตรฐาน 203 nit ตาม BT.2408 ซับไม่จ้าเกินและไม่ซีด
use std::collections::HashMap;
use std::ffi::OsString;
use std::path::Path;
use std::sync::Mutex;

use serde::Serialize;
use tauri::AppHandle;

use crate::app::tools::{run_tool_timeout, tool_json, tool_succeeded, tools_dir};

/// ข้อมูลสีของภาพในหนัง (ffprobe แทร็กภาพแรก)
#[derive(Serialize, Clone, Debug, Default, PartialEq)]
pub struct ColorInfo {
    /// การแปลงแสง smpte2084 (HDR10 PQ) arib-std-b67 (HLG) bt709 ฯลฯ
    pub transfer: String,
    pub primaries: String,
    /// เมทริกซ์ bt2020nc bt709 ฯลฯ
    pub matrix: String,
    /// tv หรือ pc
    pub range: String,
    /// บิตต่อสี
    pub bits: u32,
    /// หนัง HDR (PQ หรือ HLG)
    pub hdr: bool,
    /// เกิน 8 บิต
    pub deep: bool,
    /// ขนาดภาพ ใช้เดาเมทริกซ์ของไฟล์ที่ไม่ติดป้าย
    pub width: u32,
    pub height: u32,
}

impl ColorInfo {
    /// ต้องถามเรื่อง HEIC ก่อนบันทึก (หนัง HDR หรือหนัง 10 บิตขึ้นไป)
    pub fn rich(&self) -> bool {
        self.hdr || self.deep
    }
}

/// อ่านจากผลของ ffprobe แบบ json
pub fn parse_color(v: &serde_json::Value) -> ColorInfo {
    let st = &v["streams"][0];
    let s = |k: &str| st[k].as_str().unwrap_or("").to_string();
    let pix = s("pix_fmt");
    let bits = st["bits_per_raw_sample"]
        .as_str()
        .and_then(|b| b.parse().ok())
        .filter(|b: &u32| *b > 0)
        .unwrap_or_else(|| bits_of_pix(&pix));
    let transfer = s("color_transfer");
    let hdr = matches!(transfer.as_str(), "smpte2084" | "arib-std-b67");
    let n = |k: &str| st[k].as_u64().map_or(0, |v| v as u32);
    ColorInfo {
        primaries: s("color_primaries"),
        matrix: s("color_space"),
        range: s("color_range"),
        bits,
        deep: bits > 8,
        hdr,
        transfer,
        width: n("width"),
        height: n("height"),
    }
}

/// บิตต่อสีจากชื่อรูปแบบพิกเซลของ ffmpeg (yuv420p10le = 10)
pub fn bits_of_pix(pix: &str) -> u32 {
    for b in [16u32, 12, 10, 9] {
        if pix.contains(&format!("p{b}")) {
            return b;
        }
    }
    if pix.is_empty() { 0 } else { 8 }
}

/// สตรีมภาพที่อ่านชนิดสี · ตัวใหญ่ V ไม่นับรูปปก (attached_pic)
pub const COLOR_STREAM: &str = "V:0";

static CACHE: Mutex<Option<HashMap<String, ColorInfo>>> = Mutex::new(None);

/// ข้อมูลสีของหนังสำหรับภาพบนจอ · อ่านไม่ได้นับเป็นหนังธรรมดาไปก่อน ไม่จำ รอบหน้าถามใหม่
pub fn color_of(tools: &Path, movie: &Path) -> ColorInfo {
    read_color(tools, movie).unwrap_or_else(|why| {
        crate::app::actlog::note("อ่านสีของหนังไม่ได้ ภาพบนจอใช้สีแบบหนังธรรมดา", &why);
        ColorInfo::default()
    })
}

/// ข้อมูลสีของหนัง · จำตามที่อยู่ ขนาด และเวลาแก้ หนังที่ถูกแทนด้วยไฟล์ใหม่ชื่อเดิมจึงอ่านใหม่
/// เดิมถามไม่ทันครั้งเดียวแล้วจำค่าว่างจนปิดโปรแกรม หนัง HDR ทุกภาพซีด (BUGS ข้อ 1526)
pub fn read_color(tools: &Path, movie: &Path) -> Result<ColorInfo, String> {
    let key = crate::scene::head::print_of(movie);
    if let Some(c) = CACHE
        .lock()
        .ok()
        .and_then(|m| m.as_ref().and_then(|m| m.get(&key).cloned()))
    {
        return Ok(c);
    }
    // V:0 ข้ามรูปปกที่ฝังอยู่ก่อนแทร็กภาพ ตรงกับตัวถอดภาพที่ใช้ 0:V:0 (AUDIT 2026-12-12 ข้อ 48 · เดิม v:0 MP4 ที่ปกมาก่อน หนัง HDR ถูกอ่านเป็นสีของรูปปก)
    let a: Vec<OsString> = ["-v", "error", "-select_streams", COLOR_STREAM, "-show_entries", "stream=pix_fmt,bits_per_raw_sample,color_transfer,color_primaries,color_space,color_range,width,height", "-of", "json"]
        .iter().map(OsString::from).chain(std::iter::once(movie.as_os_str().to_os_string())).collect();
    let out = run_tool_timeout(tools, "ffprobe", &a, std::time::Duration::from_secs(30))?;
    let c = parse_color(&tool_json("ffprobe", &out)?);
    if let Ok(mut m) = CACHE.lock() {
        m.get_or_insert_with(HashMap::new).insert(key, c.clone());
    }
    Ok(c)
}

/// ข้อมูลสีของหนัง (หน้าเฟรมถามก่อนบันทึก)
#[tauri::command]
pub async fn grab_color(app: AppHandle, movie: String) -> Result<ColorInfo, String> {
    let tools = tools_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || read_color(&tools, Path::new(&movie)))
        .await
        .map_err(|e| e.to_string())?
}

/// ตัวกรองหน้าสุดของภาพที่ขึ้นบนจอ · หนัง HDR แปลงแสงเป็นภาพธรรมดา BT.709 ด้วย zscale กับ tonemap แบบ hable
/// หนังธรรมดาที่ไฟล์ไม่ติดป้ายเมทริกซ์ แปลงเป็น RGB ด้วยเมทริกซ์ที่เดาแบบ mpv (guess_matrix) · ติดป้ายแล้วได้ว่าง ffmpeg ใช้ป้ายเอง
/// เดิมไม่ติดป้ายแล้ว ffmpeg ใช้ BT.601 กับภาพ HD สีเพี้ยนจากที่ mpv เล่น (AUDIT-2026-12-12 ข้อ 19 · BUGS ข้อ 444.3)
pub fn sdr_pre(c: &ColorInfo) -> String {
    if c.hdr {
        return "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=pc,format=gbrp,".into();
    }
    untagged(c).map_or_else(String::new, |scale| format!("{scale},format=rgb24,"))
}

/// ตัวกรองที่บอก ffmpeg ว่าหนังที่ไม่ติดป้ายใช้เมทริกซ์ไหน · ติดป้ายแล้วหรือเป็น HDR ไม่ต้องบอก
/// ใช้ทั้งภาพ 8 บิตกับ 16 บิต เฟรมเดียวกันบันทึกแบบไหนก็ได้สีเดียวกัน (BUGS ข้อ 1526)
fn untagged(c: &ColorInfo) -> Option<String> {
    if c.hdr || !matches!(c.matrix.as_str(), "" | "unknown" | "unspecified") {
        return None;
    }
    let range = if c.range == "pc" { "pc" } else { "tv" };
    let matrix = guess_matrix(c);
    Some(format!("scale=in_color_matrix={matrix}:in_range={range}"))
}

/// เมทริกซ์ของไฟล์ที่ไม่ติดป้าย เดาแบบ mpv · กว้าง 1280 ขึ้นไปหรือสูงเกิน 576 เป็น BT.709 · นอกนั้น (DVD SD) BT.601
pub fn guess_matrix(c: &ColorInfo) -> &'static str {
    if c.width >= 1280 || c.height > 576 {
        "bt709"
    } else {
        "bt601"
    }
}

/// รหัสสี CICP (ISO/IEC 23091-2) ของไฟล์ HEIC · สี การแปลงแสง เมทริกซ์ ช่วงเต็ม · ภาพ RGB ที่ถอดมาเป็นช่วงเต็มเสมอ
pub fn cicp(c: &ColorInfo) -> (u8, u8, u8, bool) {
    let prim = match c.primaries.as_str() {
        "bt2020" => 9,
        "smpte432" => 12,
        "smpte431" => 11,
        "bt470bg" => 5,
        "smpte170m" => 6,
        _ => 1,
    };
    let tr = match c.transfer.as_str() {
        "smpte2084" => 16,
        "arib-std-b67" => 18,
        "bt2020-10" => 14,
        "bt2020-12" => 15,
        _ => 1,
    };
    let mx = match c.matrix.as_str() {
        "bt2020nc" => 9,
        "bt2020c" => 10,
        "bt470bg" | "smpte170m" => 6,
        _ => 1,
    };
    (prim, tr, mx, true)
}

/// ค่าแสงจากค่า sRGB 0 ถึง 1
fn srgb_lin(v: f64) -> f64 {
    if v <= 0.04045 {
        v / 12.92
    } else {
        ((v + 0.055) / 1.055).powf(2.4)
    }
}

/// ค่าคงที่ m1 m2 c1 c2 c3 ของ SMPTE ST 2084
const PQ: (f64, f64, f64, f64, f64) = (0.1593017578125, 78.84375, 0.8359375, 18.8515625, 18.6875);

/// PQ (SMPTE ST 2084) จากความสว่าง nit
pub fn pq(nits: f64) -> f64 {
    let (m1, m2, c1, c2, c3) = PQ;
    let y = (nits / 10000.0).clamp(0.0, 1.0).powf(m1);
    ((c1 + c2 * y) / (1.0 + c3 * y)).powf(m2)
}

/// กลับทางของ pq สัญญาณ 0 ถึง 1 เป็นส่วนของหนึ่งหมื่น nit
pub fn pq_light(signal: f64) -> f64 {
    let (m1, m2, c1, c2, c3) = PQ;
    let e = signal.clamp(0.0, 1.0).powf(1.0 / m2);
    ((e - c1).max(0.0) / (c2 - c3 * e)).powf(1.0 / m1)
}

/// HLG (BT.2100) จากแสงฉากที่ปรับแล้ว 0 ถึง 1
pub fn hlg(e: f64) -> f64 {
    let (a, b, c) = (0.17883277, 0.28466892, 0.55991073);
    let e = e.clamp(0.0, 1.0);
    if e <= 1.0 / 12.0 {
        (3.0 * e).sqrt()
    } else {
        a * (12.0 * e - b).ln() + c
    }
}

/// ความสว่างขาวมาตรฐานของภาพกราฟิกบน HDR (BT.2408)
pub const WHITE_NITS: f64 = 203.0;

/// สีซับ sRGB 8 bit เป็นค่า 16 bit ของภาพ HDR (สี BT.2020 แสงแบบ PQ หรือ HLG ตามหนัง) · หนัง 10 บิตธรรมดาขยายเป็น 16 bit ตรง ๆ
pub fn sub_px(rgb: [u8; 3], c: &ColorInfo) -> [u16; 3] {
    if !c.hdr {
        return rgb.map(|v| v as u16 * 257);
    }
    let l = rgb.map(|v| srgb_lin(v as f64 / 255.0));
    // BT.709 เป็น BT.2020 บนค่าแสงเชิงเส้น (BT.2087)
    let m = [
        [0.6274, 0.3293, 0.0433],
        [0.0691, 0.9195, 0.0114],
        [0.0164, 0.0880, 0.8956],
    ];
    let wide = if c.primaries == "bt2020" {
        [0, 1, 2].map(|i| m[i][0] * l[0] + m[i][1] * l[1] + m[i][2] * l[2])
    } else {
        l
    };
    let enc = |x: f64| {
        if c.transfer == "arib-std-b67" {
            hlg(x * 0.26496)
        } else {
            pq(x * WHITE_NITS)
        }
    };
    wide.map(|x| (enc(x) * 65535.0).round().clamp(0.0, 65535.0) as u16)
}

/// วางภาพซับ (PNG มีช่องโปร่งใส) ลงบนภาพเฟรม 16 bit ย่อขยายตามสัดส่วนของผืนซับต่อภาพ · ผสมในค่าของภาพ HDR
pub fn overlay16(
    base: &mut image::ImageBuffer<image::Rgb<u16>, Vec<u16>>,
    sub: &[u8],
    g: super::save::OvGeo,
    c: &ColorInfo,
) -> Result<(), String> {
    let sub = image::load_from_memory(sub)
        .map_err(|e| format!("อ่านภาพซับไม่ได้ {e}"))?
        .to_rgba8();
    let (w, h) = (base.width(), base.height());
    let (sx, sy) = (w as f64 / g.cw.max(1) as f64, h as f64 / g.ch.max(1) as f64);
    let (nw, nh) = (
        ((sub.width() as f64 * sx).round() as u32).max(1),
        ((sub.height() as f64 * sy).round() as u32).max(1),
    );
    let sub = if (nw, nh) != (sub.width(), sub.height()) {
        crate::app::imgresize::rgba(&sub, nw, nh, crate::app::imgresize::Q::Smooth)
    } else {
        sub
    };
    let (ox, oy) = (
        (g.x as f64 * sx).round() as i64,
        (g.y as f64 * sy).round() as i64,
    );
    let mut memo: HashMap<[u8; 3], [u16; 3]> = HashMap::new();
    for (x, y, s) in sub.enumerate_pixels() {
        let (px, py) = (ox + x as i64, oy + y as i64);
        if px < 0 || py < 0 || px >= w as i64 || py >= h as i64 || s.0[3] == 0 {
            continue;
        }
        let col = *memo
            .entry([s.0[0], s.0[1], s.0[2]])
            .or_insert_with(|| sub_px([s.0[0], s.0[1], s.0[2]], c));
        let a = s.0[3] as u32;
        let p = base.get_pixel_mut(px as u32, py as u32);
        for k in 0..3 {
            p.0[k] = ((col[k] as u32 * a + p.0[k] as u32 * (255 - a) + 127) / 255) as u16;
        }
    }
    Ok(())
}

/// ภาพเต็ม 16 bit ไม่แปลงแสงของเฟรมจากไฟล์หนัง (ต้นฉบับของ HEIC HDR)
pub fn frame_png16(
    tools: &Path,
    movie: &Path,
    ss: f64,
    color: &ColorInfo,
) -> Result<Vec<u8>, String> {
    // แปลงเป็น RGB 16 บิตด้วยเมทริกซ์ที่ถูกก่อน ไม่แวะ 8 บิต
    let first = untagged(color).map(|scale| format!("{scale},format=rgb48be,"));
    let first = first.unwrap_or_default();
    let mut a = crate::video::vidframes::seek_args(tools, movie, ss, 1);
    a.extend([
        "-an".into(),
        "-sn".into(),
        "-vf".into(),
        format!("{first}{},format=rgb48be", super::calc::full_filter()).into(),
        "-f".into(),
        "image2pipe".into(),
        "-c:v".into(),
        "png".into(),
        "-".into(),
    ]);
    let o = run_tool_timeout(
        tools,
        "ffmpeg",
        &a as &[OsString],
        std::time::Duration::from_secs(90),
    )?;
    if !tool_succeeded("ffmpeg", &o.status) || o.stdout.len() < 8 {
        return Err("ถอดภาพเฟรม HDR จากไฟล์หนังไม่ได้".into());
    }
    Ok(o.stdout)
}

/// ภาพ 16 bit เป็นไฟล์ HEIC 10 bit พร้อมรหัสสีของหนัง
pub fn heic_of(
    tools: &Path,
    img: &image::ImageBuffer<image::Rgb<u16>, Vec<u16>>,
    quality: u8,
    c: &ColorInfo,
) -> Result<Vec<u8>, String> {
    let ten: Vec<u16> = img.as_raw().iter().map(|v| v >> 6).collect();
    crate::audio::graphimg::encode_heic10(tools, &ten, img.width(), img.height(), quality, cicp(c))
}

#[cfg(test)]
#[path = "hdr_tests.rs"]
mod tests;
