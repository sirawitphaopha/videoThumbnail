//! ตัวเล่นหนังของหน้าดูหนัง แบบคร่าว ๆ (BUGS ข้อ 170 ขั้น 2 · ROADMAP 28.8 28.27.2)
//! ใช้ mpv ตัวเดียวกับหน้าแก้ซับ (mpvplay.rs หน้าต่างลูก ถอดภาพด้วยการ์ดจอ เต็มความละเอียด) ต่างกันตรงที่หน้านี้เปิดหนังพร้อมแทร็กซับในไฟล์
//! และซับที่จับคู่ไว้ เลือกแทร็กเสียงและซับได้ เดินทีละเฟรมได้ · ย้ายกรอบ ความดัง หยุด ใช้ mpv_rect mpv_volume mpv_stop mpv_state เดิม
//! หน้าจอคุมว่าใครเป็นเจ้าของ mpv ตอนนี้ (src/lib/mpvView.ts) หน้าอื่นเอาไปใช้แล้วหน้านี้หยุดและซ่อนภาพ
//! mpv_still ถ่ายภาพที่ mpv วาดอยู่ลงไฟล์ชั่วคราว ให้หน้าจอขึ้นภาพนิ่งแทนตอนมีเมนูหรือหน้าต่างทับกรอบ (BUGS ข้อ 134 ข้อ ②)
//! ไม่เขียนไฟล์ข้างหนัง ไม่แปลงไฟล์ ไม่แก้ภาพหรือเสียงของหนัง
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, Once};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::app::lock::LockExt;

use super::mpvplay::{Mpv, PLAY, SUB_ID, cur, load, open_new, place, slot};

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct WatchTrack {
    /// เลขแทร็กของ mpv
    pub id: i64,
    /// "audio" | "sub"
    pub kind: String,
    pub title: String,
    pub lang: String,
    pub codec: String,
    /// ไฟล์ซับข้างนอกที่ใส่เพิ่ม (ซับที่จับคู่ไว้)
    pub external: bool,
    /// นามสกุลของไฟล์ข้างนอก เช่น mka ass · แทร็กในไฟล์หนังว่าง (BUGS ข้อ 274)
    #[serde(default)]
    pub ext: String,
    pub selected: bool,
    /// ภาพซับ (PGS VobSub) · ซับตัวหนังสือเป็น false
    pub image: bool,
    /// รายละเอียดที่ขึ้นในเมนูเลือกแทร็ก (BUGS ข้อ 175.86 175.88) · ไฟล์ไม่บอกเป็น 0
    pub channels: i64,
    pub samplerate: i64,
    pub bitrate: i64,
    pub default: bool,
    pub forced: bool,
}

/// ค่าตั้งการเล่นวิดีโอของหน้าดูหนัง ตั้งในหน้าตั้งค่าหัวข้อการเล่นวิดีโอ (BUGS ข้อ 256.1)
/// alang slang รหัสภาษาแบบ mpv คั่นด้วยจุลภาค เช่น "jpn,ja" ว่าง = ตามไฟล์ · sub_off ปิดซับไว้ก่อน
/// hwdec ถอดรหัสด้วยการ์ดจอ · hdr_pass ส่งภาพ HDR ให้จอ HDR ตรง ไม่แปลงเป็นภาพปกติ · sub_scale ขนาดซับ 0.5 ถึง 2 เท่า · fill ภาพเต็มกรอบตัดขอบ
#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct WatchPrefs {
    #[serde(default)]
    pub alang: String,
    #[serde(default)]
    pub slang: String,
    #[serde(default)]
    pub sub_off: bool,
    #[serde(default = "yes")]
    pub hwdec: bool,
    #[serde(default)]
    pub hdr_pass: bool,
    #[serde(default = "one")]
    pub sub_scale: f64,
    #[serde(default)]
    pub fill: bool,
}

/// ตรงกับที่ serde ให้เมื่อหน้าจอไม่ส่งช่องนั้นมา
impl Default for WatchPrefs {
    fn default() -> Self {
        Self {
            alang: String::new(),
            slang: String::new(),
            sub_off: false,
            hwdec: yes(),
            hdr_pass: false,
            sub_scale: one(),
            fill: false,
        }
    }
}

fn yes() -> bool {
    true
}
fn one() -> f64 {
    1.0
}

