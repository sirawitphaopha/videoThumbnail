//! คืนหน้าเว็บทั้งหน้าที่แท็บของหน้าต่างเว็บเปิดอยู่ ตรงตามที่เว็บส่งมา ไม่แกะ ไม่บันทึก (BUGS ข้อ 931.9)
//! ใช้เก็บหน้าเว็บดิบของ JavLibrary ตอนดึงคลังทดสอบ เว็บนี้มีด่าน Cloudflare ต้องให้หน้าต่างเว็บที่ผ่านด่านแล้วเป็นคนเปิด
//! ส่งผลกลับทาง document.title แบบเดียวกับปุ่มอ่านทั้งหน้าและประวัตินักแสดง (webview::eval_for_title)
//! ชื่อหน้ารับได้ราว 4,000 ตัวอักษร หน้าเต็มถูกตัด (ลองจริง 21 ธ.ค. 2569 ขาดที่ตัวที่ 4,085) จึงส่งทีละท่อน

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Webview};

use super::webview::eval_in;

/// ท่อนละกี่ตัวอักษร · เพดานชื่อหน้าราว 4,000 ไบต์ ญี่ปุ่นล้วนตัวละ 3 ไบต์ 1,000 ตัวได้ 3,000 ไบต์
/// (วัดจริง 1,500 ตัวญี่ปุ่นล้วนได้ 4,522 ไบต์ เกินเพดาน)
const CHUNK: usize = 1_000;
/// หน้าเว็บยาวสุดที่รับ เกินคืนข้อผิดพลาด ไม่ตัดเงียบ
const MAX_LEN: usize = 5_000_000;

/// เก็บหน้าเว็บกับชื่อหน้าเดิมไว้ในหน้า แล้วส่งความยาวกับที่อยู่กลับมาก่อน
/// ไม่ตั้งเวลาคืนชื่อหน้า · ตัวตั้งเวลา 0.8 วินาทีของท่อนแรกเคยคืนชื่อหน้าทับผลของท่อนที่ 10 (ลองจริง 21 ธ.ค. 2569 ค้างที่ตำแหน่ง 9,000)
/// ชื่อหน้าเดิมคืนครั้งเดียวใน CLEAR_JS ตอนอ่านครบ
const START_JS: &str = r#"(() => {
  const prev = document.title;
  if (!prev.startsWith('__MK_JAV')) window.__mkPrev = prev;
  try {
    window.__mkHtml = document.documentElement.outerHTML;
    document.title = '__MK_JAV__:' + JSON.stringify({ len: window.__mkHtml.length, url: location.href });
  } catch (e) {
    document.title = '__MK_JAV__:{"len":0,"url":""}';
  }
})();"#;

/// คืนชื่อหน้าเดิม แล้วล้างของที่เก็บไว้ในหน้า ไม่รอผล
const CLEAR_JS: &str = "try { if (window.__mkPrev !== undefined) document.title = window.__mkPrev; delete window.__mkPrev; delete window.__mkHtml; } catch (_) {}";

/// สคริปต์ส่งท่อนที่เริ่มตำแหน่ง start · ท่อนจบที่ตัวแรกของคู่อักขระพิเศษ (อีโมจิ) ถอยหนึ่งตัวไม่ให้คู่ขาด
/// คืนท่อนกับตำแหน่งถัดไป ให้ฝั่ง Rust เดินต่อจากตำแหน่งที่หน้าเว็บบอก
fn chunk_js(start: usize) -> String {
    format!(
        r#"(() => {{
  try {{
    const h = window.__mkHtml || '';
    let end = Math.min(h.length, {start} + {CHUNK});
    if (end < h.length && end > {start} + 1) {{ const c = h.charCodeAt(end - 1); if (c >= 0xD800 && c <= 0xDBFF) end -= 1; }}
    document.title = '__MK_JAV__:' + JSON.stringify({{ part: h.slice({start}, end), next: end }});
  }} catch (e) {{
    document.title = '__MK_JAV__:{{"part":"","next":0}}';
  }}
}})();"#
    )
}

