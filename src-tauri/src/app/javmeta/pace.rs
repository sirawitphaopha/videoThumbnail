//! หน่วงแยกตามเว็บ และพักเว็บที่ตอบ 403 หรือ 429 แล้วลองใหม่หนึ่งรอบ (BUGS ข้อ 370.9 พี่กันตอบ "ได้")
//! เดิมหน้าต่างดึงข้อมูลหน่วง 1.2 วินาทีระหว่างเรื่อง แต่ในเรื่องเดียวยิงไปได้ 4 ถึง 5 เว็บติดกันไม่พัก
//! รายงานรอบสอง 15 รหัสที่ดึงไม่ได้อยู่ติดกันเป็นช่วงเดียว JavDB กับ JavLibrary ตอบ 403 แทบทุกครั้ง r18.dev ตอบ 429 หนึ่งครั้ง
//! ระยะห่างแคลร์ตั้งเอง r18.dev ตอบเร็ว เฉลี่ย 0.3 วินาที ยิงถี่ได้ · JavDB มีด่าน Cloudflare กันเข้ม เว้นนาน

use std::collections::BTreeMap;
use std::sync::Mutex;
use std::thread::sleep;
use std::time::{Duration, Instant};

use crate::app::lock::LockExt;

static LAST: Mutex<BTreeMap<&'static str, Instant>> = Mutex::new(BTreeMap::new());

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

fn key(site: &str) -> &'static str {
    match site {
        "r18.dev" => "r18.dev",
        "FANZA" => "FANZA",
        "JavDB" => "JavDB",
        "JavLibrary" => "JavLibrary",
        "JavBus" => "JavBus",
        "MGStage" => "MGStage",
        "pics" => "pics",
        _ => "other",
    }
}

/// รอจนครบระยะของเว็บนี้ แล้วจดเวลายิงครั้งนี้
pub fn wait(site: &str) {
    let k = key(site);
    let need = {
        let last = LAST.lock_or_recover();
        last.get(k).map(|t| gap_of(site).saturating_sub(t.elapsed())).unwrap_or_default()
    };
    if !need.is_zero() { sleep(need); }
    LAST.lock_or_recover().insert(k, Instant::now());
}

/// ข้อความผิดพลาดนี้คือเว็บกันหรือบอกให้ช้าลงไหม · คืนเวลาที่ควรพัก
pub fn backoff_for(err: &str) -> Option<Duration> {
    if err.contains("429") { Some(Duration::from_secs(10)) }
    else if err.contains("403") { Some(Duration::from_secs(5)) }
    else { None }
}

/// ยิงเว็บแบบหน่วง · โดน 403 หรือ 429 พักแล้วลองใหม่หนึ่งรอบ
pub fn call<T>(site: &str, mut f: impl FnMut() -> Result<T, String>) -> Result<T, String> {
    wait(site);
    match f() {
        Err(e) => match backoff_for(&e) {
            Some(d) => {
                sleep(d);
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
        assert_eq!(backoff_for("curl: (22) The requested URL returned error: 429"), Some(Duration::from_secs(10)));
        assert_eq!(backoff_for("error: 403"), Some(Duration::from_secs(5)));
        assert_eq!(backoff_for("404"), None);
        // ไม่ใช่ 403 429 ไม่ลองซ้ำ
        let mut n = 0;
        let r: Result<(), String> = call("test-a", || { n += 1; Err("404".into()) });
        assert!(r.is_err() && n == 1);
    }
}
