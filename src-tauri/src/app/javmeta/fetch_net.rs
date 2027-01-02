//! ต่อเน็ตของคลังหนังผู้ใหญ่ ขอหน้าเว็บ โหลดไฟล์ ผ่าน curl.exe ของ Windows ลองซ้ำผ่าน DNS ของ Cloudflare · แยกจาก fetch.rs ตอนจัดบรรทัดแล้วเกิน 450 (BUGS ข้อ 738.2)
use std::ffi::OsStr;
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
pub(crate) const BROWSER_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

/// ต่อเว็บไม่ติดหรือรอจนครบเวลา · ตัวพักเว็บ (site_rest.rs) กับหน้าจอ (fetchErr.ts) ดูจากข้อความนี้
pub(super) const NO_ANSWER: &str = "ติดต่อเว็บปลายทางไม่ได้";
/// หาชื่อเว็บไม่เจอ
pub(super) const NO_HOST: &str = "หาเว็บปลายทางไม่เจอ";
/// ต่อเว็บไม่ติดในกี่วินาทีให้เลิก · เว็บที่ใช้ได้ต่อติดในไม่ถึงวินาที เดิมรอครบ 15 วินาทีทั้งที่ยังต่อไม่ติด (BUGS ข้อ 1424.3)
const CONNECT_SECS: &str = "6";
/// ชื่อที่บอกเว็บเมื่อไม่ต้องทำตัวเป็นเบราว์เซอร์ เลขรุ่นตามโปรแกรมจริง
const APP_UA: &str = concat!("Medikammer/", env!("CARGO_PKG_VERSION"));
/// หน้าเว็บใหญ่สุดที่รับ เท่ากับที่ตัวเก็บหน้าเว็บ (`site_store`) เปิดอ่านได้ · หน้าจริงไม่ถึง 1 MB
pub(super) const PAGE_CAP: u64 = 8_000_000;
/// รูปใหญ่สุดที่รับ ปกสแกนใหญ่สุดที่เคยเจอไม่ถึง 20 MB
const PICTURE_CAP: u64 = 50_000_000;
/// รหัสที่ curl จบเมื่อของที่โหลดใหญ่เกินเพดาน
const TOO_BIG: &str = "curl: (63)";

fn classify_net_err(stderr: &str) -> String {
    if stderr.contains(TOO_BIG) {
        return "เว็บส่งของใหญ่ผิดปกติมา จึงหยุดโหลด".into();
    }
    let low = stderr.to_ascii_lowercase();
    if low.contains("could not resolve host")
        || low.contains("failed to connect")
        || low.contains("network is unreachable")
        || low.contains("connection timed out")
        || low.contains("timed out")
    {
        return format!(
            "คอมพิวเตอร์ไม่ได้เชื่อมต่ออินเทอร์เน็ต หรือ{NO_ANSWER} (ตรวจ Wi-Fi / สาย LAN / Proxy)"
        );
    }
    let err = stderr.trim();
    if err.is_empty() {
        "ดึงข้อมูลไม่สำเร็จ".into()
    } else {
        err.to_string()
    }
}

pub(crate) fn http_get_opts(
    url: &str,
    proxy: &str,
    cookie: Option<&str>,
    ua: &str,
) -> Result<String, String> {
    http_get_timeout(url, proxy, cookie, ua, 15)
}

/// เหมือน http_get_opts แต่กำหนดเวลารอเอง · หน้าแรกของ JavBus ตอบช้ากว่า 15 วินาทีบ่อย ลองแล้วได้ใน 40 วินาที (BUGS ข้อ 369.8)
pub(crate) fn http_get_timeout(
    url: &str,
    proxy: &str,
    cookie: Option<&str>,
    ua: &str,
    secs: u32,
) -> Result<String, String> {
    readable(http_get_bytes(url, proxy, cookie, ua, secs)?, url)
}

