//! ของนอกคิวที่คิวต้องใช้ เครื่องยนต์ ค่าตั้ง ไดรฟ์ หน้าจอ (BUGS ข้อ 1069) · ของจริงอยู่ real.rs เทสใส่ของปลอม คิวจึงเทสได้โดยไม่ต้องมี Tauri
use std::any::Any;
use std::path::Path;

use super::{EncodeItem, EncodeQueue, Finished};
use crate::app::finish::ApplyProblem;
use crate::vencode::EncodeSet;
use crate::vencode::cmds::Before;
use crate::vencode::look::EncodeLook;
use crate::vencode::size::Estimate;
use crate::vencode::source::SourceInfo;
use crate::vencode::spec::{EncodeJob, EncodeResult};
use crate::vencode::target::CrfFound;

pub type Stop<'a> = &'a (dyn Fn() -> bool + Sync);

pub trait Host: Send + Sync + 'static {
    fn settings(&self) -> EncodeSet;
    fn source(&self, path: &Path) -> Result<SourceInfo, String>;
    /// หาขอบดำ ภาพสลับเส้น และจอดำหัวท้าย
    fn look(&self, path: &str, stop: Stop) -> Result<EncodeLook, ApplyProblem>;
    fn estimate(&self, id: &str, job: &EncodeJob, stop: Stop) -> Result<Estimate, ApplyProblem>;
    /// หา crf ที่ได้คะแนนตามที่ตั้ง
    fn hunt(
        &self,
        id: &str,
        job: &EncodeJob,
        before: Before,
        stop: Stop,
    ) -> Result<CrfFound, ApplyProblem>;
    /// แปลงจนเสร็จและตรวจผ่าน
    fn encode(
        &self,
        id: &str,
        job: &EncodeJob,
        before: Before,
        stop: Stop,
    ) -> Result<EncodeResult, ApplyProblem>;
    /// ที่ว่างของไดรฟ์ที่โฟลเดอร์นี้อยู่ โฟลเดอร์ยังไม่มีก็ได้
    fn free(&self, dir: &str) -> u64;
    /// แรมว่าง ไบต์ · ถามไม่ได้คือไม่รู้ · ถามครั้งละราวหนึ่งวินาที
    fn memory(&self) -> Option<u64>;
    /// ไฟล์นี้อยู่ในโฟลเดอร์ของคลังหนังผู้ใหญ่
    fn adult(&self, path: &str) -> bool;
    /// โปรแกรมกำลังปิด
    fn closing(&self) -> bool;
    /// คิว AI ของหน้าติดแท็กเริ่มก่อนและยังเดินอยู่ ใครเริ่มก่อนทำจนเสร็จก่อน (BUGS ข้อ 1231)
    fn ai_busy(&self) -> bool;
    /// ของที่ถือไว้ตลอดเวลาที่คิวเดิน สร้างกับทิ้งในเธรดของคิว · ตัวถามก่อนปิดโปรแกรม กับตัวกันเครื่องหลับ
    fn hold(&self) -> Box<dyn Any>;
    fn trash(&self, file: &Path) -> Result<(), String>;
    fn changed(&self, queue: &EncodeQueue);
    /// รู้เพิ่มเฉพาะเรื่องพวกนี้ ลำดับกับสถานะของคิวเหมือนเดิม
    fn learned(&self, items: &[EncodeItem]);
    /// เวลาของเครื่อง มิลลิวินาทีนับจาก 1970
    fn now(&self) -> i64;
    /// แจ้งเตือนของ Windows
    fn said(&self, title: &str, body: &str);
    /// คำสั่งของผู้ใช้หลังเสร็จหนึ่งเรื่อง ไม่ได้ตั้งไว้ก็ไม่ทำอะไร · ล้มคืนเหตุผล ไฟล์ใหม่ยังอยู่
    fn after_each(&self, item: &EncodeItem, made: &EncodeResult, stop: Stop) -> Result<(), String>;
    /// คำสั่งของผู้ใช้ตอนหมดคิว
    fn after_all(&self, end: &Finished) -> Result<(), String>;
    /// แปลงเสร็จหนึ่งเรื่อง left คือเหลืออีกกี่เรื่อง
    fn item_done(&self, item: &EncodeItem, left: usize);
    /// รายการไฟล์ที่แปลงแล้วใน encodes.json เปลี่ยน
    fn listed(&self);
    fn finished(&self, end: Finished);
}
