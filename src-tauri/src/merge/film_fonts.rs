//! ฟอนต์ที่ซับ ASS เรียกแต่หนังไม่ได้แนบมา ทั้งซับที่กำลังจะใส่และซับที่อยู่ในหนังแล้ว (BUGS ข้อ 1509 · รายงานตรวจรวมข้อ 170)
//! ชื่อฟอนต์ในหนังอ่านจากไฟล์ฟอนต์ที่ดึงออกมาจริง ไม่ใช่ชื่อไฟล์แนบ · ใช้ร่วมกันสามที่ หน้าเสียงและซับ หน้าแก้ซับ และงาน encode
use super::*;
use crate::app::lock::LockExt;
use crate::subtitle::fonts::{Face, FontHit, FontWant, ass_font_wants, find_styled, font_faces};

/// ดึงซับทุกแทร็กต้องอ่านทั้งไฟล์ หนังใหญ่บนฮาร์ดดิสก์ใช้หลายนาที
const READ_ALL: Duration = Duration::from_secs(1800);

/// ฟอนต์ที่ขาดของซับ ASS หนึ่งแทร็ก · file ว่างคือหาในเครื่องไม่เจอ
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TrackFonts {
    pub tid: u64,
    pub fonts: Vec<FontHit>,
}

/// อ่านซับแค่ไหน · หัวซับมีสไตล์ครบและได้ทันที · ทั้งไฟล์ถึงเจอฟอนต์ที่เปลี่ยนกลางบรรทัดด้วยคำสั่ง \fn
#[derive(Clone, Copy, PartialEq)]
pub enum Depth {
    Header,
    Whole,
}

fn held_faces(tools: &Path, work: &Path, movie: &Path) -> Result<Vec<Face>, String> {
    let Some(dir) = crate::subtitle::subshot::movie_fonts(tools, work, movie)? else {
        return Ok(vec![]);
    };
    let faces = std::fs::read_dir(&dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.file_name() != ".ok")
        .flat_map(|e| font_faces(&e.path()))
        .collect();
    Ok(faces)
}

fn lacking(movie: &Path, wants: Vec<FontWant>, have: &[Face]) -> Vec<FontHit> {
    // หนังมีแค่ตัวปกติ แต่ซับใช้ตัวหนา ตัวหนายังนับว่าขาด (AUDIT-2026-12-12 ข้อ 24)
    let missing: Vec<FontWant> = wants
        .into_iter()
        .filter(|w| !have.iter().any(|f| w.matches(f)))
        .collect();
    if missing.is_empty() {
        return vec![];
    }
    find_styled(movie, &missing)
}

/// ฟอนต์ที่ซับซึ่งจะใส่เข้าหนังเรียก แต่ยังไม่มีในไฟล์แนบของหนัง (BUGS ข้อ 114)
pub fn missing_fonts(
    tools: &Path,
    work: &Path,
    movie: &Path,
    sub_text: &str,
) -> Result<Vec<FontHit>, String> {
    let wants = ass_font_wants(sub_text);
    if wants.is_empty() {
        return Ok(vec![]);
    }
    Ok(lacking(movie, wants, &held_faces(tools, work, movie)?))
}

/// ฟอนต์ที่ขาดของซับ ASS ที่อยู่ในหนังแล้ว ทีละแทร็ก · แทร็กที่ครบไม่คืนมา · only แทร็กที่สนใจ ว่างคือทุกแทร็ก
pub fn film_fonts(
    tools: &Path,
    work: &Path,
    movie: &Path,
    only: &[u64],
    depth: Depth,
    stop: &dyn Fn() -> bool,
) -> Result<Vec<TrackFonts>, String> {
    let mut subs = ass_headers(&mkv_json(tools, movie)?);
    subs.retain(|(tid, _)| only.is_empty() || only.contains(tid));
    if subs.is_empty() {
        return Ok(vec![]);
    }
    if depth == Depth::Whole {
        subs = whole_subs(tools, work, movie, &subs, stop)?;
    }
    let have = held_faces(tools, work, movie)?;
    Ok(subs
        .into_iter()
        .map(|(tid, text)| TrackFonts {
            tid,
            fonts: lacking(movie, ass_font_wants(&text), &have),
        })
        .filter(|t| !t.fonts.is_empty())
        .collect())
}

/// หัวของซับ ASS ทุกแทร็ก mkvmerge ส่งมาเป็นเลขฐานสิบหก
fn ass_headers(mk: &Value) -> Vec<(u64, String)> {
    mk["tracks"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|t| {
            let p = &t["properties"];
            matches!(p["codec_id"].as_str()?, "S_TEXT/ASS" | "S_TEXT/SSA").then_some(())?;
            let head = unhex(p["codec_private_data"].as_str().unwrap_or(""));
            Some((
                t["id"].as_u64()?,
                String::from_utf8_lossy(&head).into_owned(),
            ))
        })
        .collect()
}

