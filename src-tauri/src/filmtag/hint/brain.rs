//! เปิดโมเดล ONNX ของ AI แนะนำช่วง (BUGS ข้อ 1231) · ใช้ onnxruntime.dll ตัวเดียวกับ OCR ทำงานในเครื่องทั้งหมด
use std::path::Path;

use ort::session::Session;
use ort::session::builder::GraphOptimizationLevel;
use ort::value::Tensor;

use crate::ocr::paddle::ensure_env;

/// ครึ่งหนึ่งของเธรดทั้งเครื่อง ลบหนึ่งให้หน้าจอกับ ffmpeg · ตัวคำนวณเลขใช้ได้ไม่เกินจำนวนคอร์จริงอยู่แล้ว
fn threads() -> usize {
    let all = std::thread::available_parallelism().map_or(4, std::num::NonZero::get);
    (all / 2).saturating_sub(1).clamp(1, 8)
}

pub struct Brain {
    session: Session,
    input: String,
}

impl Brain {
    /// ocr โฟลเดอร์ที่มี onnxruntime
    pub fn open(ocr: &Path, model: &Path) -> Result<Self, String> {
        ensure_env(ocr)?;
        let name = model.display();
        let fail = |e: String| format!("เปิดโมเดล {name} ไม่ได้ ไฟล์อาจเสีย ลองลบแล้วโหลดใหม่ ({e})");
        let session = Session::builder()
            .map_err(|e| fail(e.to_string()))?
            .with_optimization_level(GraphOptimizationLevel::Level3)
            .map_err(|e| fail(e.to_string()))?
            .with_intra_threads(threads())
            .map_err(|e| fail(e.to_string()))?
            // เธรดที่ว่างนอนรอ ไม่วนกินซีพียูระหว่างรอภาพถัดไป
            .with_intra_op_spinning(false)
            .map_err(|e| fail(e.to_string()))?
            .commit_from_file(model)
            .map_err(|e| fail(e.to_string()))?;
        let input = session.inputs().first().map(|i| i.name().to_string());
        let input = input.ok_or_else(|| fail("ไม่มีช่องรับข้อมูล".into()))?;
        Ok(Self { session, input })
    }

    /// คะแนนดิบของทุกชนิดจากข้อมูลหนึ่งชิ้น
    pub fn ask<const N: usize>(
        &mut self,
        shape: [usize; N],
        data: Vec<f32>,
    ) -> Result<Vec<f32>, String> {
        let fail = |e: String| format!("โมเดลทำงานไม่สำเร็จ ({e})");
        let data = Tensor::from_array((shape.to_vec(), data)).map_err(|e| fail(e.to_string()))?;
        let out = self
            .session
            .run(ort::inputs![self.input.as_str() => data])
            .map_err(|e| fail(e.to_string()))?;
        let first = out.values().next().ok_or_else(|| fail("ไม่มีผล".into()))?;
        let (_, scores) = first
            .try_extract_tensor::<f32>()
            .map_err(|e| fail(e.to_string()))?;
        Ok(scores.to_vec())
    }
}
