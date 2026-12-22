//! เก็บหน้าเว็บที่เปิดอยู่ในหน้าต่างเว็บ พร้อมกับตอนกดอ่านทั้งหน้า (BUGS ข้อ 987.5)
//! ชื่อหน้าส่งข้อมูลได้ครั้งละราว 4,000 ไบต์ อ่านทั้งหน้าแบบ webview_html.rs ต้องส่งหลายสิบท่อน
//! ให้หน้าเว็บบีบด้วย gzip แล้วแปลงเป็น base64 ก่อน หน้า JavLibrary 64 KB เหลือไม่กี่ท่อน
//! ห้ามใช้ unsafe / unwrap / expect

use serde::Deserialize;
use tauri::AppHandle;

use super::webview::eval_for_title;

/// ท่อนละกี่ตัวอักษร base64 เป็นอักษรอังกฤษล้วน ตัวละไบต์
const CHUNK: usize = 3_600;
/// หน้าที่บีบแล้วยาวสุดที่รับ ราว 60 ท่อน เกินนี้ข้าม ไม่ให้ปุ่มอ่านค้างนาน
const MAX_LEN: usize = 220_000;

/// บีบหน้าเว็บเก็บไว้ในหน้า แล้วบอกความยาวกับที่อยู่ · คืนชื่อหน้าเดิมใน CLEAR_JS
const START_JS: &str = r#"(async () => {
  const prev = document.title;
  if (!prev.startsWith('__MK_JAV')) window.__mkPrev = prev;
  try {
    const gz = new Blob([document.documentElement.outerHTML]).stream().pipeThrough(new CompressionStream('gzip'));
    const b = new Uint8Array(await new Response(gz).arrayBuffer());
    let s = '';
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
    window.__mkGz = btoa(s);
    document.title = '__MK_JAV__:' + JSON.stringify({ len: window.__mkGz.length, url: location.href });
  } catch (_) {
    document.title = '__MK_JAV__:{"len":0,"url":""}';
  }
})();"#;

const CLEAR_JS: &str = "try { if (window.__mkPrev !== undefined) document.title = window.__mkPrev; delete window.__mkPrev; delete window.__mkGz; } catch (_) {}";

/// at กำกับทุกท่อน ผลของท่อนก่อนที่มาช้าไม่ถูกนับเป็นท่อนนี้
fn part_js(at: usize) -> String {
    format!(
        "document.title = '__MK_JAV__:' + JSON.stringify({{ at: {at}, part: (window.__mkGz || '').slice({at}, {at} + {CHUNK}) }});"
    )
}

#[derive(Debug, Deserialize)]
struct Head {
    len: usize,
    url: String,
}

#[derive(Debug, Deserialize)]
struct Part {
    at: usize,
    part: String,
}

/// ต่อท่อนเข้าข้อความ · ตำแหน่งไม่ตรงหรือท่อนว่างคือหน้าเว็บเปลี่ยนระหว่างอ่าน
fn add_part(out: &mut String, json: &str) -> Result<(), String> {
    let p: Part = serde_json::from_str(json).map_err(|e| format!("แปลงท่อนหน้าเว็บไม่ได้ {e}"))?;
    if p.at != out.len() || p.part.is_empty() {
        return Err("หน้าเว็บเปลี่ยนระหว่างเก็บ".into());
    }
    out.push_str(&p.part);
    Ok(())
}

fn unpack(b64: &str) -> Result<Vec<u8>, String> {
    use base64::Engine;
    base64::engine::general_purpose::STANDARD
        .decode(b64)
        .map_err(|e| format!("ถอดหน้าเว็บที่บีบไว้ไม่ได้ {e}"))
}

async fn read(app: &AppHandle, tab: Option<&str>) -> Result<(String, Vec<u8>), String> {
    let head = eval_for_title(app, tab, START_JS).await?;
    let head: Head = serde_json::from_str(&head).map_err(|e| format!("แปลงหัวหน้าเว็บไม่ได้ {e}"))?;
    if head.len == 0 || head.len > MAX_LEN {
        return Err(format!("หน้าเว็บบีบแล้วยาว {} ตัวอักษร ไม่เก็บ", head.len));
    }
    let mut b64 = String::with_capacity(head.len);
    while b64.len() < head.len {
        let part = eval_for_title(app, tab, &part_js(b64.len())).await?;
        add_part(&mut b64, &part)?;
    }
    Ok((head.url, unpack(&b64)?))
}

/// ที่อยู่กับหน้าเว็บที่บีบแล้วของแท็บนี้ · ล้างของที่ฝากไว้ในหน้าทุกทางออก
pub(super) async fn page_gz(
    app: &AppHandle,
    tab: Option<&str>,
) -> Result<(String, Vec<u8>), String> {
    let out = read(app, tab).await;
    if let Some(w) = super::browser::tab_for(app, tab) {
        w.eval(CLEAR_JS).ok();
    }
    out
}

#[cfg(test)]
#[path = "webview_pack_tests.rs"]
mod tests;
