//! ตารางเกรนฟิล์มจากค่า ISO ให้ตัวเข้ารหัส AV1 (BUGS ข้อ 1159 · รายงานข้อ 1.27 10.14.15)
//! เกรนไม่ได้อยู่ในภาพ เครื่องเล่นสร้างตอนเล่นตามตารางนี้ · เลือกในช่องตารางเกรนเป็นคำ iso:800 จึงตั้งพร้อมไฟล์ตารางของผู้ใช้เองไม่ได้
//! ในคำสั่งเป็นชื่อไฟล์ในโฟลเดอร์ทำงาน ค่า ISO อยู่ในชื่อ แก้คำสั่งบนจอแล้วอ่านกลับได้ค่าเดิม
use std::borrow::Cow;
use std::path::Path;

use av1_grain::{
    GrainTableSegment, NoiseGenArgs, TransferFunction, generate_photon_noise_params,
    write_grain_table,
};

use super::args::VideoJob;

const WORD: &str = "iso:";
const FILE: (&str, &str) = ("partial-grain-iso", ".tbl");
/// ตัวอ่านของ aom เก็บเวลาเป็นเลขมีเครื่องหมาย เกินนี้แล้วตารางใช้ไม่ได้
const FOREVER: u64 = i64::MAX.unsigned_abs();

/// คำที่เลือกเป็นชื่อไฟล์ในโฟลเดอร์ทำงาน · ไม่ใช่คำของ ISO ได้ None
fn file_of(value: &str) -> Option<String> {
    iso_of(value).map(|iso| format!("{}{iso}{}", FILE.0, FILE.1))
}

/// ค่าที่ลงคำสั่งจริง
pub fn sent(value: &str) -> Cow<'_, str> {
    file_of(value).map_or(Cow::Borrowed(value), Cow::Owned)
}

fn iso_of(value: &str) -> Option<u32> {
    value.strip_prefix(WORD)?.parse().ok()
}

/// ชื่อไฟล์ในคำสั่งกลับเป็นคำที่เลือก
pub fn word_of(file: &str) -> Option<String> {
    let iso: u32 = file
        .strip_prefix(FILE.0)?
        .strip_suffix(FILE.1)?
        .parse()
        .ok()?;
    Some(format!("{WORD}{iso}"))
}

/// เขียนตารางที่งานนี้เลือกไว้ลงโฟลเดอร์ทำงาน · ไม่ได้เลือกไม่ทำอะไร
/// ความเข้มขึ้นกับขนาดภาพกับเส้นโค้งความสว่างของไฟล์ใหม่ จึงทำตอนแปลง ไม่ทำเก็บไว้
pub fn prepare(v: &VideoJob, dir: &Path) -> Result<(), String> {
    for value in v.spec.video.params.values() {
        if let (Some(file), Some(iso)) = (file_of(value), iso_of(value)) {
            write_grain_table(dir.join(file), &[table(v, iso)])
                .map_err(|e| format!("เขียนตารางเกรนไม่ได้ {e}"))?;
        }
    }
    Ok(())
}

fn table(v: &VideoJob, iso_setting: u32) -> GrainTableSegment {
    let (picture, typed) = (v.picture(), &v.spec.video.color);
    let size = picture.size();
    let curve = match typed.transfer.as_str() {
        "" => picture.light(),
        typed => typed,
    };
    let range = match typed.range.as_str() {
        "" if picture.makes_sdr() => "tv",
        "" => &v.src.video.range,
        typed => typed,
    };
    let args = NoiseGenArgs {
        iso_setting,
        width: size.w,
        height: size.h,
        // เครตรู้จักสองเส้น HLG ใกล้กับภาพธรรมดามากกว่า PQ
        transfer_function: if curve == "smpte2084" {
            TransferFunction::SMPTE2084
        } else {
            TransferFunction::BT1886
        },
        full_range: range == "pc",
        chroma_grain: false,
        // เลขตั้งต้นของเครต แปลงซ้ำแล้วได้ไฟล์เหมือนเดิม
        random_seed: None,
    };
    generate_photon_noise_params(0, FOREVER, args)
}

#[cfg(test)]
#[path = "grain_tests.rs"]
mod tests;
