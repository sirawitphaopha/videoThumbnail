//! หน้าต่าง WebView2 สำหรับให้ผู้ใช้เปิดเว็บหนังผู้ใหญ่และกดยืนยันด้วยตัวเอง (บล็อกป๊อปอัป/โฆษณา + ล็อกโดเมน + จำคุกกี้)
//! ห้ามใช้ unsafe / unwrap / expect

use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Deserialize;
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder};

use crate::app::actlog;
use crate::app::lock::LockExt;

use super::{Actress, JavMeta, JavMetaStore};

const WIN_LABEL: &str = "jav-web";
const REGION_JS: &str = r#"
(() => {
  if (document.getElementById('__mk_snip_ov')) return;
  const ov = document.createElement('div');
  ov.id = '__mk_snip_ov';
  ov.style.cssText = 'position:fixed;inset:0;z-index:2147483647;cursor:crosshair;background:rgba(20,10,16,0.18);user-select:none;';
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;border:2px dashed #e11d48;background:rgba(225,29,72,0.12);pointer-events:none;display:none;';
  const tip = document.createElement('div');
  tip.textContent = 'ลากกรอบครอบส่วนที่ต้องการดึงข้อมูล (กด Esc เพื่อยกเลิก)';
  tip.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);background:#1f1218;color:#fff;padding:6px 14px;border-radius:99px;font:600 13px sans-serif;pointer-events:none;';
  ov.append(box, tip);
  document.documentElement.appendChild(ov);

  let sx = 0, sy = 0, down = false;
  const cleanup = () => { ov.remove(); window.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') cleanup(); };
  window.addEventListener('keydown', onKey);

  ov.addEventListener('mousedown', (e) => {
    down = true; sx = e.clientX; sy = e.clientY;
    box.style.display = 'block';
    box.style.left = sx + 'px'; box.style.top = sy + 'px';
    box.style.width = '0px'; box.style.height = '0px';
  });
  ov.addEventListener('mousemove', (e) => {
    if (!down) return;
    const x = Math.min(sx, e.clientX), y = Math.min(sy, e.clientY);
    const w = Math.abs(e.clientX - sx), h = Math.abs(e.clientY - sy);
    box.style.left = x + 'px'; box.style.top = y + 'px';
    box.style.width = w + 'px'; box.style.height = h + 'px';
  });
  ov.addEventListener('mouseup', (e) => {
    if (!down) return;
    down = false;
    const r = { left: Math.min(sx, e.clientX), top: Math.min(sy, e.clientY), right: Math.max(sx, e.clientX), bottom: Math.max(sy, e.clientY) };
    cleanup();
    if (r.right - r.left < 8 || r.bottom - r.top < 8) return;
    const hit = (el) => {
      const b = el.getBoundingClientRect();
      return b.width > 0 && b.height > 0 && b.right >= r.left && b.left <= r.right && b.bottom >= r.top && b.top <= r.bottom;
    };
    const links = [];
    document.querySelectorAll('a').forEach((a) => {
      if (hit(a)) {
        const t = (a.textContent || '').replace(/\s+/g, ' ').trim();
        if (t && !links.includes(t)) links.push(t);
      }
    });
    let imageUrl = ''; let bestArea = 0;
    document.querySelectorAll('img').forEach((im) => {
      if (hit(im)) {
        const b = im.getBoundingClientRect();
        const area = b.width * b.height;
        const src = im.getAttribute('src') || '';
        if (area > bestArea && src) {
          bestArea = area;
          imageUrl = src.startsWith('//') ? 'https:' + src : (src.startsWith('/') ? location.origin + src : src);
        }
      }
    });
    const texts = [];
    document.querySelectorAll('h1,h2,h3,p,span,div,td,li,strong').forEach((el) => {
      if (el.children.length === 0 && hit(el)) {
        const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (t && !texts.includes(t)) texts.push(t);
      }
    });
    const prev = document.title;
    document.title = '__MK_JAV_REGION__:' + JSON.stringify({ text: texts.join(' '), links: links.slice(0, 20), imageUrl });
    setTimeout(() => { try { document.title = prev; } catch (_) {} }, 1500);
  });
})();
"#;

const TITLE_PREFIX: &str = "__MK_JAV__:";
const REGION_PREFIX: &str = "__MK_JAV_REGION__:";

