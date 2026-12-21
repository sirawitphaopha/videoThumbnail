//! ส่งไฟล์ลงถังขยะของ Windows ทางเดียวทั้งโปรแกรม (BUGS ข้อ 309 · ROADMAP 64.3 64.9)
//! แยกจาก outfile.rs ตอนเปลี่ยนเป็นห้องสมุด trash แล้ว outfile.rs เกิน 450 บรรทัด · outfile ส่งต่อชื่อเดิม to_trash TrashError ผู้เรียกไม่ต้องแก้

use std::path::Path;

/// ข้อผิดพลาดของระบบถังขยะเป็นชนิด (thiserror ระบบแรก BUGS ข้อ 309 · ROADMAP 64.9) ข้อความไทยมาจาก trash_reason เดิม
#[derive(Debug, thiserror::Error)]
pub enum TrashError {
    /// Windows ตอบรหัสผิดพลาด
    #[error("ส่งไฟล์เดิมลงถังขยะไม่สำเร็จ {reason}")]
    Os { code: i32, reason: String },
    /// ห้องสมุดตอบผิดพลาดแบบไม่มีรหัส
    #[error("ส่งไฟล์เดิมลงถังขยะไม่สำเร็จ {0}")]
    Other(String),
    /// ตอบว่าสำเร็จแต่ไฟล์ยังอยู่ (Windows ข้ามไฟล์ที่ไม่ยอมลบโดยไม่บอก)
    #[error("ส่งไฟล์เดิมลงถังขยะไม่สำเร็จ Windows ตอบว่าลบแล้วแต่ไฟล์ยังอยู่ที่เดิม")]
    StillThere,
}

/// ส่งไฟล์ลงถังขยะของ Windows ด้วยห้องสมุด trash (IFileOperation ได้ที่อยู่ยาวเกิน 260 ตัว แทน SHFileOperationW เดิม BUGS ข้อ 309)
/// ไฟล์ที่ใหญ่เกินถังรับ Windows ถามก่อนลบถาวร trash ตั้ง FOF_WANTNUKEWARNING ให้เหมือนของเดิม ไม่ลบถาวรเงียบ ๆ
pub fn to_trash(p: &Path) -> Result<(), String> {
    let res = match trash::delete(p) {
        Ok(()) if p.exists() => Err(TrashError::StillThere),
        Ok(()) => Ok(()),
        Err(trash::Error::Os { code, .. }) => Err(TrashError::Os {
            code,
            reason: trash_reason(code, p.exists()),
        }),
        Err(e) => Err(TrashError::Other(e.to_string())),
    };
    // ทุกไฟล์ที่โปรแกรมส่งลงถังขยะจดลงบันทึกการใช้งาน ทั้งสำเร็จและไม่สำเร็จ · ทางนี้ทางเดียวทั้งโปรแกรม
    match &res {
        Ok(()) => crate::app::actlog::note("ลงถังขยะ", &p.display().to_string()),
        Err(e) => crate::app::actlog::note("ส่งลงถังขยะไม่สำเร็จ", &format!("{} {e}", p.display())),
    }
    res.map_err(|e| e.to_string())
}

/// สาเหตุที่ส่งลงถังขยะไม่สำเร็จเป็นประโยคไทย ไม่ใช่แค่รหัส (BUGS ข้อ 150) · still = ไฟล์ยังอยู่ที่เดิม
/// รหัสเฉพาะของ SHFileOperation ตามเอกสาร Microsoft หัวข้อ Return value ส่วนที่เหลือเป็นรหัสของ Windows
pub(crate) fn trash_reason(r: i32, still: bool) -> String {
    match r {
        0 if still => "Windows ตอบว่าลบแล้วแต่ไฟล์ยังอยู่ที่เดิม".to_string(),
        0 | 0x75 => "การลบถูกยกเลิกกลางคัน".to_string(),
        0x78 => "Windows ไม่อนุญาต ไฟล์อาจตั้งเป็นอ่านอย่างเดียว หรือโปรแกรมอื่นถือไฟล์ไว้".to_string(),
        0x7C | 0x402 => "ที่อยู่ไฟล์ใช้ไม่ได้ ไฟล์อาจถูกย้ายไปแล้ว".to_string(),
        c => crate::app::tools::win_reason(c),
    }
}
