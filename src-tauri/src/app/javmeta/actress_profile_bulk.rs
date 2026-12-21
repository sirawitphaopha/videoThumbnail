//! ดึงประวัตินักแสดงทุกคนจาก minnano-av ทีละขั้น (BUGS ข้อ 584.119 พี่กัน "เอาตามเธอ เเต่ไม่เอาบันทึกอัตโนมัต มันต้องมี popup ขึ้นมาเหมือนหน้าดึงต่างๆ")
//! หน้าจอเปิดหน้าค้นหาของแต่ละคนในหน้าต่างเว็บ แล้วเรียก jav_actress_profile_step อ่านหน้าที่เปิดอยู่
//! ค้นด้วยชื่อคันจิที่ตรงคนเดียว เว็บพาไปหน้าประวัติเลย (ลองจริง 黒瀬萌衣 ได้ actress956841.html)
//! ชื่อซ้ำหลายคนขึ้นตารางผลค้นหา table.tbllist ชื่อคนละหัวข้อ h2.ttl มีลิงก์ actress<เลข>.html
//! ไม่บันทึกอะไรเอง ผลทุกคนกลับไปขึ้นหน้าต่างให้เลือกก่อนบันทึก · ห้ามใช้ unsafe / unwrap / expect

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use super::actress_profile::{ActressProfile, parse_profile};

/// คนที่ค้นเจอในหน้าผลค้นหา
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Candidate {
    pub name: String,
    pub url: String,
}

/// ผลหนึ่งขั้น · profile อ่านหน้าประวัติได้ · hop ผลค้นหามีคนชื่อตรงคนเดียว พาไปหน้านั้นแล้ว ให้เรียกซ้ำหลังหน้าโหลด
/// · many เจอหลายคน ให้ผู้ใช้เลือก · none ไม่เจอใคร
#[derive(Debug, Clone, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ProfileStep {
    pub kind: String,
    pub profile: Option<ActressProfile>,
    pub candidates: Vec<Candidate>,
    pub url: String,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct StepPage {
    html: String,
    url: String,
    photo: String,
    cands: Vec<Candidate>,
    hop: bool,
}

/// สคริปต์อ่านหน้าที่เปิดอยู่ · หน้าประวัติส่งตาราง · หน้าผลค้นหาส่งรายชื่อ และพาไปหน้าของคนที่ชื่อตรงกับ WANT คนเดียว
const STEP_JS: &str = r#"(() => { try {
  const want = WANT;
  const prev = document.title;
  const t = [...document.querySelectorAll('table')].find((x) => x.textContent.includes('生年月日') || x.textContent.includes('サイズ'));
  let photo = '', cands = [], hop = false;
  if (t) {
    const fz = [...document.querySelectorAll('a')].find((a) => (a.textContent || '').includes('FANZAページ'));
    for (let n = fz; n && !photo && n !== document.body; n = n.parentElement) { const im = n.querySelector('img'); if (im && im.naturalWidth >= 100) photo = im.src; }
    if (!photo) { const im = [...document.images].find((x) => /minnano-av\.com\/.*actress/i.test(x.src) && x.naturalWidth >= 100); if (im) photo = im.src; }
  } else {
    const seen = new Set();
    for (const a of document.querySelectorAll('table.tbllist h2.ttl a, table.tbllist h2 a')) {
      if (!/actress\d+\.html/.test(a.href) || seen.has(a.href)) continue;
      seen.add(a.href); cands.push({ name: (a.textContent || '').trim(), url: a.href });
    }
    // ชื่อในผลค้นหาบางแถวมี / ติดท้าย (浅海なみ/) ตัดก่อนเทียบ · ทุกแถวลิงก์หน้าเดียวกันคือคนเดียวที่เว็บมีรายการซ้ำ (BUGS ข้อ 584.185)
    // วรรคกับจุดกลางในชื่อไม่นับ 黒瀬 萌衣 ตรงกับ 黒瀬萌衣 (Gemini รอบสอง BUGS ข้อ 584.239)
    const clean = (s) => s.replace(/[\/／\s]+$/, '').replace(/[（(].*$/, '').replace(/[\s　・]+/g, '');
    const urls = [...new Set(cands.map((c) => c.url))];
    const exact = cands.filter((c) => clean(c.name) === clean(want));
    const go = urls.length === 1 ? urls[0] : (exact.length === 1 ? exact[0].url : '');
    if (go) { hop = true; setTimeout(() => { location.href = go; }, 50); }
  }
  document.title = '__MK_JAV__:' + JSON.stringify({ html: t ? t.outerHTML : '', url: location.href, photo, cands, hop });
  setTimeout(() => { try { if (!prev.startsWith('__MK_JAV')) document.title = prev; } catch (_) {} }, 1500);
} catch (e) { document.title = '__MK_JAV__:{"html":"","url":""}'; } })();"#;

/// สคริปต์ที่ใส่ชื่อที่ค้นแล้ว (เข้ารหัสแบบ JSON กันเครื่องหมายคำพูดในชื่อ)
pub(crate) fn step_js(want: &str) -> String {
    STEP_JS.replace(
        "WANT",
        &serde_json::to_string(want).unwrap_or_else(|_| "\"\"".into()),
    )
}