const AD_BLOCK_JS: &str = r#"
(() => {
  try {
    window.open = () => null;
    const st = document.createElement('style');
    st.textContent = '.sda-content, .ad-rotation-pending, .app-banner, [id*="ad_"], [class*="ad-box"], iframe[src*="ad"], iframe[src*="jads"] { display: none !important; }';
    (document.head || document.documentElement).appendChild(st);
  } catch (_) {}
})();
"#;

const GRAB_JS: &str = r#"
(() => {
  const prev = document.title;
  const txt = (el) => (el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '');
  const host = location.hostname.toLowerCase();
  const res = { blocked: '', code: '', titleOrig: '', releaseDate: '', studio: '', label: '', series: '', director: '', actresses: [], tags: [], coverUrl: '', source: '' };

  if (prev.includes('Just a moment') || document.querySelector('#challenge-running, .cf-browser-verification')) {
    res.blocked = 'หน้าเว็บยังติด Cloudflare อยู่ กรุณากดยืนยันในหน้าต่างให้เรียบร้อยก่อน';
  } else if (prev.includes('Age Verification') || location.pathname.includes('driver-verify')) {
    res.blocked = 'หน้าเว็บยังติดหน้ายืนยันอายุอยู่ กรุณากดยืนยันในหน้าต่างให้เรียบร้อยก่อน';
  } else if (host.includes('javbus')) {
    res.source = 'JavBus';
    const h3 = txt(document.querySelector('h3'));
    res.titleOrig = h3;
    const img = document.querySelector('a.bigImage');
    if (img) {
      const href = img.getAttribute('href') || '';
      res.coverUrl = href.startsWith('/') ? location.origin + href : href;
    }
    document.querySelectorAll('.info p').forEach((p) => {
      const t = txt(p);
      if (t.includes('識別碼:') || t.includes('ID:')) res.code = t.split(':')[1]?.trim() || '';
      else if (t.includes('發行日期:') || t.includes('Release Date:')) res.releaseDate = (t.split(':')[1] || '').trim().slice(0, 10);
      else if (t.includes('導演:') || t.includes('Director:')) res.director = txt(p.querySelector('a'));
      else if (t.includes('製作商:') || t.includes('Studio:')) res.studio = txt(p.querySelector('a'));
      else if (t.includes('發行商:') || t.includes('Label:')) res.label = txt(p.querySelector('a'));
      else if (t.includes('系列:') || t.includes('Series:')) res.series = txt(p.querySelector('a'));
    });
    document.querySelectorAll('.info .genre a').forEach((a) => { const s = txt(a); if (s && !res.tags.includes(s)) res.tags.push(s); });
    document.querySelectorAll('.info .star-name a').forEach((a) => { const s = txt(a); if (s && !res.actresses.includes(s)) res.actresses.push(s); });
  } else if (host.includes('javlibrary')) {
    res.source = 'JavLibrary';
    res.titleOrig = txt(document.querySelector('#video_title a'));
    const img = document.querySelector('#video_jacket_img');
    if (img) {
      const src = img.getAttribute('src') || '';
      res.coverUrl = src.startsWith('//') ? 'https:' + src : src;
    }
    res.code = txt(document.querySelector('#video_id td.text'));
    res.releaseDate = txt(document.querySelector('#video_date td.text')).slice(0, 10);
    res.director = txt(document.querySelector('#video_director .director a'));
    res.studio = txt(document.querySelector('#video_maker .maker a'));
    res.label = txt(document.querySelector('#video_label .label a'));
    document.querySelectorAll('#video_genres .genre a').forEach((a) => { const s = txt(a); if (s && !res.tags.includes(s)) res.tags.push(s); });
    document.querySelectorAll('#video_cast .star a').forEach((a) => { const s = txt(a); if (s && !res.actresses.includes(s)) res.actresses.push(s); });
  } else if (host.includes('javdb')) {
    res.source = 'JavDB';
    res.titleOrig = txt(document.querySelector('.video-detail .current-title')) || txt(document.querySelector('.video-detail .title'));
    const img = document.querySelector('.video-cover');
    if (img) res.coverUrl = img.getAttribute('src') || '';
    document.querySelectorAll('.movie-panel-info .panel-block').forEach((b) => {
      const k = txt(b.querySelector('strong')).toLowerCase();
      const v = b.querySelector('.value');
      if (!v) return;
      if (k.startsWith('id:') || k.startsWith('番號')) res.code = txt(v);
      else if (k.startsWith('released date') || k.startsWith('日期')) res.releaseDate = txt(v).slice(0, 10);
      else if (k.startsWith('director') || k.startsWith('導演')) res.director = txt(v.querySelector('a')) || txt(v);
      else if (k.startsWith('maker') || k.startsWith('片商')) res.studio = txt(v.querySelector('a')) || txt(v);
      else if (k.startsWith('publisher') || k.startsWith('發行')) res.label = txt(v.querySelector('a')) || txt(v);
      else if (k.startsWith('series') || k.startsWith('系列')) res.series = txt(v.querySelector('a')) || txt(v);
      else if (k.startsWith('tags') || k.startsWith('類別')) v.querySelectorAll('a').forEach((a) => { const s = txt(a); if (s && !res.tags.includes(s)) res.tags.push(s); });
      else if (k.startsWith('actor') || k.startsWith('演員')) {
        const fem = v.querySelectorAll('a.actor-female');
        const list = fem.length ? fem : v.querySelectorAll('a');
        list.forEach((a) => { const s = txt(a); if (s && !res.actresses.includes(s)) res.actresses.push(s); });
      }
    });
  } else {
    res.blocked = 'กรุณาเปิดหน้าข้อมูลหนังของ JavBus / JavLibrary / JavDB ก่อนกดอ่าน';
  }
  document.title = '__MK_JAV__:' + JSON.stringify(res);
  setTimeout(() => { try { document.title = prev; } catch (_) {} }, 800);
})();
"#;

