//! ชั้นเสริมของ Dolby Vision โปรไฟล์ 7 จากแผ่น เป็นแบบมีภาพ (FEL) หรือแบบว่าง (MEL) (BUGS ข้อ 1169)
//! หัวไฟล์บอกแค่ว่ามีชั้นเสริม แบบไหนอยู่ในข้อมูลของเฟรม · ผู้ใช้ต้องรู้ก่อนกดเริ่มว่าตัดออกแล้วเสียอะไร
use std::ffi::OsString;
use std::path::Path;

use dolby_vision::rpu::dovi_rpu::DoviRpu;
use dolby_vision::rpu::rpu_data_nlq::DoviELType;

use super::hevc;
use crate::app::tools::run_tool_timeout;
use crate::vencode::source::PROBE_TIMEOUT;

/// mel fel หรือว่างเมื่ออ่านไม่ได้ · ดูเฟรมแรกพอ แผ่นหนึ่งใช้แบบเดียวทั้งเรื่อง
pub fn layer(tools: &Path, film: &Path, stream: u64) -> String {
    let map = format!("0:{stream}");
    let args = "-v error -nostdin -i @ -map ~ -c copy -frames:v 1 \
                -bsf:v hevc_mp4toannexb,filter_units=pass_types=62 -f rawvideo pipe:1";
    let args: Vec<OsString> = args
        .split_whitespace()
        .map(|word| match word {
            "@" => film.into(),
            "~" => map.clone().into(),
            other => other.into(),
        })
        .collect();
    let Ok(out) = run_tool_timeout(tools, "ffmpeg", &args, PROBE_TIMEOUT) else {
        return String::new();
    };
    let found = hevc::read(&hevc::split_marked(&out.stdout));
    let kind = found
        .rpu
        .and_then(|raw| DoviRpu::parse_rpu(&raw).ok()?.el_type);
    match kind {
        Some(DoviELType::MEL) => "mel".into(),
        Some(DoviELType::FEL) => "fel".into(),
        None => String::new(),
    }
}