/// ข้อความของหน้าเว็บ · ไบต์เสียไม่กี่ตัวไม่ทิ้งทั้งหน้า ตัวที่เสียเป็นเครื่องหมายแทน จดลงบันทึกการใช้งาน
/// เสียเกินหนึ่งในร้อยคือหน้านี้ไม่ได้เขียนด้วย UTF-8 คืนข้อผิดพลาด ไม่เอาตัวอักษรเพี้ยนไปเก็บ (BUGS ข้อ 1534)
fn readable(bytes: Vec<u8>, url: &str) -> Result<String, String> {
    let e = match String::from_utf8(bytes) {
        Ok(text) => return Ok(text),
        Err(e) => e,
    };
    let text = String::from_utf8_lossy(e.as_bytes()).into_owned();
    let bad = text.matches(char::REPLACEMENT_CHARACTER).count();
    if bad * 100 > text.chars().count() {
        return Err(format!("ข้อมูลที่ได้ไม่ใช่ UTF-8 {e}"));
    }
    crate::app::actlog::note("หน้าเว็บมีตัวอักษรเสีย", &format!("{bad} ตัว {url}"));
    Ok(text)
}

/// ส่งข้อความ JSON แบบ POST แล้วคืนคำตอบ · หัวคำขอส่งเป็นรายการ "ชื่อ: ค่า" (FANZA ช่องทางใหม่ BUGS ข้อ 941)
pub(crate) fn http_post_json(
    url: &str,
    body: &str,
    headers: &[&str],
    proxy: &str,
) -> Result<String, String> {
    let mut extra: Vec<&str> = vec!["-X", "POST", "--data-binary", body];
    for h in headers {
        extra.push("-H");
        extra.push(h);
    }
    let ask = Ask {
        url,
        proxy,
        ua: BROWSER_UA,
        secs: 15,
        cap: PAGE_CAP,
    };
    readable(curl_bytes(&ask, &extra)?, url)
}

/// ไบต์ดิบของหน้าเว็บ ไว้ถอดรหัสเองสำหรับเว็บที่ไม่ใช่ UTF-8 เช่น Caribbeancom ใช้ EUC-JP (BUGS ข้อ 471.3)
pub(crate) fn http_get_bytes(
    url: &str,
    proxy: &str,
    cookie: Option<&str>,
    ua: &str,
    secs: u32,
) -> Result<Vec<u8>, String> {
    let ask = Ask {
        url,
        proxy,
        ua,
        secs,
        cap: PAGE_CAP,
    };
    let cookie = cookie.map(|c| ["-b", c]);
    curl_bytes(&ask, cookie.as_ref().map_or(&[], |c| c.as_slice()))
}

/// 64 KB แรกของไฟล์ ไว้อ่านขนาดรูปจากหัวไฟล์ ไม่โหลดทั้งรูป (ปกความละเอียดสูง BUGS ข้อ 475.4)
pub(crate) fn http_get_head(url: &str, proxy: &str, ua: &str) -> Result<Vec<u8>, String> {
    // เว็บที่ไม่รู้จักการขอบางช่วงส่งมาทั้งรูป จึงใช้เพดานของรูป
    let ask = Ask {
        url,
        proxy,
        ua,
        secs: 15,
        cap: PICTURE_CAP,
    };
    curl_bytes(&ask, &["-r", "0-65535"])
}

/// DNS ของเครื่องหาชื่อเว็บไม่เจอ (ผู้ให้บริการเน็ตกันเว็บผู้ใหญ่ด้วย DNS เช่น adult.contents.fc2.com) · ลองซ้ำผ่าน DNS ของ Cloudflare
/// (BUGS ข้อ 514.7 พี่กันสั่ง "ลองถามคลาวแฟร์" · วัดแล้ว DNS เราเตอร์ตอบว่าไม่มีโดเมน 1.1.1.1 ตอบได้ curl.exe ของ Windows 8.13 รองรับ --doh-url)
pub(crate) const DOH_URL: &str = "https://1.1.1.1/dns-query";

/// ข้อความผิดพลาดของ curl ที่แปลว่าหาชื่อเว็บไม่เจอ ไม่ใช่เน็ตหลุด
pub(crate) fn dns_failed(stderr: &str) -> bool {
    stderr
        .to_ascii_lowercase()
        .contains("could not resolve host")
}

