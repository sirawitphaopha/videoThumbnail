//! ปกความละเอียดสูงจากที่เก็บรูปใหญ่ของ FANZA XCITY กับ av-channel · สองเว็บหลังตามวิธีของ Javinizer Go 1.8.0 (MIT · internal/scraper/xcity avchannel)
//! (BUGS ข้อ 475.1 475.4 พี่กันถาม "เว็บไหนนะที่รูปความละเอียดสูง")
//! FANZA เก็บรูปเดียวกันไว้สองที่ pics.dmm.co.jp กว้าง 800 จุด กับ awsimgsrc.dmm.co.jp/pics_dig กว้างราว 2184 จุด (BUGS ข้อ 738)
//! สองเว็บนี้ให้แค่รูป ไม่เอาข้อมูลอื่น · XCITY มีสแกนกล่องเต็มหน้าหลัง (package-b) · av-channel มีปกแนวนอนราว 1280 จุด (pac_a.jpg)
//! ปก FANZA รุ่นเก่ากว้าง 800 จุด จึงรับเฉพาะรูปที่กว้างตั้งแต่ 1000 จุด วัดจากหัวไฟล์ JPEG โดยโหลดแค่ 64 KB แรก
//! ห้ามใช้ unsafe / unwrap / expect

use super::fetch::{BROWSER_UA, http_get_head, url_part};
use super::fetch_html::between;
use super::fetch_more::get;
use super::pace;

/// ปกที่แคบกว่านี้ไม่ใช่ความละเอียดสูง (Javinizer ใช้ 1000 จุดทั้งสองเว็บ)
pub const MIN_WIDTH: u32 = 1000;
/// ชื่อที่ขึ้นบนการ์ดของรูปจากที่เก็บรูปใหญ่
pub const BIG_SITE: &str = "FANZA รูปใหญ่";

/// กว้าง สูง จากหัวไฟล์ JPEG (ช่อง SOF0 ถึง SOF15 ยกเว้น DHT DAC JPG) · ไม่ใช่ JPEG หรือหัวขาดคืน None
pub fn jpeg_size(b: &[u8]) -> Option<(u32, u32)> {
    if b.len() < 4 || b[0] != 0xFF || b[1] != 0xD8 {
        return None;
    }
    let mut i = 2;
    while i + 9 <= b.len() {
        if b[i] != 0xFF {
            i += 1;
            continue;
        }
        let marker = b[i + 1];
        if marker == 0xFF {
            i += 1;
            continue;
        }
        // ถึงข้อมูลภาพ (SOS) หรือจบไฟล์ (EOI) แล้วยังไม่เจอขนาด เลิก ไม่สแกนเข้าข้อมูลภาพแล้วจับไบต์สุ่มเป็นขนาด (Gemini ชี้ BUGS ข้อ 552)
        if marker == 0xD9 || marker == 0xDA {
            return None;
        }
        // ตัวคั่นที่ไม่มีความยาวตามหลัง
        if marker == 0x00 || marker == 0xD8 || marker == 0x01 || (0xD0..=0xD7).contains(&marker) {
            i += 2;
            continue;
        }
        let len = usize::from(b[i + 2]) << 8 | usize::from(b[i + 3]);
        if (0xC0..=0xCF).contains(&marker) && !matches!(marker, 0xC4 | 0xC8 | 0xCC) {
            if len < 7 {
                return None;
            }
            let h = u32::from(b[i + 5]) << 8 | u32::from(b[i + 6]);
            let w = u32::from(b[i + 7]) << 8 | u32::from(b[i + 8]);
            return if w > 0 && h > 0 { Some((w, h)) } else { None };
        }
        if len < 2 {
            return None;
        }
        i += 2 + len;
    }
    None
}

/// แยกรหัสเป็นชื่อค่ายกับเลข STAR-835 star835 เป็น ("STAR", "835") · เลขตัดศูนย์หน้าไว้เทียบ
pub fn label_number(code: &str) -> Option<(String, String)> {
    let c: String = code
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .collect::<String>()
        .to_ascii_uppercase();
    let label: String = c.chars().take_while(char::is_ascii_alphabetic).collect();
    let number = &c[label.len()..];
    if label.is_empty() || number.is_empty() || !number.chars().all(|x| x.is_ascii_digit()) {
        return None;
    }
    Some((label, number.to_string()))
}

fn same_ln(other: &str, label: &str, number: &str) -> bool {
    label_number(other).is_some_and(|(l, n)| {
        l.eq_ignore_ascii_case(label) && n.trim_start_matches('0') == number.trim_start_matches('0')
    })
}

// ---------------------------------------------------------------- XCITY

