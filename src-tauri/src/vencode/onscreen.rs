//! งานที่ผู้ใช้กดแล้วรอดูอยู่บนจอ ตัดฉาก รวมฉาก ทำภาพเคลื่อนไหว ไม่ผ่านคิว (AUDIT encode ข้อ 102)
use std::cell::Cell;
use std::sync::Arc;
use std::sync::atomic::Ordering;

use tauri::{AppHandle, Manager};

use super::Ctx;
use super::slots::Slot;
use crate::app::jobs::Jobs;
use crate::app::tools::tools_dir;

/// สร้างของรอบตัวให้งาน หยุดได้ด้วยช่องของงานและตอนปิดโปรแกรม
pub fn with_ctx<T, E: From<String>>(
    app: &AppHandle,
    slot: &Slot,
    work: impl FnOnce(&Ctx) -> Result<T, E>,
) -> Result<T, E> {
    let local = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    let tmp = local.join("tmp");
    std::fs::create_dir_all(&tmp).map_err(|e| format!("สร้างโฟลเดอร์ชั่วคราวไม่ได้ {e}"))?;
    let jobs = app.state::<Arc<Jobs>>().inner().clone();
    work(&Ctx {
        tools: &tools_dir(app)?,
        work: &tmp,
        user_encoders: &tmp,
        // มีคนรอดูอยู่ ได้ซีพียูก่อนคิว encode
        priority: "normal",
        expect: None,
        stop: &|| slot.stop.load(Ordering::SeqCst) || jobs.cancelled(),
        emit: &|_| {},
    })
}

/// บอกความคืบหน้า 0 ถึง 1 ทีละหนึ่งในร้อยพอ และไม่ถอยหลัง
pub fn by_hundredth(send: impl Fn(f64)) -> impl Fn(f64) {
    let told = Cell::new(-1.0);
    move |done| {
        if done - told.get() >= 0.01 || (done >= 1.0 && told.get() < 1.0) {
            told.set(done);
            send(done);
        }
    }
}

#[cfg(test)]
#[path = "onscreen_tests.rs"]
mod tests;