/// คำขอหนึ่งครั้ง ใช้ร่วมกันทั้งขอหน้าเว็บและโหลดไฟล์
#[derive(Clone, Copy)]
struct Ask<'a> {
    url: &'a str,
    proxy: &'a str,
    ua: &'a str,
    /// รอนานสุดกี่วินาที
    secs: u32,
    /// ใหญ่สุดกี่ไบต์ เกินแล้วหยุดโหลด ไม่เอาของที่ขาดมาใช้
    cap: u64,
}

impl Ask<'_> {
    /// คำสั่ง curl ที่พร้อมรัน · doh ถามชื่อเว็บผ่าน Cloudflare
    /// -q ต้องเป็นตัวแรก ไม่อ่าน .curlrc ของเครื่องที่ตั้งไว้ให้งานอื่น · --globoff ลิงก์ที่มี [ ] { } เป็นตัวอักษรธรรมดา (BUGS ข้อ 1534)
    fn curl(&self, extra: &[&OsStr], doh: bool) -> Command {
        let mut cmd = Command::new("curl.exe");
        cmd.creation_flags(CREATE_NO_WINDOW);
        cmd.args(["-q", "-fsSL", "--globoff"]);
        cmd.args(["--connect-timeout", CONNECT_SECS]);
        cmd.args(["--max-time", &self.secs.to_string()]);
        cmd.args(["--max-filesize", &self.cap.to_string(), "-A", self.ua]);
        cmd.args(extra);
        if !self.proxy.trim().is_empty() {
            cmd.args(["--proxy", self.proxy.trim()]);
        }
        if doh {
            cmd.args(["--doh-url", DOH_URL]);
        }
        cmd.arg(self.url);
        cmd
    }

    /// รันหนึ่งครั้ง · คืน stderr ดิบตอนไม่สำเร็จ ให้คนเรียกแปลเป็นข้อความ
    fn once(&self, extra: &[&OsStr], doh: bool) -> Result<Vec<u8>, String> {
        let out = self
            .curl(extra, doh)
            .output()
            .map_err(|e| format!("เรียก curl.exe ไม่ได้ {e}"))?;
        if out.status.success() {
            Ok(out.stdout)
        } else {
            Err(String::from_utf8_lossy(&out.stderr).into_owned())
        }
    }
}

fn curl_bytes(ask: &Ask, extra: &[&str]) -> Result<Vec<u8>, String> {
    let extra: Vec<&OsStr> = extra.iter().map(OsStr::new).collect();
    let got = match ask.once(&extra, false) {
        // ใช้ Proxy อยู่ Proxy หาชื่อเว็บเอง ไม่ลองซ้ำ
        Err(e) if ask.proxy.trim().is_empty() && dns_failed(&e) => {
            ask.once(&extra, true).map_err(|e2| {
                if dns_failed(&e2) {
                    format!(
                        "{NO_HOST} ทั้ง DNS ของเครื่องและ DNS ของ Cloudflare (ตรวจ Wi-Fi สาย LAN หรือ Proxy)"
                    )
                } else {
                    classify_net_err(&e2)
                }
            })
        }
        Err(e) => Err(classify_net_err(&e)),
        Ok(v) => Ok(v),
    };
    super::net_seen::note(&got);
    // หน้าเว็บของเรื่องที่ตัวดึงแต่ละเว็บโหลดได้ เก็บไว้ดูย้อนหลัง (BUGS ข้อ 987.5)
    if let Ok(v) = &got {
        super::page_tap::seen(ask.url, v);
    }
    got
}

pub(super) fn http_get(url: &str, proxy: &str) -> Result<String, String> {
    http_get_opts(url, proxy, None, APP_UA)
}

pub(crate) fn download_file(url: &str, dest: &Path, proxy: &str) -> Result<(), String> {
    download_with(url, dest, proxy, APP_UA, None)
}

/// เข้ารหัสส่วนที่ต่อเข้าลิงก์ ตัวที่ไม่ใช่ A-Z a-z 0-9 - _ . ~ เป็น %XX · รหัสที่พิมพ์มีวรรค (FC2 PPV 123456) curl ไม่พัง (Gemini ชี้ BUGS ข้อ 527)
pub(crate) fn url_part(s: &str) -> String {
    s.bytes()
        .map(|b| {
            if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) {
                char::from(b).to_string()
            } else {
                format!("%{b:02X}")
            }
        })
        .collect()
}

