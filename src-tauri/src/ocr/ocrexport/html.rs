//! ภาพซับพร้อมหน้า HTML ไว้เปิดตรวจในเบราว์เซอร์ OcrHtmlExporter.cs (แบ่งจาก ocrexport.rs BUGS ข้อ 850)

use super::*;
use std::fmt::Write as _;

pub(super) fn esc(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

pub(super) fn tc(sec: f64) -> String {
    let ms = (sec.max(0.0) * 1000.0).round() as i64;
    format!(
        "{:02}:{:02}:{:02},{:03}",
        ms / 3_600_000,
        ms / 60_000 % 60,
        ms / 1000 % 60,
        ms % 1000
    )
}

/// ข้อความ OCR เข้ารหัส HTML แล้วคืนแท็ก i b u ที่ซับใช้ให้แสดงผลได้ (FormatText)
pub(super) fn fmt_text(t: &str) -> String {
    let mut e = esc(t);
    for tag in ["i", "b", "u"] {
        e = e
            .replace(&format!("&lt;{tag}&gt;"), &format!("<{tag}>"))
            .replace(&format!("&lt;/{tag}&gt;"), &format!("</{tag}>"));
    }
    e.replace("\r\n", "<br />").replace('\n', "<br />")
}

#[derive(Serialize, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct HtmlOut {
    pub folder: String,
    pub html: String,
    pub images: usize,
    pub empty: usize,
}

/// ภาพทุกภาพของงาน OCR เป็น images/0001.png พร้อม index.html ที่ค้นคำ กรองบรรทัดที่ไม่มีข้อความ และเลือกพื้นหลังภาพได้
/// เขียนลงโฟลเดอร์ใหม่ "<ชื่อซับ> OCR" ในโฟลเดอร์ที่เลือก ชื่อชนต่อเลขท้าย ไม่ทับของเดิม (Subtitle Edit เขียนลงโฟลเดอร์ที่เลือกตรง ๆ)
pub fn save_html(
    files: &[(PathBuf, f64, Option<f64>, u32, u32)],
    texts: &[String],
    parent: &Path,
    source: &str,
    on: &dyn Fn(f64),
) -> Result<HtmlOut, String> {
    if files.len() != texts.len() {
        return Err("รายการภาพไม่ตรงกับบรรทัดในหน้า OCR เปิดซับใหม่แล้วลองอีกครั้ง".into());
    }
    let stem = Path::new(source)
        .file_stem()
        .map_or_else(|| "ซับรูป".into(), |s| s.to_string_lossy().to_string());
    // เผื่อ ` OCR (99)\images\0001.png`
    let stem = crate::cover::rename::fit_stem(parent, &stem, 26);
    let folder = crate::app::outfile::free_name(parent, Path::new(&format!("{stem} OCR")));
    let images = folder.join("images");
    std::fs::create_dir_all(&images).map_err(|e| format!("สร้างโฟลเดอร์ไม่ได้ {e}"))?;
    write_pages(files, texts, (&folder, &images), (source, &stem), on).inspect_err(|_| {
        // โฟลเดอร์ชื่อใหม่ที่เพิ่งสร้าง ของข้างในเป็นของเราทั้งหมด
        let _ = std::fs::remove_dir_all(&folder);
    })
}