fn unhex(s: &str) -> Vec<u8> {
    let digit = |b: u8| char::from(b).to_digit(16).unwrap_or(0) as u8;
    let (pairs, _) = s.as_bytes().as_chunks::<2>();
    pairs
        .iter()
        .map(|[a, b]| digit(*a) << 4 | digit(*b))
        .collect()
}

/// เนื้อซับทั้งแทร็ก ดึงทุกแทร็กในการอ่านรอบเดียว
fn whole_subs(
    tools: &Path,
    work: &Path,
    movie: &Path,
    subs: &[(u64, String)],
    stop: &dyn Fn() -> bool,
) -> Result<Vec<(u64, String)>, String> {
    let mark = crate::cover::poster_image::unique();
    let files: Vec<_> = subs
        .iter()
        .map(|(tid, _)| {
            (
                *tid,
                scopeguard(work.join(format!("fontscan-{mark}-{tid}.ass"))),
            )
        })
        .collect();
    let mut args: Vec<OsString> = vec![movie.into(), "tracks".into()];
    args.extend(files.iter().map(|(tid, f)| {
        let mut a = OsString::from(format!("{tid}:"));
        a.push(f.path());
        a
    }));
    let from = Instant::now();
    let enough = || stop() || from.elapsed() > READ_ALL;
    match run_live(tools, "mkvextract", &args, &enough, &mut |_| {})? {
        Run::Done(status, _) if tool_succeeded("mkvextract", &status) => {}
        Run::Cancelled => return Err("หยุดหาฟอนต์ของซับก่อนอ่านจบ".into()),
        Run::Done(..) => return Err("ดึงซับจากหนังมาหาชื่อฟอนต์ไม่ได้".into()),
    }
    files
        .iter()
        .map(|(tid, f)| {
            let b = std::fs::read(f.path()).map_err(|e| e.to_string())?;
            Ok((*tid, crate::subtitle::subs::decode_text(&b).0))
        })
        .collect()
}

#[tauri::command]
pub async fn remux_fonts(
    app: AppHandle,
    movie: String,
    text: String,
) -> Result<Vec<FontHit>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (tools, work) = tools_of(&app)?;
        std::fs::create_dir_all(&work).map_err(|e| e.to_string())?;
        missing_fonts(&tools, &work, Path::new(&movie), &text)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ตัวหาฟอนต์ของหนังที่เปิดอยู่ มีได้ทีละตัว · เปิดเรื่องใหม่แล้วตัวเก่าหยุด
/// เดิมเปิดไล่ดูห้าเรื่อง ตัวอ่านทั้งเรื่องห้าตัวแย่งหัวอ่านดิสก์กัน (BUGS ข้อ 1526)
#[derive(Default)]
struct Hunt(Mutex<Option<Arc<AtomicBool>>>);

static HUNT: Hunt = Hunt(Mutex::new(None));

impl Hunt {
    /// ตัวใหม่เริ่ม ตัวเก่าหยุด · None คือเปิดเรื่องใหม่แต่ยังไม่ต้องอ่านทั้งเรื่อง
    fn start(&self, stop: Option<Arc<AtomicBool>>) {
        let old = std::mem::replace(&mut *self.0.lock_or_recover(), stop);
        if let Some(old) = old {
            old.store(true, Ordering::SeqCst);
        }
    }
}

/// ฟอนต์ที่ขาดของซับในหนังที่เปิดอยู่ · หน้าจอถามสองรอบ หัวซับก่อนแล้วค่อยทั้งไฟล์ · กดรวมระหว่างนั้น ตัวอ่านหลีกทางให้
#[tauri::command]
pub async fn merge_film_fonts(
    app: AppHandle,
    movie: String,
    whole: bool,
) -> Result<Vec<TrackFonts>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (tools, work) = tools_of(&app)?;
        std::fs::create_dir_all(&work).map_err(|e| e.to_string())?;
        let film = Path::new(&movie);
        if !whole {
            HUNT.start(None);
            return film_fonts(&tools, &work, film, &[], Depth::Header, &|| false);
        }
        let (_open, stop) = crate::app::reading::side_job(&movie, "กำลังหาฟอนต์ของซับ");
        HUNT.start(Some(stop.clone()));
        let stop = || stop.load(Ordering::SeqCst);
        film_fonts(&tools, &work, film, &[], Depth::Whole, &stop)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
#[path = "film_fonts_tests.rs"]
mod tests;
