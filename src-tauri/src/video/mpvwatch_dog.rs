//! ตัวเฝ้าหน้าดูหนัง จดลงบันทึกเมื่อหน้าดูหนังเงียบไม่ถามเวลานานเกิน พร้อมสถานะหน้าต่าง (BUGS ข้อ 271.2)
//! แยกจาก video/mpvwatch.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R4 (BUGS ข้อ 977.4) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

// ---------------------------------------------------------------- ตัวเฝ้าหน้าดูหนัง (BUGS ข้อ 271.2)
// พี่กันเจอจอดำรอบหน้าต่าง ขยับเมาส์ไม่เห็นอะไร หนังยังเล่น บันทึกเดิมไม่ได้จดสถานะหน้าต่าง หาต้นเหตุไม่ได้
// หน้าดูหนังถามเวลา (mpv_state) ทุกไม่กี่ร้อยมิลลิวินาที เงียบเกิน 3 วินาทีระหว่างเปิดหนังอยู่ = หน้าค้างหรือไม่ได้วาด
// จดสถานะหน้าต่างหลัก หน้าต่างภาพของ mpv และหน้าต่างหน้าสุดของจอ แล้วจดอีกครั้งตอนหน้ากลับมาถาม

static WATCH_ON: AtomicBool = AtomicBool::new(false);
static LAST_POLL: Mutex<Option<Instant>> = Mutex::new(None);
static DOG: Once = Once::new();

/// หน้าดูหนังเพิ่งถามเวลา
pub fn poll_seen() {
    if let Ok(mut l) = LAST_POLL.lock() {
        *l = Some(Instant::now());
    }
}
/// ปิดหนังหรือออกจากหน้าดูหนัง หยุดเฝ้า
pub fn watch_off() {
    WATCH_ON.store(false, Ordering::SeqCst);
}

fn dog_detail(app: &AppHandle, gap: Duration) -> String {
    use tauri::Manager;
    let win = app.get_webview_window("main").map_or_else(
        || "หาไม่เจอ".into(),
        |w| {
            let pos = w
                .outer_position()
                .map_or_else(|_| "?".into(), |p| format!("{},{}", p.x, p.y));
            let size = w
                .outer_size()
                .map_or_else(|_| "?".into(), |s| format!("{}×{}", s.width, s.height));
            let b = |r: tauri::Result<bool>| r.map_or_else(|_| "?".into(), |v| v.to_string());
            format!(
                "{pos} {size} มองเห็น {} ย่อ {} ขยายเต็ม {} เต็มจอ {} โฟกัส {}",
                b(w.is_visible()),
                b(w.is_minimized()),
                b(w.is_maximized()),
                b(w.is_fullscreen()),
                b(w.is_focused())
            )
        },
    );
    let mpv = crate::video::mpvplay::LAST_PLACE
        .lock()
        .ok()
        .and_then(|l| *l)
        .map_or_else(
            || "ยังไม่เคยวาง".into(),
            |(x, y, w, h, show, t)| {
                format!(
                    "{x},{y} {w}×{h} แสดง {show} สั่งวางเมื่อ {:.1} วินาทีก่อน",
                    t.elapsed().as_secs_f32()
                )
            },
        );
    let paused = cur().and_then(|m| m.get("pause")).unwrap_or_default();
    format!(
        "เงียบ {:.1} วินาที · หน้าต่างหลัก {win} · ภาพ mpv (เทียบหน้าต่างหลัก) {mpv} · หยุดอยู่ {paused}",
        gap.as_secs_f32()
    )
}

pub(super) fn start_dog(app: &AppHandle) {
    poll_seen();
    WATCH_ON.store(true, Ordering::SeqCst);
    let app = app.clone();
    DOG.call_once(move || {
        std::thread::spawn(move || {
            let mut quiet_since: Option<Instant> = None;
            loop {
                std::thread::sleep(Duration::from_secs(1));
                if !WATCH_ON.load(Ordering::SeqCst) {
                    quiet_since = None;
                    continue;
                }
                let gap = LAST_POLL
                    .lock()
                    .ok()
                    .and_then(|l| *l)
                    .map(|t| t.elapsed())
                    .unwrap_or_default();
                if gap >= Duration::from_secs(3) {
                    if quiet_since.is_none() {
                        quiet_since = Some(Instant::now());
                        crate::app::actlog::note("หน้าดูหนังไม่ถามเวลา", &dog_detail(&app, gap));
                    }
                } else if let Some(q) = quiet_since.take() {
                    crate::app::actlog::note(
                        "หน้าดูหนังกลับมาถามเวลา",
                        &format!(
                            "เงียบไปราว {:.1} วินาที · {}",
                            q.elapsed().as_secs_f32() + 3.0,
                            dog_detail(&app, gap)
                        ),
                    );
                }
            }
        });
    });
}
