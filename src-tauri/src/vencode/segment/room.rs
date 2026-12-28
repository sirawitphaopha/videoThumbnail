//! แรมที่เหลือพอเปิดอีกท่อนไหม (BUGS ข้อ 1164) · ภาพ 4K ท่อนเดียวใช้หลาย GB เปิดเกินแล้วเครื่องย้ายแรมลงดิสก์ ช้ากว่าทำทีละท่อน
//! ถามผ่าน PowerShell ตัวถามตรงของ Windows ต้องใช้โค้ด unsafe · ใช้หนึ่งวินาที ถามก่อนเริ่มท่อนที่สองขึ้นไปเท่านั้น ท่อนหนึ่งยาวหลายนาที
use std::path::PathBuf;
use std::time::Duration;

use crate::app::tools::run_tool_timeout;
use crate::vencode::args::VideoJob;

const ASK: &str = "(Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory";
/// เหลือให้ Windows กับโปรแกรมอื่น
const SPARE: u64 = 1 << 30;

/// แรมว่าง ไบต์ · ถามไม่ได้คือไม่รู้
pub(in crate::vencode) fn free() -> Option<u64> {
    let windows = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
    let shell = PathBuf::from(windows).join("System32\\WindowsPowerShell\\v1.0");
    let args = ["-NoProfile", "-NonInteractive", "-Command", ASK];
    let said = run_tool_timeout(&shell, "powershell", args, Duration::from_secs(20)).ok()?;
    kilobytes(&String::from_utf8_lossy(&said.stdout))
}

fn kilobytes(said: &str) -> Option<u64> {
    said.trim().parse::<u64>().ok()?.checked_mul(1024)
}

/// พอเปิดเพิ่มอีก more ท่อน ท่อนละ each ไบต์ · ไม่รู้ว่าแรมว่างเท่าไรถือว่าพอ
pub(in crate::vencode) fn fits(free: Option<u64>, more: usize, each: u64) -> bool {
    let need = each.saturating_mul(more as u64).saturating_add(SPARE);
    free.is_none_or(|free| free >= need)
}

/// แรมที่ใช้แม้ภาพเล็กนิดเดียว ตัวถอดภาพกับตัวโปรแกรมเอง
const START: u64 = 256 << 20;
/// แรมต่อหนึ่งจุดภาพ 8 บิต ไบต์ · วัดแรมสูงสุดที่จองจริงที่ 1080p กับ 4K 28 ธ.ค. 2569 เครื่อง 12 เธรด ffmpeg 9.1
/// วัดใหม่ด้วย rows_tests::the_memory_formula_covers_every_encoder ซึ่งล้มถ้าเลขชุดนี้ต่ำกว่าจริง
const PIXEL: [(&str, u64); 16] = [
    ("x265", 300),
    ("x264", 490),
    ("svt-av1", 800),
    ("aom", 290),
    ("rav1e", 320),
    ("vvenc", 360),
    ("vp9", 180),
    ("vp8", 100),
    ("ffv1", 100),
    ("prores", 75),
    ("dnxhr", 510),
    ("cineform", 240),
    ("mpeg2", 90),
    ("mpeg1", 90),
    ("xvid", 95),
    ("theora", 95),
];
/// การ์ดจอเก็บภาพอ้างอิงในแรมของตัวเอง แรมเครื่องจึงใช้น้อย · ตัวที่ใช้มากสุดคือ H.264 ของ NVIDIA
const CARD: u64 = 170;
/// ตัวที่ยังไม่ได้วัด คิดเท่าตัวที่ใช้มากสุด
const UNKNOWN: u64 = 800;

/// แรมที่หนึ่งท่อนใช้ ไบต์
pub(in crate::vencode) fn each(v: &VideoJob) -> u64 {
    if v.codec.is_copy() {
        return 0;
    }
    let size = v.picture().size();
    let pixels = u64::from(size.w) * u64::from(size.h);
    let per_pixel = if v.codec.hardware.is_empty() {
        let known = PIXEL.iter().find(|(id, _)| *id == v.codec.id);
        known.map_or(UNKNOWN, |(_, bytes)| *bytes)
    } else {
        CARD
    };
    // จุดละสองไบต์แต่แรมไม่ได้เป็นสองเท่า ของที่จดไว้ข้างภาพเท่าเดิม · ที่วัดได้ 1.2 ถึง 1.7 เท่า
    let tenths = if v.format.bits > 8 { 17 } else { 10 };
    START.saturating_add(pixels.saturating_mul(per_pixel * tenths) / 10)
}

#[cfg(test)]
#[path = "room_tests.rs"]
mod tests;