/// แปลผลจากสคริปต์เป็นขั้น (แยกออกมาให้เทสได้โดยไม่ต้องเปิดหน้าต่างเว็บ)
pub(crate) fn step_of(raw: &str, today: &str) -> Result<ProfileStep, String> {
    let page: StepPage =
        serde_json::from_str(raw).map_err(|e| format!("แปลงข้อมูลจากหน้าเว็บไม่ได้ {e}"))?;
    if !page.url.contains("minnano-av.com") {
        return Err(
            "แท็บที่เลือกในหน้าต่างเว็บไม่ใช่หน้า minnano-av อาจติดด่าน Cloudflare ผ่านด่านในหน้าต่างเว็บก่อน".into(),
        );
    }
    if let Some(mut p) = parse_profile(&page.html) {
        p.url.clone_from(&page.url);
        p.photo = page.photo;
        p.at = today.to_string();
        return Ok(ProfileStep {
            kind: "profile".into(),
            profile: Some(p),
            candidates: vec![],
            url: page.url,
        });
    }
    let kind = if page.hop {
        "hop"
    } else if page.cands.is_empty() {
        "none"
    } else {
        "many"
    };
    Ok(ProfileStep {
        kind: kind.into(),
        profile: None,
        candidates: page.cands,
        url: page.url,
    })
}

/// อ่านหน้า minnano-av ที่เปิดอยู่ในหน้าต่างเว็บหนึ่งขั้น ไม่บันทึก
#[tauri::command]
pub async fn jav_actress_profile_step(
    app: AppHandle,
    want: String,
    tab: Option<String>,
) -> Result<ProfileStep, String> {
    let raw = super::webview::eval_for_title(&app, tab.as_deref(), &step_js(&want)).await?;
    step_of(&raw, &crate::app::actlog::now_local().ymd())
}

/// ชั้นสแกนบนหน้าเว็บตอนอ่านประวัติ เส้นแสงชมพูวิ่งบนลงล่าง ตารางประวัติมีกรอบเรืองแสง ป้ายชื่อคนมุมขวาบน
/// กดทะลุได้ ไม่บังการผ่านด่าน · ถอดด้วย on=false (BUGS ข้อ 584.205 พี่กัน "เรานึกว่ามันจะแสกนที่เพจ")
const SCAN_FX_JS: &str = r#"(() => { try {
  const on = __ON__, label = __LABEL__;
  document.getElementById('__mk_scan')?.remove();
  document.querySelectorAll('.__mk_scan_hit').forEach((e) => e.classList.remove('__mk_scan_hit'));
  if (!on) return;
  const st = document.getElementById('__mk_scan_css') || Object.assign(document.createElement('style'), { id: '__mk_scan_css' });
  st.textContent = `#__mk_scan{position:fixed;inset:0;z-index:2147483647;pointer-events:none;background:rgba(214,69,127,.06)}
#__mk_scan .l{position:absolute;left:0;right:0;height:90px;top:-90px;background:linear-gradient(180deg,transparent,rgba(232,92,145,.18) 70%,rgba(255,120,170,.95) 98%,transparent);box-shadow:0 2px 14px rgba(232,92,145,.8);animation:__mk_scan 1.4s cubic-bezier(.45,.05,.35,1) infinite}
#__mk_scan .c{position:absolute;top:14px;right:16px;padding:6px 14px;border-radius:99px;background:rgba(155,47,92,.92);color:#fff;font:600 14px/1.4 sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.3)}
@keyframes __mk_scan{to{top:100%}}
.__mk_scan_hit{outline:2px solid rgba(255,120,170,.95)!important;outline-offset:4px;box-shadow:0 0 0 6px rgba(232,92,145,.25),0 0 24px rgba(232,92,145,.6)!important;transition:box-shadow .3s}`;
  document.head.appendChild(st);
  const fx = document.createElement('div');
  fx.id = '__mk_scan';
  fx.innerHTML = '<div class="l"></div><div class="c"></div>';
  fx.querySelector('.c').textContent = label;
  document.body.appendChild(fx);
  const t = [...document.querySelectorAll('table')].find((x) => x.textContent.includes('生年月日') || x.textContent.includes('サイズ'));
  if (t) t.classList.add('__mk_scan_hit');
} catch (e) {} })()"#;

pub(crate) fn scan_fx_js(on: bool, label: &str) -> String {
    SCAN_FX_JS
        .replace("__ON__", if on { "true" } else { "false" })
        .replace(
            "__LABEL__",
            &serde_json::to_string(label).unwrap_or_else(|_| "\"\"".into()),
        )
}

/// ใส่หรือถอดชั้นสแกนบนหน้าเว็บ ไม่รอผล หน้าต่างเว็บยังไม่เปิดก็ไม่เป็นไร
#[tauri::command]
pub fn jav_web_scan_fx(app: AppHandle, on: bool, label: String) {
    if let Some(w) = super::browser::active(&app) {
        let _ = w.eval(scan_fx_js(on, &label));
    }
}
