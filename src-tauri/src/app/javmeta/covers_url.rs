//! หารหัสภายในจากลิงก์ปก FANZA รหัสปกกล่องดีวีดีที่จะลอง และโหลดรูปปก · แยกจาก covers.rs ให้ต่ำกว่า 450 บรรทัด (BUGS ข้อ 444.1) เนื้อเดิมไม่แก้
use std::fs;
use std::path::Path;

use tauri::AppHandle;

use super::fetch::{BROWSER_UA, download_with};
use super::{pace, prefix};

/// รหัสภายในจากลิงก์ปกของ FANZA pics.dmm.co.jp/digital/video/<cid>/<cid>pl.jpg
pub(super) fn cid_in_url(url: &str) -> Option<String> {
    for key in ["/digital/video/", "/mono/movie/adult/"] {
        if let Some(i) = url.find(key) {
            let rest = &url[i + key.len()..];
            return rest
                .split(['/', '?', '#'])
                .next()
                .filter(|s| !s.is_empty())
                .map(str::to_string);
        }
    }
    None
}

/// รหัสภายในของปกกล่องดีวีดีที่จะลอง · ดีวีดีมักใช้เลขเดิมไม่เติมศูนย์ เช่น snos331 · บางค่ายเติมเหมือนฉบับดาวน์โหลด
pub(super) fn dvd_cids(app: &AppHandle, code: &str, digital_cid: Option<&str>) -> Vec<String> {
    let label = code
        .trim()
        .rsplit_once('-')
        .map(|(l, _)| l.to_string())
        .unwrap_or_default();
    let p = prefix::lookup(app, &label).unwrap_or_default();
    dvd_cids_with(&p, code, digital_cid)
}

/// รหัสปกดีวีดีจากเลขค่ายที่รู้แล้ว · ชื่อค่ายต้องเป็นตัวอักษรตัวเลข เลขเรื่องต้องเป็นตัวเลขล้วน (FC2-PPV-123456 SSIS- ไม่สร้าง · Gemini ชี้ BUGS ข้อ 546)
pub(crate) fn dvd_cids_with(p: &str, code: &str, digital_cid: Option<&str>) -> Vec<String> {
    let Some((label, num)) = code
        .trim()
        .to_ascii_uppercase()
        .rsplit_once('-')
        .map(|(l, n)| (l.to_ascii_lowercase(), n.to_string()))
    else {
        return vec![];
    };
    if label.is_empty()
        || !label.bytes().all(|b| b.is_ascii_alphanumeric())
        || num.is_empty()
        || !num.bytes().all(|b| b.is_ascii_digit())
    {
        return vec![];
    }
    let mut out = vec![format!("{p}{label}{num}")];
    let padded = format!("{p}{label}{num:0>5}");
    if !out.contains(&padded) {
        out.push(padded);
    }
    if let Some(d) = digital_cid.map(str::trim)
        && !d.is_empty()
        && !out.iter().any(|c| c == d)
    {
        out.push(d.to_string());
    }
    out
}

/// ขนาดรูปจากเนื้อไฟล์ ไม่เชื่อนามสกุล · เว็บส่งรูป PNG มาในลิงก์ .jpg โปรแกรมเก็บเป็น .jpg แล้วตัวอ่านที่ดูนามสกุลอ่านไม่ได้
/// ปก FC2-PPV-4926693 ขึ้นว่าโหลดปกไม่ได้ Illegal start bytes 8950 (BUGS ข้อ 583.6 แคลร์เจอตอนลองหน้าตรวจทานปกบนโปรแกรมจริง)
pub(crate) fn image_dims(p: impl AsRef<Path>) -> image::ImageResult<(u32, u32)> {
    image::ImageReader::open(p)?
        .with_guessed_format()?
        .into_dimensions()
}

/// โหลดแล้วเช็กว่าเป็นปกจริง · รูปเล็กแนวตั้งตอนขอปกใหญ่คือรูปแทนที่ Now Printing
pub(super) fn fetch_image(
    url: &str,
    dest: &Path,
    proxy: &str,
    want_wide: bool,
) -> Result<Option<(u32, u32)>, String> {
    // รูปชั่วคราว Now Printing ไม่โหลด (เดิมโหลดมาแล้วลบ · Gemini ชี้ BUGS ข้อ 546)
    let low = url.to_ascii_lowercase();
    if low.contains("now_printing") || low.contains("nowprinting") {
        return Ok(None);
    }
    // ส่งชื่อเบราว์เซอร์กับหน้าที่มา เว็บที่กันการดึงรูป (JavBus) ไม่ตอบ 403 · ได้ทางสำรอง Cloudflare ด้วย (เดิม download_file บอกว่าเป็น Medikammer · Gemini ชี้ BUGS ข้อ 546)
    let referer = super::actors::referer_of(url);
    pace::call("pics", || {
        download_with(url, dest, proxy, BROWSER_UA, referer.as_deref())
    })?;
    checked(dest, want_wide)
}

/// คัดลอกรูปที่โหลดไว้ในเครื่องแทนการโหลด แล้วตรวจแบบเดียวกับรูปที่โหลด (BUGS ข้อ 953.1 พี่กัน "รูปเราโหลดมาหมดเเล้วนี่")
pub(super) fn copy_image(
    src: &Path,
    dest: &Path,
    want_wide: bool,
) -> Result<Option<(u32, u32)>, String> {
    fs::copy(src, dest).map_err(|e| format!("คัดลอกรูป {} ไม่ได้ {e}", src.display()))?;
    checked(dest, want_wide)
}

/// เช็กว่าไฟล์ที่ได้เป็นปกจริง · รูปเล็กแนวตั้งตอนขอปกใหญ่คือรูปแทนที่ Now Printing
fn checked(dest: &Path, want_wide: bool) -> Result<Option<(u32, u32)>, String> {
    // อ่านขนาดไม่ได้ (หน้า HTML ผิดพลาดหรือไฟล์เสีย) ลบทิ้ง ไม่ค้างบนดิสก์
    let dims = match image_dims(dest) {
        Ok(d) => d,
        Err(e) => {
            let _ = fs::remove_file(dest);
            return Err(format!("อ่านขนาดรูปไม่ได้ {e}"));
        }
    };
    if want_wide && dims.0 < 300 && dims.0 <= dims.1 {
        let _ = fs::remove_file(dest);
        return Ok(None);
    }
    Ok(Some(dims))
}

/// ลิงก์ปกเล็ก (ps) จากลิงก์ปกใหญ่ (pl) ของ FANZA · ปกจากที่เก็บรูปใหญ่ใช้ปกเล็กคู่กันที่อยู่ที่เดียวกัน (BUGS ข้อ 738)
pub(super) fn ps_url(pl: &str) -> Option<String> {
    (pl.contains("pics.dmm.co.jp") || pl.contains("awsimgsrc.dmm.co.jp"))
        .then(|| pl.replace("pl.jpg", "ps.jpg"))
        .filter(|u| u != pl)
}