#[derive(Default)]
struct WebTarget {
    movie_id: String,
    code: String,
    base_host: String,
}

static WEB_TARGET: Mutex<Option<WebTarget>> = Mutex::new(None);

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct GrabPayload {
    blocked: String,
    code: String,
    title_orig: String,
    release_date: String,
    studio: String,
    label: String,
    series: String,
    director: String,
    actresses: Vec<String>,
    tags: Vec<String>,
    cover_url: String,
    source: String,
}

fn site_url(site: &str, code: &str) -> Result<(String, &'static str), String> {
    let c = code.trim().to_ascii_uppercase();
    if c.is_empty() {
        return Err("กรุณาระบุรหัสหนังก่อนเปิดเว็บ".into());
    }
    match site {
        "javbus" => Ok((format!("https://www.javbus.com/{c}"), "javbus.com")),
        "javlibrary" => Ok((format!("https://www.javlibrary.com/en/vl_searchbyid.php?keyword={c}"), "javlibrary.com")),
        "javdb" => Ok((format!("https://javdb.com/search?q={c}&f=all&locale=en"), "javdb.com")),
        _ => Err("ไม่รู้จักเว็บที่เลือก".into()),
    }
}

fn allowed_nav(url: &tauri::Url, base_host: &str) -> bool {
    let Some(host) = url.host_str() else {
        return url.as_str() == "about:blank";
    };
    let h = host.to_ascii_lowercase();
    h == base_host
        || h.ends_with(&format!(".{base_host}"))
        || h == "challenges.cloudflare.com"
        || h.ends_with(".cloudflare.com")
}

/// เปิดหน้าต่าง WebView2 ของโปรแกรม (บล็อกป๊อปอัป/โฆษณา + ล็อกโดเมน + จำคุกกี้)
#[tauri::command]
pub async fn jav_web_open(
    app: AppHandle,
    site: String,
    code: String,
    movie_id: String,
) -> Result<(), String> {
    let (url_str, base_host) = site_url(&site, &code)?;
    let parsed_url: tauri::Url = url_str
        .parse()
        .map_err(|e| format!("ลิงก์เว็บไม่ถูกต้อง {e}"))?;

    {
        let mut g = WEB_TARGET.lock_or_recover();
        *g = Some(WebTarget {
            movie_id,
            code: code.trim().to_ascii_uppercase(),
            base_host: base_host.to_string(),
        });
    }

    if let Some(w) = app.get_webview_window(WIN_LABEL) {
        let _ = w.show();
        let _ = w.set_focus();
        let js = format!("location.href = {};", serde_json::to_string(&url_str).unwrap_or_default());
        return w.eval(&js).map_err(|e| format!("เปิดหน้าเว็บไม่ได้ {e}"));
    }

    let profile_dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("หาโฟลเดอร์เก็บเซสชันไม่ได้ {e}"))?
        .join("cache")
        .join("javmeta")
        .join("webview_profile");

    WebviewWindowBuilder::new(&app, WIN_LABEL, WebviewUrl::External(parsed_url))
        .title(format!("Medikammer · {code}"))
        .inner_size(1040.0, 740.0)
        .data_directory(profile_dir)
        .initialization_script(AD_BLOCK_JS)
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_navigation(|u| {
            let host = WEB_TARGET
                .lock_or_recover()
                .as_ref()
                .map(|t| t.base_host.clone())
                .unwrap_or_default();
            host.is_empty() || allowed_nav(u, &host)
        })
        .build()
        .map_err(|e| format!("สร้างหน้าต่างเว็บไม่ได้ {e}"))?;

    Ok(())
}