/// หน้าค้นหาของ XCITY · ค้นด้วยชื่อค่ายติดเลข
/// 🔴 หน้า /result_published/ เดิมดีดทุกคำค้นไปเป็นผลงานของเว็บเอง ได้รายการชุดเดียวกันทุกรหัส จึงไม่เคยเจอปก (BUGS ข้อ 738.2 ลองจริง 19 ธ.ค. 2569)
pub fn xcity_search_url(label: &str, number: &str) -> String {
    format!("https://xcity.jp/result/?q={label}{number}&num=30")
}

/// หน้าเรื่องในกล่องผลค้นหา (ไม่เกิน 3 เรื่องแบบ Javinizer)
pub fn xcity_detail_links(html: &str) -> Vec<String> {
    // ไล่จากต้นกล่องผลค้นหาไปเลย ไม่ตัดที่ </div> ตัวแรก กล่องย่อยข้างในตัดลิงก์หาย (Gemini ชี้ BUGS ข้อ 552) · ผลค้นหามาก่อนเสมอ เก็บไม่เกิน 3
    let Some(i) = html.find("<div id=\"searchResult\">") else {
        return vec![];
    };
    let box_ = html.get(i..).unwrap_or_default();
    let mut out: Vec<String> = vec![];
    for part in box_.split("href=\"/avod/detail/?id=").skip(1) {
        let id: String = part.chars().take_while(char::is_ascii_digit).collect();
        let url = format!("https://xcity.jp/avod/detail/?id={id}");
        if !id.is_empty() && !out.contains(&url) {
            out.push(url);
        }
        if out.len() == 3 {
            break;
        }
    }
    out
}

/// รูปสแกนกล่องเต็ม (หน้าหลังกับหน้าปก) ของหน้าเรื่องที่เลขสินค้าตรง · ที่อยู่รูปเต็มอยู่ fs.xcity.jp/imgsrc/
pub fn xcity_spread(html: &str, label: &str, number: &str) -> Option<String> {
    let hinban = between(html, "<span id=\"hinban\">", "</span>")?.trim();
    if !same_ln(hinban, label, number) {
        return None;
    }
    let after = html.split("//faws.xcity.jp/package-b/").nth(1)?;
    let path = after.split(['"', '\'', ' ', ')', '>']).next()?;
    let image = &path[path.find("image/")?..];
    // ตัด ?v=1 #... ก่อนดูนามสกุล (Gemini ชี้ BUGS ข้อ 552)
    let image = image.split(['?', '#']).next().unwrap_or(image);
    let lower = image.to_ascii_lowercase();
    Some(
        if lower.ends_with(".jpg")
            || lower.ends_with(".jpeg")
            || lower.ends_with(".png")
            || lower.ends_with(".webp")
        {
            format!("https://fs.xcity.jp/imgsrc/{image}")
        } else {
            format!("https://faws.xcity.jp/package-b/large/{image}")
        },
    )
}

// ---------------------------------------------------------------- av-channel

/// คำค้นของ av-channel · ค้นแบบตรงตัว บางเรื่องเขียนเลขห้าหลักเติมศูนย์ (KMDS-00078) จึงลองทั้งสองแบบ
pub fn avch_keywords(label: &str, number: &str) -> Vec<String> {
    let mut k = vec![format!("{label}-{number}")];
    if number.len() < 5 {
        k.push(format!("{label}-{number:0>5}"));
    }
    k
}

/// รหัสหน้าเรื่องของ av-channel ที่ตรงรหัส จากลิงก์ /c/<รหัส>/
pub fn avch_site_id(html: &str, label: &str, number: &str) -> Option<String> {
    for part in html.split("href=\"/c/").skip(1) {
        let id = part.split('/').next().unwrap_or("");
        if !id.is_empty()
            && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
            && same_ln(id, label, number)
        {
            return Some(id.to_ascii_uppercase());
        }
    }
    None
}

/// ปกแนวนอนใหญ่ของ av-channel
pub fn avch_cover(site_id: &str) -> String {
    let site_id = site_id.trim().to_ascii_uppercase();
    let first = site_id.chars().next().map(String::from).unwrap_or_default();
    format!("https://img2.av-channel.com/pict/{first}/{site_id}/P/pac_a.jpg")
}

// ---------------------------------------------------------------- FANZA

/// ที่เก็บรูปใหญ่ของ FANZA จากลิงก์ปกปกติ · ลิงก์ของเว็บอื่นคืนว่าง
pub fn fanza_big(url: &str) -> Option<String> {
    let path = url
        .split_once("pics.dmm.co.jp/")?
        .1
        .split(['?', '#'])
        .next()?;
    path.ends_with("pl.jpg").then(|| {
        format!(
            "https://awsimgsrc.dmm.co.jp/pics_dig/{}",
            path.replace("mono/movie/adult/", "mono/movie/")
        )
    })
}