fn write_pages(
    files: &[(PathBuf, f64, Option<f64>, u32, u32)],
    texts: &[String],
    (folder, images): (&Path, &Path),
    (source, stem): (&str, &str),
    on: &dyn Fn(f64),
) -> Result<HtmlOut, String> {
    let mut rows = String::new();
    let (mut count, mut empty) = (0usize, 0usize);
    for (k, ((file, start, end, w, h), text)) in files.iter().zip(texts).enumerate() {
        let name = format!("{:04}.png", k + 1);
        // เดิมข้ามเงียบ ไดรฟ์เต็มแล้วภาพขาดไปหลายร้อย จอบอกว่าบันทึกแล้ว (BUGS ข้อ 1526)
        std::fs::copy(file, images.join(&name)).map_err(|e| {
            let n = files.len();
            if crate::app::drives::is_disk_full(&e) {
                format!(
                    "ไดรฟ์เต็มที่ภาพ {} จาก {n} จึงลบโฟลเดอร์ที่เพิ่งสร้าง เลือกที่เก็บอื่นแล้วลองใหม่",
                    k + 1
                )
            } else {
                format!("คัดลอกภาพ {} จาก {n} ไม่ได้ จึงลบโฟลเดอร์ที่เพิ่งสร้าง {e}", k + 1)
            }
        })?;
        count += 1;
        let plain = text
            .replace("<i>", "")
            .replace("</i>", "")
            .replace("<b>", "")
            .replace("</b>", "")
            .replace("<u>", "")
            .replace("</u>", "");
        let is_empty = plain.trim().is_empty();
        if is_empty {
            empty += 1;
        }
        let dur = end.map_or_else(|| "–".into(), |e| format!("{:.3}", (e - start).max(0.0)));
        let search = esc(&plain.replace(['\r', '\n'], " ").to_lowercase());
        let _ = writeln!(
            rows,
            "<article class=\"item\" data-text=\"{search}\" data-empty=\"{}\">",
            if is_empty { 1 } else { 0 }
        );
        let _ = writeln!(
            rows,
            "<div class=\"bar\"><span class=\"num\">#{}</span><span class=\"time\">{}<span class=\"arrow\">&#8594;</span>{}</span><span class=\"chip\">{dur}&#8201;s</span><span class=\"chip dim\">{w}&#215;{h}</span></div>",
            k + 1,
            tc(*start),
            end.map_or_else(|| "–".into(), tc)
        );
        let _ = writeln!(
            rows,
            "<div class=\"body\"><div class=\"shot\"><img src=\"images/{name}\" alt=\"#{}\" loading=\"lazy\" /></div>",
            k + 1
        );
        if is_empty {
            rows.push_str("<div class=\"text empty\">ภาพนี้ยังไม่มีข้อความ</div>\n");
        } else {
            let _ = writeln!(rows, "<div class=\"text\">{}</div>", fmt_text(text));
        }
        rows.push_str("</div></article>\n");
        on((k + 1) as f64 / files.len() as f64);
    }
    let html = HTML
        .replace(
            "{TITLE}",
            &esc(&Path::new(source)
                .file_name()
                .map_or_else(|| stem.to_string(), |s| s.to_string_lossy().to_string())),
        )
        .replace("{SUB}", &format!("{} ภาพ ไม่มีข้อความ {} ภาพ", count, empty))
        .replace("{ROWS}", &rows);
    let index = folder.join("index.html");
    std::fs::write(&index, html.as_bytes()).map_err(|e| format!("เขียน index.html ไม่ได้ {e}"))?;
    crate::app::actlog::note(
        "บันทึกภาพซับพร้อมหน้า HTML",
        &format!("{} ({} ภาพ)", folder.display(), count),
    );
    Ok(HtmlOut {
        folder: folder.display().to_string(),
        html: index.display().to_string(),
        images: count,
        empty,
    })
}

