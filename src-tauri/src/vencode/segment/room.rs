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

/// แรมที่หนึ่งท่อนใช้ ไบต์ · คิดตามจำนวนจุดภาพจากที่วัดกับ 1080p 8 บิต 24 ธ.ค. 2569 x265 slow 820 MB x264 slow 1,081 MB SVT-AV1 preset 6 1,890 MB
/// ภาพ 10 บิตเก็บจุดละสองไบต์ คิดเป็นสองเท่า · ตัวที่ยังไม่ได้วัดคิดเท่าตัวที่ใช้มากสุด
pub(in crate::vencode) fn each(v: &VideoJob) -> u64 {
    if v.codec.is_copy() {
        return 0;
    }
    let size = v.picture().size();
    let pixels = u64::from(size.w) * u64::from(size.h);
    let per_pixel = match v.codec.id {
        // การ์ดจอใช้แรมของตัวเองเก็บภาพอ้างอิง ที่ 4K ใช้แรมเครื่อง 0.67 ถึง 1.23 GB (NVENC 26 ธ.ค. 2569)
        _ if !v.codec.hardware.is_empty() => 148,
        "x265" => 415,
        "x264" => 547,
        _ => 956,
    };
    let deep = if v.format.bits > 8 { 2 } else { 1 };
    pixels.saturating_mul(per_pixel * deep)
}

#[cfg(test)]
#[path = "room_tests.rs"]
mod tests;
