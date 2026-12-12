//! หารหัสภายในจากลิงก์ปก FANZA รหัสปกกล่องดีวีดีที่จะลอง และโหลดรูปปก · แยกจาก covers.rs ให้ต่ำกว่า 450 บรรทัด (BUGS ข้อ 444.1) เนื้อเดิมไม่แก้
use std::fs;
use std::path::Path;

use tauri::AppHandle;

use super::fetch::download_file;
use super::{pace, prefix};

/// รหัสภายในจากลิงก์ปกของ FANZA pics.dmm.co.jp/digital/video/<cid>/<cid>pl.jpg
pub(super) fn cid_in_url(url: &str) -> Option<String> {
    for key in ["/digital/video/", "/mono/movie/adult/"] {
        if let Some(i) = url.find(key) {
            let rest = &url[i + key.len()..];
            return rest.split('/').next().filter(|s| !s.is_empty()).map(str::to_string);
        }
    }
    None
}

/// รหัสภายในของปกกล่องดีวีดีที่จะลอง · ดีวีดีมักใช้เลขเดิมไม่เติมศูนย์ เช่น snos331 · บางค่ายเติมเหมือนฉบับดาวน์โหลด
pub(super) fn dvd_cids(app: &AppHandle, code: &str, digital_cid: Option<&str>) -> Vec<String> {
    let Some((label, num)) = code.trim().to_ascii_uppercase().rsplit_once('-').map(|(l, n)| (l.to_ascii_lowercase(), n.to_string())) else { return vec![] };
    let p = prefix::lookup(app, &label).unwrap_or_default();
    let mut out = vec![format!("{p}{label}{num}")];
    let padded = format!("{p}{label}{num:0>5}");
    if !out.contains(&padded) { out.push(padded); }
    if let Some(d) = digital_cid
        && !out.iter().any(|c| c == d)
    {
        out.push(d.to_string());
    }
    out
}

/// โหลดแล้วเช็กว่าเป็นปกจริง · รูปเล็กแนวตั้งตอนขอปกใหญ่คือรูปแทนที่ Now Printing
pub(super) fn fetch_image(url: &str, dest: &Path, proxy: &str, want_wide: bool) -> Result<Option<(u32, u32)>, String> {
    pace::call("pics", || download_file(url, dest, proxy))?;
    let dims = image::image_dimensions(dest).map_err(|e| format!("อ่านขนาดรูปไม่ได้ {e}"))?;
    if url.contains("now_printing") || (want_wide && dims.0 < 300 && dims.0 <= dims.1) {
        let _ = fs::remove_file(dest);
        return Ok(None);
    }
    Ok(Some(dims))
}

/// ลิงก์ปกเล็ก (ps) จากลิงก์ปกใหญ่ (pl) ของ FANZA
pub(super) fn ps_url(pl: &str) -> Option<String> {
    pl.contains("pics.dmm.co.jp").then(|| pl.replace("pl.jpg", "ps.jpg")).filter(|u| u != pl)
}
