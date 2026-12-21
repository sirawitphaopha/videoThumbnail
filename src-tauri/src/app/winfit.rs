//! ย่อหน้าต่างให้พอดีจอที่อยู่ แล้วขยายคืนเมื่อย้ายไปจอที่ใหญ่พอ (BUGS ข้อ 317 322) · ปรับผ่าน Tauri ไม่เรียก Win32 ตรง
//! แยกจาก winutil.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R1 (BUGS ข้อ 977.1) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด · ไฟล์นี้ไม่มี unsafe จึงไม่อยู่ใต้ป้ายของ winutil.rs

/// ขนาดด้านในก่อนโดนย่อให้พอดีจอ (หน่วย logical) ไว้ขยายคืนเมื่อหน้าต่างย้ายไปจอที่ใหญ่พอ (BUGS ข้อ 317)
static SHRUNK_FROM: std::sync::Mutex<Option<(f64, f64)>> = std::sync::Mutex::new(None);

/// ขนาดด้านนอกใหม่ของหน้าต่าง · `want` ขนาดด้านนอกที่อยากได้คืนหลังโดนย่อ · คืน None ไม่ต้องเปลี่ยน
/// ไม่เล็กกว่าขนาดตอนนี้ถ้าจอยังพอ (คนขยายเองทีหลังไม่ดึงกลับ) · ไม่ใหญ่กว่าพื้นที่ใช้ได้ของจอ
/// `min` ขนาดด้านนอกเล็กสุดที่ล็อกไว้ ชนะพื้นที่จอ จอเล็กกว่าก็ไม่ย่อต่ำกว่านี้ (BUGS ข้อ 322 พี่กันทัก "ไหนบอก fix ยังจอเล็กอยู่เลย") · ไม่ล็อกส่ง (0, 0)
pub(crate) fn fit_outer(
    outer: (i32, i32),
    work: (i32, i32),
    want: Option<(i32, i32)>,
    min: (i32, i32),
) -> Option<(i32, i32)> {
    let target = want.map_or(outer, |(w, h)| (w.max(outer.0), h.max(outer.1)));
    let fit = (
        target.0.min(work.0).max(min.0),
        target.1.min(work.1).max(min.1),
    );
    if fit == outer { None } else { Some(fit) }
}

/// หน้าต่างสูงหรือกว้างกว่าพื้นที่ใช้ได้ของจอที่อยู่ ย่อให้พอดีแล้วเลื่อนเข้าในจอ · หน้าต่างที่พอดีอยู่แล้วไม่แตะ (คนวางเลยขอบเองไม่ดึงกลับ)
/// จอที่สองของพี่กัน 1366×768 ใช้ได้สูง 720 แต่หน้าต่างตั้งไว้ 800 ส่วนล่างจมใต้แถบงาน (พี่กันส่งภาพ 11 พ.ย. 2569 *"ตกขอบ"*)
/// ย่อแล้วจำขนาดเดิม ย้ายไปจอที่ใหญ่พอขยายคืน (BUGS ข้อ 317 จอหลักแนวตั้ง 900 กว้าง ย่อ 1,280 เหลือ 900 แล้วย้ายไปจอแนวนอนก็ยังเล็ก)
/// ไม่ทำตอนขยายเต็ม เต็มจอ หรือย่อลงแถบงาน · ปรับขนาดผ่าน Tauri
pub fn fit_monitor(w: &tauri::WebviewWindow) {
    use crate::app::lock::LockExt;
    use tauri::{PhysicalPosition, PhysicalSize};
    if w.is_maximized().unwrap_or(false)
        || w.is_fullscreen().unwrap_or(false)
        || w.is_minimized().unwrap_or(false)
    {
        return;
    }
    let Ok(Some(m)) = w.current_monitor() else {
        return;
    };
    let wa = *m.work_area();
    let scale = m.scale_factor();
    let (Ok(outer), Ok(inner), Ok(pos)) = (w.outer_size(), w.inner_size(), w.outer_position())
    else {
        return;
    };
    let (aw, ah) = (wa.size.width as i32, wa.size.height as i32);
    let (ow, oh) = (outer.width as i32, outer.height as i32);
    // ขนาดที่ตั้งเป็นขนาดด้านใน หักขอบหน้าต่างออก
    let (dw, dh) = (ow - inner.width as i32, oh - inner.height as i32);
    let mut saved = SHRUNK_FROM.lock_or_recover();
    let want = saved.map(|(lw, lh)| {
        (
            (lw * scale).round() as i32 + dw,
            (lh * scale).round() as i32 + dh,
        )
    });
    // สวิตช์ล็อกขนาดเล็กสุดในหน้าตั้งค่า (BUGS ข้อ 322) ด้านใน 1,280 × 800 บวกขอบ
    let lock = {
        use tauri::Manager;
        w.app_handle()
            .try_state::<crate::app::store::SettingsStore>()
            .is_some_and(|s| s.current.lock_or_recover().window_min_lock)
    };
    let min = if lock {
        (
            (1280.0 * scale).round() as i32 + dw,
            (800.0 * scale).round() as i32 + dh,
        )
    } else {
        (0, 0)
    };
    let Some((nw, nh)) = fit_outer((ow, oh), (aw, ah), want, min) else {
        return;
    };
    if nw < ow || nh < oh {
        if saved.is_none() {
            *saved = Some((inner.width as f64 / scale, inner.height as f64 / scale));
        }
    } else if want.is_some_and(|(ww, wh)| nw >= ww && nh >= wh) {
        *saved = None;
    }
    drop(saved);
    let _ = w.set_size(PhysicalSize::new(
        (nw - dw).max(1) as u32,
        (nh - dh).max(1) as u32,
    ));
    // หน้าต่างที่ล็อกขนาดใหญ่กว่าจอ ชิดซ้ายบนของพื้นที่จอ (ใช้ min max แทน clamp ที่ล้มเมื่อขอบล่างเกินขอบบน)
    let nx = pos.x.min(wa.position.x + aw - nw).max(wa.position.x);
    let ny = pos.y.min(wa.position.y + ah - nh).max(wa.position.y);
    let _ = w.set_position(PhysicalPosition::new(nx, ny));
}

#[cfg(test)]
#[path = "winfit_tests.rs"]
mod tests;