/// อ่านข้อมูลหนังจากหน้าที่เปิดอยู่ในหน้าต่าง WebView2 แล้วบันทึกลงคลัง
#[tauri::command]
pub async fn jav_web_grab(
    app: AppHandle,
    store: State<'_, std::sync::Arc<JavMetaStore>>,
) -> Result<JavMeta, String> {
    let w = app
        .get_webview_window(WIN_LABEL)
        .ok_or_else(|| "ยังไม่ได้เปิดหน้าต่างเว็บ กด “เปิดหน้าต่างเว็บ” ก่อน".to_string())?;

    w.eval(GRAB_JS)
        .map_err(|e| format!("อ่านข้อมูลจากหน้าเว็บไม่ได้ {e}"))?;

    let deadline = Instant::now() + Duration::from_secs(3);
    let mut raw_json: Option<String> = None;
    while Instant::now() < deadline {
        if let Ok(t) = w.title()
            && let Some(rest) = t.strip_prefix(TITLE_PREFIX)
        {
            raw_json = Some(rest.to_string());
            break;
        }
        std::thread::sleep(Duration::from_millis(80));
    }

    let json_str = raw_json.ok_or_else(|| "อ่านข้อมูลไม่ทัน รอหน้าเว็บโหลดเสร็จแล้วกดอีกครั้ง".to_string())?;
    let p: GrabPayload =
        serde_json::from_str(&json_str).map_err(|e| format!("แปลงข้อมูลจากหน้าเว็บไม่ได้ {e}"))?;

    if !p.blocked.is_empty() {
        return Err(p.blocked);
    }

    let target = {
        let g = WEB_TARGET.lock_or_recover();
        g.as_ref()
            .map(|t| (t.movie_id.clone(), t.code.clone()))
            .unwrap_or_default()
    };
    if target.0.is_empty() {
        return Err("ไม่พบรหัสเรื่องอ้างอิง".into());
    }

    let code = if p.code.trim().is_empty() {
        target.1
    } else {
        p.code.trim().to_ascii_uppercase()
    };
    let mut title_orig = p.title_orig.trim().to_string();
    if !code.is_empty() && title_orig.to_ascii_uppercase().starts_with(&code) {
        title_orig = title_orig[code.len()..].trim().to_string();
    }

    if title_orig.is_empty() && p.studio.is_empty() && p.actresses.is_empty() {
        return Err("ยังไม่พบข้อมูลหนังบนหน้านี้ (ลองกดเข้าไปหน้ารายละเอียดหนังก่อน)".into());
    }

    let actresses = p
        .actresses
        .into_iter()
        .filter(|s| !s.trim().is_empty())
        .map(|name| {
            let is_ascii = name.is_ascii();
            Actress {
                name: name.clone(),
                romaji: if is_ascii { name.clone() } else { String::new() },
                kanji: if is_ascii { String::new() } else { name },
                aliases: vec![],
            }
        })
        .collect();

    let meta = JavMeta {
        movie_id: target.0,
        code: code.clone(),
        title_orig,
        title_en: String::new(),
        release_date: p.release_date,
        studio: p.studio,
        label: p.label,
        series: p.series,
        director: p.director,
        actresses,
        tags: p.tags,
        cover_url: p.cover_url,
        source: if p.source.is_empty() { "WebView".into() } else { p.source },
        updated_at: String::new(),
    };

    let saved = store.upsert(meta)?;
    actlog::note("ดึงข้อมูลจากหน้าต่างเว็บ", &format!("{code} ← {}", saved.source));
    let _ = w.hide();
    Ok(saved)
}

