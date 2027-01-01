//! หน่วงแยกตามเว็บ และพักเว็บที่ตอบ 403 หรือ 429 แล้วลองใหม่หนึ่งรอบ (BUGS ข้อ 370.9 พี่กันตอบ "ได้")
//! เดิมหน้าต่างดึงข้อมูลหน่วง 1.2 วินาทีระหว่างเรื่อง แต่ในเรื่องเดียวยิงไปได้ 4 ถึง 5 เว็บติดกันไม่พัก
//! รายงานรอบสอง 15 รหัสที่ดึงไม่ได้อยู่ติดกันเป็นช่วงเดียว JavDB กับ JavLibrary ตอบ 403 แทบทุกครั้ง r18.dev ตอบ 429 หนึ่งครั้ง
//! ระยะห่างแคลร์ตั้งเอง r18.dev ตอบเร็ว เฉลี่ย 0.3 วินาที ยิงถี่ได้ · JavDB มีด่าน Cloudflare กันเข้ม เว้นนาน

use std::collections::BTreeMap;
use std::sync::Mutex;
use std::thread::sleep;
use std::time::{Duration, Instant};

use crate::app::lock::LockExt;

/// เวลาที่ยิงเว็บนั้นได้ครั้งถัดไป แยกคิวทุกเว็บตามชื่อ (เดิมรู้จัก 7 เว็บ เว็บใหม่ 9 เว็บรอคิว "other" เดียวกัน · Gemini ชี้ BUGS ข้อ 533)
static NEXT: Mutex<BTreeMap<String, Instant>> = Mutex::new(BTreeMap::new());

/// ระยะห่างขั้นต่ำระหว่างสองครั้งที่ยิงเว็บเดียวกัน
pub fn gap_of(site: &str) -> Duration {
    Duration::from_millis(match site {
        "r18.dev" => 1000,
        "FANZA" => 1000,
        "JavDB" => 3000,
        "JavLibrary" => 3000,
        "JavBus" => 2000,
        "MGStage" => 2000,
        "pics" => 300,
        _ => 1000,
    })
}

/// จองคิวเวลาของเว็บนี้ภายใต้ล็อกเดียว แล้วรอจนถึงคิว · สองงานถามเว็บเดียวกันพร้อมกันได้คิวต่อกัน ไม่ยิงชน (Gemini ชี้ BUGS ข้อ 533)
pub fn wait(site: &str) {
    let slot = {
        let mut next = NEXT.lock_or_recover();
        let now = Instant::now();
        let slot = next.get(site).copied().unwrap_or(now).max(now);
        next.insert(site.to_string(), slot + gap_of(site));
        slot
    };
    let need = slot.saturating_duration_since(Instant::now());
    if !need.is_zero() {
        sleep(need);
    }
}

/// เว็บกันหรือบอกให้ช้าลง เลื่อนคิวของเว็บนั้นออกไป d งานอื่นที่ถามเว็บเดียวกันจะรอด้วย
fn push_back(site: &str, d: Duration) {
    let mut next = NEXT.lock_or_recover();
    let at = next
        .get(site)
        .copied()
        .unwrap_or_else(Instant::now)
        .max(Instant::now() + d);
    next.insert(site.to_string(), at);
}

/// ข้อความผิดพลาดนี้คือเว็บกันหรือบอกให้ช้าลงไหม · คืนเวลาที่ควรพัก
/// ดูเฉพาะรูปแบบสถานะ HTTP จริง (returned error: 429 · error: 403 · http 429) · เดิม contains("403") จับรหัสหนัง SSIS-403 หรือ FC2-PPV-4290001 แล้วพักฟรี (Gemini ชี้ BUGS ข้อ 533)
pub fn backoff_for(err: &str) -> Option<Duration> {
    match http_status(err)? {
        429 => Some(Duration::from_secs(10)),
        403 => Some(Duration::from_secs(5)),
        _ => None,
    }
}

/// สถานะ HTTP ในข้อความผิดพลาด · เลขลอย ๆ ในรหัสหนังหรือชื่อเรื่องไม่นับ
pub(super) fn http_status(err: &str) -> Option<u16> {
    let low = err.to_ascii_lowercase();
    ["error: ", "http ", "http/1.1 ", "http/2 ", "status "]
        .iter()
        .flat_map(|lead| low.split(lead).skip(1))
        .find_map(|rest| {
            let digits = rest.split(|c: char| !c.is_ascii_digit()).next()?;
            (digits.len() == 3).then(|| digits.parse().ok()).flatten()
        })
}

/// ยิงเว็บแบบหน่วง · โดน 403 หรือ 429 พักแล้วลองใหม่หนึ่งรอบ
pub fn call<T>(site: &str, mut f: impl FnMut() -> Result<T, String>) -> Result<T, String> {
    wait(site);
    match f() {
        Err(e) => match backoff_for(&e) {
            Some(d) => {
                push_back(site, d);
                wait(site);
                f().map_err(|e2| format!("{e2} (พักแล้วลองซ้ำหนึ่งรอบ)"))
            }
            None => Err(e),
        },
        ok => ok,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gaps_and_backoff() {
        assert!(gap_of("JavDB") > gap_of("r18.dev"));
        assert_eq!(
            backoff_for("curl: (22) The requested URL returned error: 429"),
            Some(Duration::from_secs(10))
        );
        assert_eq!(backoff_for("error: 403"), Some(Duration::from_secs(5)));
        assert_eq!(backoff_for("404"), None);
        // ข้อ 533 เลข 403 429 ในรหัสหนังไม่ใช่สถานะ HTTP
        assert_eq!(backoff_for("ไม่พบรหัส SSIS-403 บน JavDB"), None);
        assert_eq!(backoff_for("FC2 ไม่มีเรื่อง FC2-PPV-4290001"), None);
        assert_eq!(
            backoff_for("HTTP 429 Too Many Requests"),
            Some(Duration::from_secs(10))
        );
        // ไม่ใช่ 403 429 ไม่ลองซ้ำ
        let mut n = 0;
        let r: Result<(), String> = call("test-a", || {
            n += 1;
            Err("404".into())
        });
        assert!(r.is_err() && n == 1);
    }

    /// ข้อ 533 เว็บใหม่แยกคิวกัน ไม่หน่วงขวางกัน · เว็บเดียวกันยังเว้นระยะ
    #[test]
    fn new_sites_have_separate_queues() {
        wait("Jav321-test");
        let t0 = Instant::now();
        wait("libredmm-test");
        assert!(
            t0.elapsed() < Duration::from_millis(400),
            "คนละเว็บต้องไม่รอกัน {:?}",
            t0.elapsed()
        );
        let t1 = Instant::now();
        wait("Jav321-test");
        assert!(
            t1.elapsed() >= Duration::from_millis(800),
            "เว็บเดียวกันยังเว้นระยะ {:?}",
            t1.elapsed()
        );
    }
}