/// หน้า HTML ไฟล์เดียว ไม่พึ่งไฟล์อื่น · โครง สไตล์ และสคริปต์จาก OcrHtmlExporter.cs ของ Subtitle Edit (MIT) คำบนหน้าเป็นภาษาไทย
pub(super) const HTML: &str = r#"<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>{TITLE} - ภาพซับกับข้อความ OCR</title>
<!-- ทำจาก Medikammer โครงหน้าแปลจาก OcrHtmlExporter ของ Subtitle Edit (MIT License, Copyright (c) Nikolaj Olsson) -->
<style>
*,*::before,*::after{box-sizing:border-box}
:root{color-scheme:light dark;--bg:#f4f6f9;--surface:#fff;--surface-2:#eef1f6;--border:#dde2ea;--text:#141922;--muted:#5b6575;--accent:#2f6fd0;--warn-bg:#fdf3e2;--warn-border:#efd9ad;--warn-text:#8a5a08;--shadow:0 1px 2px rgba(16,24,40,.06),0 10px 26px rgba(16,24,40,.07)}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#0e1116;--surface:#171b22;--surface-2:#1d222b;--border:#2a3140;--text:#e7ebf2;--muted:#9aa4b6;--accent:#79aaf5;--warn-bg:#2b2213;--warn-border:#54421f;--warn-text:#e9c374;--shadow:0 1px 2px rgba(0,0,0,.5),0 10px 26px rgba(0,0,0,.4)}}
:root[data-theme="dark"]{--bg:#0e1116;--surface:#171b22;--surface-2:#1d222b;--border:#2a3140;--text:#e7ebf2;--muted:#9aa4b6;--accent:#79aaf5;--warn-bg:#2b2213;--warn-border:#54421f;--warn-text:#e9c374;--shadow:0 1px 2px rgba(0,0,0,.5),0 10px 26px rgba(0,0,0,.4)}
html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 'Segoe UI','Leelawadee UI',Tahoma,'Yu Gothic UI','Meiryo',sans-serif}
.top{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--bg) 86%,transparent);backdrop-filter:blur(12px);border-bottom:1px solid var(--border)}
.top-inner{max-width:1180px;margin:0 auto;padding:14px 20px;display:flex;flex-wrap:wrap;gap:12px 18px;align-items:center;justify-content:space-between}
.title h1{margin:0;font-size:17px;font-weight:650;word-break:break-all}
.title p{margin:2px 0 0;font-size:12.5px;color:var(--muted)}
.tools{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
#q{width:210px;padding:7px 11px;border-radius:9px;border:1px solid var(--border);background:var(--surface);color:var(--text);font:inherit;font-size:13.5px;outline:none}
#q:focus{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 25%,transparent)}
.check{display:flex;gap:7px;align-items:center;font-size:13px;color:var(--muted);cursor:pointer;user-select:none}
.check input{accent-color:var(--accent);margin:0}
.seg{display:inline-flex;background:var(--surface-2);border:1px solid var(--border);border-radius:9px;padding:2px;gap:2px}
.seg button{appearance:none;border:0;background:transparent;color:var(--muted);cursor:pointer;font:inherit;font-size:12.5px;padding:5px 10px;border-radius:7px;transition:background .12s,color .12s}
.seg button:hover{color:var(--text)}
.seg button[aria-pressed="true"]{background:var(--surface);color:var(--text);box-shadow:0 1px 2px rgba(0,0,0,.14)}
main{max-width:1180px;margin:0 auto;padding:22px 20px 60px}
.item{background:var(--surface);border:1px solid var(--border);border-radius:14px;box-shadow:var(--shadow);overflow:hidden;margin-bottom:16px}
.bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:9px 14px;background:var(--surface-2);border-bottom:1px solid var(--border);font:12.5px/1 ui-monospace,Consolas,monospace;color:var(--muted)}
.num{color:var(--accent);font-weight:700}
.time{color:var(--text)}
.arrow{margin:0 7px;color:var(--muted)}
.chip{margin-left:auto;padding:3px 8px;border-radius:999px;background:var(--bg);border:1px solid var(--border)}
.chip.dim{margin-left:0;opacity:.75}
.body{display:grid;grid-template-columns:minmax(0,1fr);align-items:stretch}
@media (min-width:900px){.body{grid-template-columns:minmax(0,1.05fr) minmax(0,1fr)}}
.shot{display:flex;align-items:center;justify-content:center;padding:16px;min-height:96px}
body.shot-dark .shot{background:#0a0b0d}
body.shot-light .shot{background:#f0f0f2}
body.shot-check .shot{background-color:#9a9a9a;background-image:linear-gradient(45deg,#6f6f6f 25%,transparent 25%,transparent 75%,#6f6f6f 75%),linear-gradient(45deg,#6f6f6f 25%,transparent 25%,transparent 75%,#6f6f6f 75%);background-size:18px 18px;background-position:0 0,9px 9px}
.shot img{max-width:100%;height:auto;display:block;cursor:zoom-in}
.text{padding:16px 18px;font-size:19px;line-height:1.55;word-wrap:break-word;border-top:1px solid var(--border)}
@media (min-width:900px){.text{border-top:0;border-left:1px solid var(--border)}}
.text.empty{display:flex;align-items:center;font-size:14px;font-style:italic;color:var(--warn-text);background:var(--warn-bg)}
@media (min-width:900px){.text.empty{border-left-color:var(--warn-border)}}
.no-matches{text-align:center;color:var(--muted);padding:48px 0;font-size:14px}
footer{text-align:center;color:var(--muted);font-size:12px;padding:0 20px 34px}
#lightbox{border:0;padding:0;background:transparent;max-width:96vw;max-height:96vh}
#lightbox::backdrop{background:rgba(0,0,0,.78)}
#lightbox img{max-width:96vw;max-height:96vh;display:block;cursor:zoom-out;background:#0a0b0d;border-radius:8px}
</style>
</head>
<body class="shot-dark">
<header class="top"><div class="top-inner">
<div class="title"><h1>{TITLE}</h1><p>{SUB}</p></div>
<div class="tools">
<input id="q" type="search" spellcheck="false" placeholder="ค้นคำในข้อความ" aria-label="ค้นคำในข้อความ" />
<label class="check"><input id="onlyEmpty" type="checkbox" /><span>เฉพาะภาพที่ไม่มีข้อความ</span></label>
<div class="seg" id="shotSeg" role="group" aria-label="พื้นหลังของภาพ">
<button type="button" data-shot="dark" aria-pressed="true">มืด</button>
<button type="button" data-shot="light" aria-pressed="false">สว่าง</button>
<button type="button" data-shot="check" aria-pressed="false">ตารางหมากรุก</button>
</div>
<div class="seg" id="themeSeg" role="group" aria-label="โทนของหน้า">
<button type="button" data-theme="auto" aria-pressed="true">ตามเครื่อง</button>
<button type="button" data-theme="light" aria-pressed="false">สว่าง</button>
<button type="button" data-theme="dark" aria-pressed="false">มืด</button>
</div>
</div>
</div></header>
<main id="list">
{ROWS}<p id="noMatches" class="no-matches" hidden>ไม่มีภาพที่ตรงกับคำค้น</p>
</main>
<footer>ทำจาก Medikammer โครงหน้าจาก Subtitle Edit</footer>
<dialog id="lightbox"><img id="lightboxImg" alt="" /></dialog>
<script>
(function(){
  var root=document.documentElement, body=document.body;
  function select(seg,value,attr){ seg.querySelectorAll('button').forEach(function(b){ b.setAttribute('aria-pressed', b.getAttribute(attr)===value ? 'true' : 'false'); }); }
  var themeSeg=document.getElementById('themeSeg');
  function applyTheme(t){ if(t==='light'||t==='dark'){ root.setAttribute('data-theme',t); } else { t='auto'; root.removeAttribute('data-theme'); } select(themeSeg,t,'data-theme'); try{ localStorage.setItem('ms-ocr-html-theme',t); }catch(e){} }
  themeSeg.addEventListener('click',function(e){ var b=e.target.closest('button'); if(b){ applyTheme(b.getAttribute('data-theme')); } });
  var shotSeg=document.getElementById('shotSeg');
  function applyShot(s){ if(s!=='light'&&s!=='check'){ s='dark'; } body.classList.remove('shot-dark','shot-light','shot-check'); body.classList.add('shot-'+s); select(shotSeg,s,'data-shot'); try{ localStorage.setItem('ms-ocr-html-shot',s); }catch(e){} }
  shotSeg.addEventListener('click',function(e){ var b=e.target.closest('button'); if(b){ applyShot(b.getAttribute('data-shot')); } });
  try{ applyTheme(localStorage.getItem('ms-ocr-html-theme')||'auto'); applyShot(localStorage.getItem('ms-ocr-html-shot')||'dark'); }catch(e){ applyTheme('auto'); applyShot('dark'); }
  var items=Array.prototype.slice.call(document.querySelectorAll('.item'));
  var q=document.getElementById('q'), onlyEmpty=document.getElementById('onlyEmpty'), noMatches=document.getElementById('noMatches');
  function filter(){ var needle=q.value.trim().toLowerCase(), empties=onlyEmpty.checked, shown=0;
    for(var i=0;i<items.length;i++){ var it=items[i]; var ok=(!empties||it.getAttribute('data-empty')==='1')&&(needle===''||it.getAttribute('data-text').indexOf(needle)>=0); it.hidden=!ok; if(ok){ shown++; } }
    noMatches.hidden=shown>0; }
  q.addEventListener('input',filter); onlyEmpty.addEventListener('change',filter);
  var lightbox=document.getElementById('lightbox'), lightboxImg=document.getElementById('lightboxImg');
  document.getElementById('list').addEventListener('click',function(e){ var img=e.target.closest('.shot img'); if(img&&lightbox.showModal){ lightboxImg.src=img.getAttribute('src'); lightbox.showModal(); } });
  lightbox.addEventListener('click',function(){ lightbox.close(); });
  document.addEventListener('keydown',function(e){ if(e.key==='/'&&document.activeElement!==q){ e.preventDefault(); q.focus(); q.select(); } });
})();
</script>
</body>
</html>
"#;