/// รหัสภาษาที่ส่งให้ mpv ได้ เฉพาะตัวอักษรอังกฤษเล็กกับจุลภาค ไม่เกิน 32 ตัว ไม่ตรงคืนว่าง (ตามไฟล์)
fn lang_list(s: &str) -> String {
    if s.len() <= 32 && s.chars().all(|c| c.is_ascii_lowercase() || c == ',') {
        s.to_string()
    } else {
        String::new()
    }
}

/// ค่า mpv ของค่าตั้งการเล่นวิดีโอ · หน้าแก้ซับเรียกด้วยค่าตั้งต้นเพื่อคืนค่า (mpv ตัวเดียวกัน)
pub fn prefs_props(p: &WatchPrefs) -> Vec<(&'static str, String)> {
    vec![
        ("alang", lang_list(&p.alang)),
        ("slang", lang_list(&p.slang)),
        (
            "hwdec",
            if p.hwdec {
                "auto-safe".into()
            } else {
                "no".into()
            },
        ),
        (
            "target-colorspace-hint",
            if p.hdr_pass {
                "yes".into()
            } else {
                "no".into()
            },
        ),
        (
            "sub-scale",
            format!(
                "{:.2}",
                if p.sub_scale.is_finite() {
                    p.sub_scale.clamp(0.5, 2.0)
                } else {
                    1.0
                }
            ),
        ),
        ("panscan", if p.fill { "1.0".into() } else { "0.0".into() }),
        // หน้าดูหนังโหลดไฟล์ซับข้างไฟล์หนังที่ชื่อมีชื่อหนังอยู่ เช่น ชื่อหนัง.JPSC.ass (BUGS ข้อ 269 · หน้าแก้ซับปิดไว้ ดู default_props)
        ("sub-auto", "fuzzy".into()),
        // ไฟล์เสียงแยกข้างไฟล์หนัง เช่น ชื่อหนัง.mka แบบ MPC-HC (BUGS ข้อ 269.1 พี่กันบอก "มันมีไฟล์เสียงเเยกด้วยมันก็ไม่อ่าน")
        ("audio-file-auto", "fuzzy".into()),
    ]
}

/// ค่าตั้งต้นของ mpv ที่หน้าแก้ซับใช้ (ตรงกับ mpvplay load)
pub fn default_props() -> Vec<(&'static str, String)> {
    prefs_props(&WatchPrefs::default())
        .into_iter()
        .map(|(k, v)| {
            if k == "sub-auto" || k == "audio-file-auto" {
                (k, "no".to_string())
            } else {
                (k, v)
            }
        })
        .collect()
}

/// ซับที่เป็นภาพ อ่านชนิดจาก codec ของ mpv
pub fn image_codec(codec: &str) -> bool {
    matches!(
        codec,
        "hdmv_pgs_subtitle"
            | "pgssub"
            | "dvd_subtitle"
            | "dvdsub"
            | "dvb_subtitle"
            | "dvbsub"
            | "xsub"
    )
}

fn tracks_of(m: &Mpv) -> Vec<WatchTrack> {
    let n: i64 = m
        .get("track-list/count")
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);
    (0..n)
        .filter_map(|i| {
            let g = |k: &str| m.get(&format!("track-list/{i}/{k}")).unwrap_or_default();
            let kind = g("type");
            if kind != "audio" && kind != "sub" {
                return None;
            }
            let codec = g("codec");
            Some(WatchTrack {
                id: g("id").parse().ok()?,
                image: image_codec(&codec),
                kind,
                title: g("title"),
                lang: g("lang"),
                codec,
                external: g("external") == "yes",
                ext: Path::new(&g("external-filename"))
                    .extension()
                    .map(|e| e.to_string_lossy().to_lowercase())
                    .unwrap_or_default(),
                selected: g("selected") == "yes",
                channels: g("demux-channel-count").parse().unwrap_or(0),
                samplerate: g("demux-samplerate").parse().unwrap_or(0),
                bitrate: g("demux-bitrate").parse().unwrap_or(0),
                default: g("default") == "yes",
                forced: g("forced") == "yes",
            })
        })
        .collect()
}

/// เปิดหนังที่เวลา t0 (วินาทีนับจาก start_time ของไฟล์) พร้อมซับที่จับคู่ไว้ (subs ที่อยู่ไฟล์) · aid sid เลขแทร็กที่เลือกไว้ ไม่ส่ง = ตามไฟล์
/// วางภาพตรงกรอบ x y w h · play false เปิดแล้วหยุดไว้ที่ t0 · คืนรายการแทร็ก
/// หน้าจอส่ง { req: {...} } (BUGS ข้อ 983)
#[derive(Deserialize)]
pub struct WatchOpenReq {
    movie: String,
    t0: f64,
    subs: Vec<String>,
    aid: Option<i64>,
    sid: Option<i64>,
    x: i32,
    y: i32,
    w: i32,
    h: i32,
    volume: f64,
    play: bool,
    prefs: Option<WatchPrefs>,
}