#[derive(Debug, Deserialize)]
struct Head {
    len: usize,
    url: String,
}

#[derive(Debug, Deserialize)]
struct Part {
    part: String,
    next: usize,
}

/// หน้าเว็บทั้งหน้ากับที่อยู่ของหน้านั้น
#[derive(Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct PageHtml {
    pub html: String,
    pub url: String,
}

fn parse_head(json: &str) -> Result<Head, String> {
    let h: Head = serde_json::from_str(json).map_err(|e| format!("แปลงหน้าเว็บไม่ได้ {e}"))?;
    if h.len == 0 {
        return Err("อ่านหน้าเว็บไม่ได้ หน้ายังโหลดไม่เสร็จหรือไม่ได้เปิดหน้าไหนไว้".into());
    }
    if h.len > MAX_LEN {
        return Err(format!("หน้าเว็บยาว {} ตัวอักษร เกินที่รับ {MAX_LEN}", h.len));
    }
    Ok(h)
}

/// ตำแหน่งถัดไปต้องเดินหน้าเสมอ ไม่งั้นวนไม่จบ
fn parse_part(json: &str, start: usize) -> Result<Part, String> {
    let p: Part = serde_json::from_str(json).map_err(|e| format!("แปลงท่อนหน้าเว็บไม่ได้ {e}"))?;
    if p.next <= start {
        return Err(format!(
            "อ่านท่อนหน้าเว็บที่ตำแหน่ง {start} ไม่ได้ หน้าเว็บอาจเปลี่ยนระหว่างอ่าน"
        ));
    }
    Ok(p)
}

/// อ่านทุกท่อนต่อกันจนครบความยาว ท่อนไหนไม่มาคืนข้อผิดพลาด ไม่คืนครึ่งเดียว · ask ขอท่อนที่เริ่มตำแหน่งนี้
async fn read_parts<F: Future<Output = Result<String, String>>>(
    len: usize,
    ask: impl Fn(usize) -> F,
) -> Result<String, String> {
    let mut html = String::with_capacity(len);
    let mut at = 0;
    while at < len {
        let json = ask(at)
            .await
            .map_err(|e| format!("ท่อนที่ตำแหน่ง {at} จาก {len} {e}"))?;
        let p = parse_part(&json, at)?;
        html.push_str(&p.part);
        at = p.next;
    }
    Ok(html)
}

/// ข้อความที่สคริปต์ฝากไว้ในหน้า · head คือหัวที่สคริปต์ส่งทางชื่อหน้า บอกความยาว
/// ปุ่มอ่านทั้งหน้า ลากกรอบ และหน้าเว็บดิบใช้ทางเดียวกัน ยาวแค่ไหนก็ไม่ขาด (BUGS ข้อ 1526)
pub(super) async fn left_in_page(w: &Webview, head: &str) -> Result<PageHtml, String> {
    let head = parse_head(head)?;
    let res = read_parts(
        head.len,
        |at| async move { eval_in(w, &chunk_js(at)).await },
    )
    .await;
    // ล้างที่เก็บในหน้าทุกทางออก ล้างไม่ได้ก็ไม่เสียหาย หน้าถัดไปที่เปิดล้างเอง
    w.eval(CLEAR_JS).ok();
    Ok(PageHtml {
        html: res?,
        url: head.url,
    })
}

/// หน้าเว็บทั้งหน้าของแท็บที่เลือกในหน้าต่างเว็บ อ่านอย่างเดียว · tab คืองานที่ขออ่าน แท็บของงานนั้น (BUGS ข้อ 968)
#[tauri::command]
pub async fn jav_web_html(app: AppHandle, tab: Option<String>) -> Result<PageHtml, String> {
    let w = super::webview::tab_of(&app, tab.as_deref())?;
    let head = eval_in(&w, START_JS)
        .await
        .map_err(|e| format!("ขั้นเริ่ม {e}"))?;
    left_in_page(&w, &head).await
}

#[cfg(test)]
#[path = "webview_html_tests.rs"]
mod tests;