static PARTIAL_SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// โหลดไฟล์ลง dest แบบกำหนดตัวตนเบราว์เซอร์กับหน้าที่อ้างอิง · รูปของ JavBus ต้องบอกว่ามาจากหน้าเว็บของเขา ไม่งั้น Cloudflare ตอบ 403 (BUGS ข้อ 369.8)
/// DNS ในบ้านหาเว็บไม่เจอลองซ้ำผ่าน Cloudflare แบบเดียวกับ curl_bytes · บอกเหตุผลที่โหลดไม่ได้ (Gemini ชี้ BUGS ข้อ 527)
pub(crate) fn download_with(
    url: &str,
    dest: &Path,
    proxy: &str,
    ua: &str,
    referer: Option<&str>,
) -> Result<(), String> {
    let ask = Ask {
        url,
        proxy,
        ua,
        secs: 25,
        cap: PICTURE_CAP,
    };
    match download_once(&ask, dest, referer, false) {
        Err(e) if proxy.trim().is_empty() && dns_failed(&e) => {
            download_once(&ask, dest, referer, true)
                .map_err(|e2| format!("โหลดรูปปกไม่สำเร็จ {}", classify_net_err(&e2)))
        }
        Err(e) => Err(format!("โหลดรูปปกไม่สำเร็จ {}", classify_net_err(&e))),
        Ok(()) => Ok(()),
    }
}

/// ไฟล์ชั่วคราวของตัวโหลดข้างล่าง <ปลายทาง>.<เลขโปรเซส>-<ลำดับ>.partial
pub(super) fn loading(p: &Path) -> bool {
    let name = p.file_name().unwrap_or_default().to_string_lossy();
    let id = name
        .strip_suffix(".partial")
        .and_then(|n| n.rsplit_once('.'))
        .and_then(|(_, id)| id.split_once('-'));
    let digits = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    id.is_some_and(|(pid, seq)| digits(pid) && digits(seq))
}

/// ลบไฟล์ชั่วคราวที่ค้างจากตอนโปรแกรมปิดกลางทาง · โหลดหนึ่งไฟล์ไม่เกิน 25 วินาที เก่ากว่าสิบนาทีไม่มีใครใช้แล้ว (BUGS ข้อ 1526)
pub(super) fn sweep_partials(dir: &Path) -> usize {
    let stale = |e: &fs::DirEntry| {
        let age = e
            .metadata()
            .and_then(|m| m.modified())
            .ok()?
            .elapsed()
            .ok()?;
        Some(age.as_secs() > 600)
    };
    fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| loading(&e.path()) && stale(e) == Some(true))
        .filter(|e| fs::remove_file(e.path()).is_ok())
        .count()
}

/// โหลดหนึ่งครั้ง · คืน stderr ดิบตอน curl ไม่สำเร็จ · ไฟล์ชั่วคราวต่อท้ายเลขโปรเซสกับลำดับ โหลดพร้อมกันไม่ชน
fn download_once(ask: &Ask, dest: &Path, referer: Option<&str>, doh: bool) -> Result<(), String> {
    if let Some(p) = dest.parent() {
        fs::create_dir_all(p).map_err(|e| format!("สร้างโฟลเดอร์ไม่ได้ {e}"))?;
    }
    let seq = PARTIAL_SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let tmp = PathBuf::from(format!(
        "{}.{}-{seq}.partial",
        dest.display(),
        std::process::id()
    ));
    let mut extra = vec![OsStr::new("-o"), tmp.as_os_str()];
    if let Some(r) = referer {
        extra.extend([OsStr::new("-e"), OsStr::new(r)]);
    }
    ask.once(&extra, doh).inspect_err(|_| {
        let _ = fs::remove_file(&tmp);
    })?;
    let _ = fs::remove_file(dest);
    fs::rename(&tmp, dest).map_err(|e| format!("บันทึกรูปปกไม่ได้ {e}"))
}

#[cfg(test)]
#[path = "fetch_net_tests.rs"]
mod tests;