/// หนังที่เปิดแล้ว
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct WatchOpened {
    pub tracks: Vec<WatchTrack>,
    /// ชื่อไฟล์ซับที่จับคู่ไว้แต่ใส่ไม่ได้ ไฟล์หายหรือเสีย (BUGS ข้อ 1534)
    pub lost: Vec<String>,
}

/// ใส่ซับที่จับคู่ไว้ทีละไฟล์ คืนชื่อไฟล์ที่ใส่ไม่ได้ เดิมข้ามเงียบ ๆ หนังขึ้นมาโดยไม่มีซับ
fn lost_subs(subs: &[String], put: &dyn Fn(&str) -> Result<(), String>) -> Vec<String> {
    let mut lost = vec![];
    for path in subs {
        let file = Path::new(path);
        let why = if file.is_file() {
            put(path).err()
        } else {
            Some("หาไฟล์ไม่เจอ".into())
        };
        if let Some(why) = why {
            crate::app::actlog::note("ใส่ซับที่จับคู่ไว้ไม่ได้", &format!("{path} {why}"));
            lost.push(
                file.file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .into(),
            );
        }
    }
    lost
}

#[tauri::command]
pub async fn mpv_watch_open(app: AppHandle, req: WatchOpenReq) -> Result<WatchOpened, String> {
    let WatchOpenReq {
        movie,
        t0,
        subs,
        aid,
        sid,
        x,
        y,
        w,
        h,
        volume,
        play,
        prefs,
    } = req;
    let prefs = prefs.unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || {
        if !Path::new(&movie).exists() {
            return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string());
        }
        let _one = PLAY.lock().map_err(|_| "ตัวเล่น mpv ค้าง".to_string())?;
        let m = match cur() {
            Some(m) => m,
            None => {
                let m = load(&app)?;
                *slot().lock().map_err(|_| "ตัวเล่น mpv ค้าง".to_string())? = Some(m);
                m
            }
        };
        m.set("pause", "yes")?;
        m.set("volume", &format!("{:.1}", volume.clamp(0.0, 200.0)))?;
        m.view(0.0, 0.0, 0.0);
        // ซับที่หน้าแก้ซับใส่ไว้หายไปพร้อมไฟล์เดิม
        *SUB_ID.lock().map_err(|_| "ตัวเล่น mpv ค้าง".to_string())? = None;
        m.aim(&movie, t0.max(0.0));
        m.set("start", &format!("{:.4}", t0.max(0.0)))?;
        m.set("sid", "auto")?;
        m.set("aid", "auto")?;
        // ค่าตั้งการเล่นวิดีโอ ตั้งก่อนเปิดไฟล์ mpv เลือกแทร็กตามภาษาที่ตั้งเอง (BUGS ข้อ 256.1)
        let speed = *SPEED.lock_or_recover();
        for (k, v) in prefs_props(&prefs).into_iter().chain(fresh_props(speed)) {
            let _ = m.set(k, &v);
        }
        if !open_new(&m, &movie) {
            return Err("mpv เปิดไฟล์หนังไม่สำเร็จ".into());
        }
        let lost = lost_subs(&subs, &|path| m.command(&["sub-add", path, "auto"]));
        let pick = |name: &str, value: &str| {
            if let Err(why) = m.set(name, value) {
                crate::app::actlog::note("เลือกแทร็กตอนเปิดหนังไม่ได้", &format!("{name} {value} {why}"));
            }
        };
        if let Some(a) = aid {
            pick("aid", &a.to_string());
        }
        match sid {
            Some(0) => pick("sid", "no"),
            Some(s) => pick("sid", &s.to_string()),
            None if prefs.sub_off => pick("sid", "no"),
            None => {}
        }
        place(m.wnd, x, y, w, h, true);
        if play {
            m.set("pause", "no")?;
        }
        start_dog(&app);
        let tracks = tracks_of(&m);
        Ok(WatchOpened { tracks, lost })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// แทร็กเสียงและซับของไฟล์ที่เปิดอยู่
#[tauri::command(async)]
pub fn mpv_watch_tracks() -> Vec<WatchTrack> {
    cur().map(|m| tracks_of(&m)).unwrap_or_default()
}

/// เลือกแทร็ก kind "audio" | "sub" · id 0 คือปิดซับหรือปิดเสียง
#[tauri::command(async)]
pub fn mpv_watch_track(kind: &str, id: i64) -> Result<(), String> {
    let m = cur().ok_or("ยังไม่ได้เปิดหนัง")?;
    match (kind, id) {
        ("sub", 0) => m.set("sid", "no"),
        ("sub", i) => m.set("sid", &i.to_string()),
        // id 0 ของเสียงคือปิดเสียง (BUGS ข้อ 275 พี่กันสั่ง "ต้องมีปุ่มปิดเสียงด้วย")
        ("audio", 0) => m.set("aid", "no"),
        ("audio", i) => m.set("aid", &i.to_string()),
        _ => Err("ชนิดแทร็กไม่ถูกต้อง".into()),
    }
}

/// เปิดไฟล์ซับจากเครื่องมาใส่หนังที่เล่นอยู่ แล้วเลือกแทร็กนั้นเลย (BUGS ข้อ 269 พี่กันถาม "ทำไมไม่มีเมนูเปิดซับ")
#[tauri::command(async)]
pub fn mpv_watch_sub_add(path: &str) -> Result<Vec<WatchTrack>, String> {
    let m = cur().ok_or("ยังไม่ได้เปิดหนัง")?;
    if !Path::new(&path).is_file() {
        return Err("หาไฟล์ซับไม่เจอ".into());
    }
    m.command(&["sub-add", path, "select"])?;
    Ok(tracks_of(&m))
}

/// เล่นหรือหยุด
#[tauri::command(async)]
pub fn mpv_watch_pause(paused: bool) -> Result<(), String> {
    cur()
        .ok_or("ยังไม่ได้เปิดหนัง")?
        .set("pause", if paused { "yes" } else { "no" })
}

/// ความเร็วที่หน้าดูหนังตั้งไว้ ค้างข้ามเรื่องโดยตั้งใจ · จำที่นี่เพราะหน้าแก้ซับใช้ mpv ตัวเดียวกันและเล่นความเร็วปกติเสมอ
static SPEED: Mutex<f64> = Mutex::new(1.0);

/// ค่าที่ค้างข้ามหน้าได้ ตั้งก่อนเปิดไฟล์ทุกครั้งทั้งสองหน้า · เดิมซับทุกเรื่องในหน้าดูหนังเหลื่อมเท่าที่หน้าแก้ซับตั้งไว้ (BUGS ข้อ 1526)
pub(super) fn fresh_props(speed: f64) -> Vec<(&'static str, String)> {
    let mut props = vec![("sub-delay", "0".to_string())];
    props.extend(speed_props(speed));
    props
}

/// ค่า mpv ของความเร็วนี้ · เร่งเกินสองเท่าให้ข้ามเฟรมตั้งแต่ตอนถอด เครื่องจะได้ทันที่ 16 เท่า (BUGS ข้อ 1229)
fn speed_props(speed: f64) -> [(&'static str, String); 2] {
    let speed = if speed.is_finite() { speed } else { 1.0 };
    let drop = if speed > 2.0 { "decoder+vo" } else { "vo" };
    [
        ("framedrop", drop.to_string()),
        ("speed", format!("{:.2}", speed.clamp(0.1, 16.0))),
    ]
}

/// ความเร็วการเล่น 0.25 ถึง 2 เท่า จากเมนูคลิกขวาหน้าดูหนัง (BUGS ข้อ 177.8) · 4 ถึง 16 เท่าจากหน้าติดแท็ก
#[tauri::command(async)]
pub fn mpv_watch_speed(speed: f64) -> Result<(), String> {
    let mpv = cur().ok_or("ยังไม่ได้เปิดหนัง")?;
    *SPEED.lock_or_recover() = speed;
    for (name, value) in speed_props(speed) {
        mpv.set(name, &value)?;
    }
    Ok(())
}

/// ไปเวลา t วินาทีของไฟล์ · exact ตรงเฟรม (ช้ากว่า) ไม่งั้นไป keyframe ใกล้สุด ตอนลากเส้นเวลา
#[tauri::command(async)]
pub fn mpv_watch_seek(t: f64, exact: bool) -> Result<(), String> {
    let m = cur().ok_or("ยังไม่ได้เปิดหนัง")?;
    let t = t.max(0.0);
    if exact {
        m.aim(&m.get("path").unwrap_or_default(), t);
    }
    m.command(&[
        "seek",
        &format!("{t:.4}"),
        if exact {
            "absolute+exact"
        } else {
            "absolute+keyframes"
        },
    ])
}

/// เดินหน้า (dir 1) หรือถอยหลัง (dir -1) ทีละเฟรม หยุดไว้ที่เฟรมนั้น
#[tauri::command(async)]
pub fn mpv_watch_step(dir: i32) -> Result<(), String> {
    let m = cur().ok_or("ยังไม่ได้เปิดหนัง")?;
    // ถอยหนึ่งเฟรม mpv ก็กระโดดเหมือนกัน
    if let Some(t) = m.get("time-pos").and_then(|t| t.parse().ok()) {
        m.aim(&m.get("path").unwrap_or_default(), t);
    }
    m.command(&[if dir < 0 {
        "frame-back-step"
    } else {
        "frame-step"
    }])
}

/// ภาพนิ่งที่เก่ากว่านี้ไม่มีใครแสดงแล้ว ลบได้
const STILL_LIFE: Duration = Duration::from_secs(30);

/// ภาพนิ่งรอบเก่าในโฟลเดอร์แคช · ภาพที่เพิ่งถ่ายอาจเป็นของคำขอที่ซ้อนกันอยู่ ห้ามแตะ (BUGS ข้อ 1534)
fn old_stills(root: &Path) -> Vec<PathBuf> {
    let old = |e: &std::fs::DirEntry| {
        let made = e.metadata().and_then(|m| m.modified()).ok();
        made.and_then(|t| t.elapsed().ok())
            .is_some_and(|age| age > STILL_LIFE)
    };
    let all = std::fs::read_dir(root).into_iter().flatten().flatten();
    all.filter(|e| e.file_name().to_string_lossy().starts_with("still-") && old(e))
        .map(|e| e.path())
        .collect()
}

/// ไฟล์ JPG เขียนครบแล้ว จบด้วย FF D9 · อ่านแค่สองไบต์ท้าย ไม่อ่านทั้งภาพทุกรอบที่ถาม
fn jpg_whole(path: &Path) -> bool {
    use std::io::{Read, Seek, SeekFrom};
    let end = || {
        let mut file = std::fs::File::open(path)?;
        let size = file.seek(SeekFrom::End(0))?;
        let mut end = [0u8; 2];
        file.seek(SeekFrom::Start(size.saturating_sub(2)))?;
        file.read_exact(&mut end)?;
        std::io::Result::Ok(size > 4 && end == [0xFF, 0xD9])
    };
    end().unwrap_or(false)
}

/// ถ่ายภาพที่ mpv วาดอยู่ (รวมซับที่เห็น) ลงไฟล์ชั่วคราวในโฟลเดอร์แคชของหน้าเฟรม ภาพรอบเก่าลบทิ้งหลังได้ภาพใหม่ · คืนที่อยู่ไฟล์
#[tauri::command]
pub async fn mpv_still(app: AppHandle) -> Result<String, String> {
    let root = crate::grab::full::cache_root(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let m = cur().ok_or("ยังไม่ได้เปิดหนัง")?;
        std::fs::create_dir_all(&root).map_err(|e| e.to_string())?;
        // ภาพนิ่งเป็น JPG เล็กและเขียนเร็วกว่า PNG ราว 7.8 MB ของหนัง 1080p (BUGS ข้อ 175.34)
        let p = root.join(format!(
            "still-{}.jpg",
            crate::cover::poster_image::unique()
        ));
        m.command(&["screenshot-to-file", &p.to_string_lossy(), "subtitles"])?;
        let t = Instant::now();
        // รอจน mpv เขียนไฟล์ครบ · เดิมส่งกลับทันทีที่ไฟล์โผล่ หน้าจอได้ไฟล์ครึ่งเดียวแล้วกรอบดำ
        while !jpg_whole(&p) {
            if t.elapsed() > Duration::from_secs(3) {
                let _ = std::fs::remove_file(&p);
                return Err("ถ่ายภาพจาก mpv ไม่ได้".into());
            }
            std::thread::sleep(Duration::from_millis(15));
        }
        for old in old_stills(&root) {
            let _ = std::fs::remove_file(old);
        }
        Ok(p.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "mpvwatch_tests.rs"]
mod tests;

/// ตัวเฝ้าหน้าดูหนัง (แยกไฟล์ BUGS ข้อ 977.4)
#[path = "mpvwatch_dog.rs"]
mod dog;
pub use dog::*;
