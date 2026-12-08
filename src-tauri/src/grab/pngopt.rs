//! บีบไฟล์ PNG ของเฟรมที่บันทึกด้วย oxipng ภาพไม่เปลี่ยนสักจุด ไฟล์เล็กลง (BUGS ข้อ 309 · ROADMAP 64.6 พี่กันเคาะ "ตามนั้น" เอาเฉพาะ PNG)
//! เปิดในหัวข้อเฟรมของหน้าตั้งค่า (FrameImg.png_optimize) ตั้งต้นปิด · ใช้ระดับ 2 ของ oxipng สมดุลความเร็วกับขนาด
//! บีบไม่สำเร็จหรือได้ไฟล์ใหญ่กว่าเดิม คืนไฟล์เดิม การบันทึกไม่ล้มเพราะตัวบีบ

/// ไบต์ PNG ที่บีบแล้ว · ไม่สำเร็จหรือไม่เล็กลงคืนของเดิม
pub fn optimize(png: &[u8]) -> Vec<u8> {
    match oxipng::optimize_from_memory(png, &oxipng::Options::from_preset(2)) {
        Ok(out) if out.len() < png.len() => out,
        _ => png.to_vec(),
    }
}

#[cfg(test)]
#[path = "pngopt_tests.rs"]
mod tests;