/// เริ่มโหมดลากกรอบเลือกส่วนบนหน้าต่าง WebView2 (เหมือนแคปภาพ)
#[tauri::command]
pub async fn jav_web_region_start(app: AppHandle) -> Result<(), String> {
    let w = app
        .get_webview_window(WIN_LABEL)
        .ok_or_else(|| "ยังไม่ได้เปิดหน้าต่างเว็บ กด “เปิดหน้าต่างเว็บ” ก่อน".to_string())?;
    let _ = w.show();
    let _ = w.set_focus();
    w.eval(REGION_JS)
        .map_err(|e| format!("เริ่มโหมดลากกรอบไม่ได้ {e}"))
}

#[derive(Debug, serde::Serialize, serde::Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct RegionPick {
    pub text: String,
    pub links: Vec<String>,
    pub image_url: String,
}

/// ตรวจว่าผู้ใช้ลากกรอบเลือกส่วนบนหน้าต่าง WebView2 เสร็จหรือยัง
#[tauri::command]
pub fn jav_web_region_poll(app: AppHandle) -> Result<Option<RegionPick>, String> {
    let Some(w) = app.get_webview_window(WIN_LABEL) else {
        return Ok(None);
    };
    let Ok(t) = w.title() else {
        return Ok(None);
    };
    let Some(rest) = t.strip_prefix(REGION_PREFIX) else {
        return Ok(None);
    };
    let pick: RegionPick = serde_json::from_str(rest).map_err(|e| format!("อ่านผลลากกรอบไม่ได้ {e}"))?;
    Ok(Some(pick))
}

/// ซ่อน/ปิดหน้าต่าง WebView2
#[tauri::command]
pub fn jav_web_close(app: AppHandle) {
    if let Some(w) = app.get_webview_window(WIN_LABEL) {
        let _ = w.hide();
    }
}

/// ล้างคุกกี้/เซสชันของหน้าต่าง WebView2
/// ปิดหน้าต่างแล้วรอให้โปรแกรมเว็บปล่อยไฟล์ ลองลบซ้ำทุก 250 ms นานสุด 6 วินาที ลบไม่ได้บอกผู้ใช้ ไม่จดว่าล้างแล้ว
/// (BUGS ข้อ 365.4 · เดิมปิดหน้าต่างแล้วลบทันที WebView2 ยังจับไฟล์ ลบไม่สำเร็จแต่คืนสำเร็จและจดว่าล้างแล้ว)
/// เป็นคำสั่ง async รอบนเธรดแยก หน้าต่างจะปิดได้ระหว่างรอ (คำสั่งแบบ sync รันบนเธรดหลัก รอแล้วหน้าต่างปิดไม่ได้)
#[tauri::command]
pub async fn jav_web_clear_profile(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window(WIN_LABEL) {
        let _ = w.close();
    }
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| format!("หาโฟลเดอร์เซสชันไม่ได้ {e}"))?
        .join("cache")
        .join("javmeta")
        .join("webview_profile");
    let res = tauri::async_runtime::spawn_blocking(move || {
        let deadline = Instant::now() + Duration::from_secs(6);
        loop {
            if !dir.exists() {
                return Ok(());
            }
            let err = match std::fs::remove_dir_all(&dir) {
                Ok(()) => return Ok(()),
                Err(e) => e,
            };
            if Instant::now() >= deadline {
                return Err(format!("ล้างคุกกี้ไม่สำเร็จ โปรแกรมเว็บยังใช้ไฟล์อยู่ ปิดโปรแกรมแล้วเปิดใหม่ แล้วกดล้างอีกครั้ง ({err})"));
            }
            std::thread::sleep(Duration::from_millis(250));
        }
    })
    .await
    .map_err(|e| e.to_string())?;
    match &res {
        Ok(()) => actlog::note("ล้างเซสชัน WebView2", "คลังหนังผู้ใหญ่"),
        Err(e) => actlog::note("ล้างเซสชัน WebView2 ไม่สำเร็จ", e),
    }
    res
}