// ---------------------------------------------------------------- หาทุกที่

/// ใช้เป็นปกได้ไหม · กว้างถึงเกณฑ์และเป็นแนวนอน (XCITY บางเรื่องมีแต่หน้าปกแนวตั้ง เอามาแทนปกทั้งกล่องแล้วปกนอนหาย)
pub fn is_big_spread((w, h): (u32, u32)) -> bool {
    w >= MIN_WIDTH && w > h
}

/// ปกความละเอียดสูง (ชื่อเว็บ, ที่อยู่รูป) เรียงตามที่ถาม FANZA XCITY av-channel
/// all เก็บทุกที่ที่มีไว้ให้กดเลือก · ไม่ all หยุดที่แรกที่เจอ · known ลิงก์ปกที่ดึงได้แล้ว ใช้หารูปใหญ่ของ FANZA
pub(super) fn hires_covers(
    code: &str,
    known: &[&str],
    proxy: &str,
    skip: &[String],
    all: bool,
) -> Vec<(&'static str, String)> {
    // เว็บที่ปิดไว้ในหน้าตั้งค่าไม่ลอง (BUGS ข้อ 476.5)
    let on = |site: &str| !skip.iter().any(|s| s == site);
    let big = |url: &str| {
        http_get_head(url, proxy, BROWSER_UA)
            .ok()
            .and_then(|b| jpeg_size(&b))
            .is_some_and(is_big_spread)
    };
    let fanza = || -> Option<String> {
        let mut tried: Vec<String> = vec![];
        for url in known.iter().filter_map(|u| fanza_big(u)) {
            if !tried.contains(&url) && big(&url) {
                return Some(url);
            }
            tried.push(url);
        }
        None
    };
    let lab = label_number(code);
    let xcity = || {
        lab.as_ref()
            .and_then(|(l, n)| from_xcity(l, n, proxy).filter(|u| big(u)))
    };
    let avch = || lab.as_ref().and_then(|(l, n)| from_avch(l, n, proxy, &big));
    let mut out: Vec<(&'static str, String)> = vec![];
    // เก็บปกจากทุกเว็บ ถามสามที่พร้อมกัน ผลเรียงตามลำดับเดิม (พี่กันสั่ง "ทำเลย ถามสามที่พร้อมกัน" BUGS ข้อ 941)
    if all {
        let (f, x, a) = std::thread::scope(|sc| {
            let f = sc.spawn(|| if on("FANZA") { fanza() } else { None });
            let x = sc.spawn(|| if on("XCITY") { xcity() } else { None });
            let a = sc.spawn(|| if on("av-channel") { avch() } else { None });
            (
                f.join().ok().flatten(),
                x.join().ok().flatten(),
                a.join().ok().flatten(),
            )
        });
        out.extend(f.map(|u| (BIG_SITE, u)));
        out.extend(x.map(|u| ("XCITY", u)));
        out.extend(a.map(|u| ("av-channel", u)));
        return out;
    }
    // ไม่เก็บทุกเว็บ ถามทีละที่ เจอใบแรกแล้วหยุด ไม่ยิงเว็บเกินจำเป็น
    if let Some(u) = on("FANZA").then(fanza).flatten() {
        out.push((BIG_SITE, u));
    } else if let Some(u) = on("XCITY").then(xcity).flatten() {
        out.push(("XCITY", u));
    } else if let Some(u) = on("av-channel").then(avch).flatten() {
        out.push(("av-channel", u));
    }
    out
}

/// รูปกล่องเต็มของเรื่องที่เลขสินค้าตรง
fn from_xcity(label: &str, number: &str, proxy: &str) -> Option<String> {
    let list = pace::call("XCITY", || get(&xcity_search_url(label, number), proxy)).ok()?;
    xcity_detail_links(&list).into_iter().find_map(|url| {
        let page = pace::call("XCITY", || get(&url, proxy)).ok()?;
        xcity_spread(&page, label, number)
    })
}

/// ปกไม่ใช่แบบกว้าง ลองคำค้นถัดไป ไม่จบตรงนั้น (Gemini ชี้ BUGS ข้อ 529)
fn from_avch(label: &str, number: &str, proxy: &str, big: &dyn Fn(&str) -> bool) -> Option<String> {
    avch_keywords(label, number).into_iter().find_map(|kw| {
        let url = format!(
            "https://www.av-channel.com/keyword/?searchKeyword={}",
            url_part(&kw)
        );
        let page = pace::call("av-channel", || get(&url, proxy)).ok()?;
        avch_site_id(&page, label, number)
            .map(|id| avch_cover(&id))
            .filter(|img| big(img))
    })
}

#[cfg(test)]
#[path = "fetch_hires_tests.rs"]
mod fetch_hires_tests;
