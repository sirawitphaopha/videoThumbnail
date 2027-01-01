//! สคริปต์ที่หน้าต่างเว็บฝังลงหน้าเว็บ ลากกรอบเลือกส่วน บล็อกโฆษณา อ่านทั้งหน้า และคำนำหน้าที่ใช้ส่งข้อมูลกลับทางชื่อหน้าเว็บ
//! แยกจาก webview.rs 12 ธ.ค. 2569 เนื้อเดิมไม่แก้ (BUGS ข้อ 430)

pub(super) const REGION_JS: &str = r#"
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
  // ลิงก์รูปเป็นลิงก์เต็ม // / หรือแบบสัมพัทธ์ ไม่ต่อชื่อเว็บซ้อน (Gemini ชี้ BUGS ข้อ 566)
  const absUrl = (u) => { if (!u) return ''; try { return new URL(u, location.href).href; } catch (_) { return u; } };
  // คืนชื่อหน้าเดิมเฉพาะเมื่อชื่อเดิมไม่ใช่ข้อความส่งงาน กดซ้ำเร็วแล้วไม่ค้าง
  const restore = (prev, ms) => setTimeout(() => { try { if (!prev.startsWith('__MK_JAV')) document.title = prev; } catch (_) {} }, ms);
  const cleanup = () => { ov.remove(); window.removeEventListener('keydown', onKey); window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  // ยกเลิก (Esc หรือกรอบเล็กเกิน) บอกโปรแกรมทางชื่อหน้าเว็บ ปุ่มจะได้ไม่ค้างรอ (AUDIT-2026-12-12 ข้อ 31)
  const cancel = () => { cleanup(); const prev = document.title; document.title = '__MK_JAV_REGION__:{"cancel":true}'; restore(prev, 1500); };
  const onKey = (e) => { if (e.key === 'Escape') cancel(); };
  window.addEventListener('keydown', onKey);

  ov.addEventListener('mousedown', (e) => {
    // ปุ่มซ้ายเท่านั้น
    if (e.button !== 0) return;
    down = true; sx = e.clientX; sy = e.clientY;
    box.style.display = 'block';
    box.style.left = sx + 'px'; box.style.top = sy + 'px';
    box.style.width = '0px'; box.style.height = '0px';
  });
  // ผูกกับหน้าต่าง ลากเลยขอบแล้วปล่อยนอกกรอบก็ยังจบ (Gemini ชี้ BUGS ข้อ 566)
  const onMove = (e) => {
    if (!down) return;
    const x = Math.min(sx, e.clientX), y = Math.min(sy, e.clientY);
    const w = Math.abs(e.clientX - sx), h = Math.abs(e.clientY - sy);
    box.style.left = x + 'px'; box.style.top = y + 'px';
    box.style.width = w + 'px'; box.style.height = h + 'px';
  };
  const onUp = (e) => {
    if (!down) return;
    down = false;
    const r = { left: Math.min(sx, e.clientX), top: Math.min(sy, e.clientY), right: Math.max(sx, e.clientX), bottom: Math.max(sy, e.clientY) };
    if (r.right - r.left < 8 || r.bottom - r.top < 8) { cancel(); return; }
    cleanup();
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
        const src = im.currentSrc || im.getAttribute('src') || im.getAttribute('data-src') || '';
        if (area > bestArea && src) {
          bestArea = area;
          imageUrl = absUrl(src);
        }
      }
    });
    // ย่อหน้าที่ไม่มีย่อหน้าซ้อนข้างใน เก็บทั้งย่อหน้า ป้ายกับค่าไปด้วยกัน (BUGS ข้อ 571.8.7)
    // เดิมเก็บเฉพาะชิ้นที่ไม่มีชิ้นย่อย หน้า JavBus เขียน <p><span>發行日期:</span> 2026-07-31</p> ได้แค่ป้าย ค่าหาย
    // ชิ้นเล็กนอกย่อหน้าที่เก็บแล้วยังเก็บแบบเดิม แล้วเรียงตามลำดับในหน้า
    const BLOCK = 'h1,h2,h3,h4,p,td,th,li,dt,dd';
    const blocks = [...document.querySelectorAll(BLOCK)].filter((el) => hit(el) && !el.querySelector(BLOCK));
    const leaves = [...document.querySelectorAll('span,div,strong')].filter((el) => el.children.length === 0 && hit(el) && !blocks.some((b) => b.contains(el)));
    const texts = [];
    [...blocks, ...leaves]
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
      .forEach((el) => {
        const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (t && !texts.includes(t)) texts.push(t);
      });
    // ชื่อหน้ารับได้ราว 4,000 ไบต์ กรอบใหญ่เกินนั้นเป็นประจำ ฝากผลไว้ในหน้า บอกแค่ความยาว โปรแกรมมาอ่านทีละท่อน (BUGS ข้อ 1526)
    const prev = document.title;
    if (!prev.startsWith('__MK_JAV')) window.__mkPrev = prev;
    window.__mkHtml = JSON.stringify({ text: texts.join(' '), links: links.slice(0, 20), imageUrl });
    document.title = '__MK_JAV_REGION__:' + JSON.stringify({ len: window.__mkHtml.length, url: location.href });
  };
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
})();
"#;

pub(super) const TITLE_PREFIX: &str = "__MK_JAV__:";
pub(super) const REGION_PREFIX: &str = "__MK_JAV_REGION__:";

pub(super) const AD_BLOCK_JS: &str = r#"
(() => {
  try {
    window.open = () => null;
    // ฝังซ้ำหลายรอบไม่สร้างกล่องสไตล์ซ้ำ (Gemini ชี้ BUGS ข้อ 566)
    if (document.getElementById('__mk_adblock_st')) return;
    const st = document.createElement('style');
    st.id = '__mk_adblock_st';
    st.textContent = '.sda-content, .ad-rotation-pending, .app-banner, [id*="ad_"], [class*="ad-box"], iframe[src*="ad"], iframe[src*="jads"] { display: none !important; }';
    (document.head || document.documentElement).appendChild(st);
  } catch (_) {}
})();
"#;

pub(super) const GRAB_JS: &str = r#"
(() => {
  const prev = document.title;
  const txt = (el) => (el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '');
  const host = location.hostname.toLowerCase();
  const absUrl = (u) => { if (!u) return ''; try { return new URL(u, location.href).href; } catch (_) { return u; } };
  // วันที่ทับเป็นขีด สิบตัวแรก (Gemini ชี้ BUGS ข้อ 566)
  const day = (s) => (s || '').trim().replace(/\//g, '-').slice(0, 10);
  const res = { blocked: '', code: '', titleOrig: '', releaseDate: '', runtime: '', studio: '', label: '', series: '', director: '', actresses: [], actressAliases: {}, tags: [], coverUrl: '', source: '' };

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
      res.coverUrl = absUrl(img.getAttribute('href') || '');
    }
    document.querySelectorAll('.info p').forEach((p) => {
      const t = txt(p);
      if (t.includes('識別碼:') || t.includes('ID:')) res.code = t.split(':')[1]?.trim() || '';
      else if (t.includes('發行日期:') || t.includes('Release Date:')) res.releaseDate = day(t.split(':')[1]);
      else if (t.includes('長度:') || t.includes('Length:')) res.runtime = t.split(':')[1]?.trim() || '';
      else if (t.includes('導演:') || t.includes('Director:')) res.director = txt(p.querySelector('a'));
      else if (t.includes('製作商:') || t.includes('Studio:')) res.studio = txt(p.querySelector('a'));
      else if (t.includes('發行商:') || t.includes('Label:')) res.label = txt(p.querySelector('a'));
      else if (t.includes('系列:') || t.includes('Series:')) res.series = txt(p.querySelector('a'));
    });
    // กล่อง genre ของ JavBus ครอบชื่อนักแสดงด้วย ลิงก์ /star/ ไม่ใช่แท็ก (Gemini ชี้ BUGS ข้อ 566)
    document.querySelectorAll('.info .genre a').forEach((a) => { if ((a.getAttribute('href') || '').includes('/star/')) return; const s = txt(a); if (s && !res.tags.includes(s)) res.tags.push(s); });
    document.querySelectorAll('.info .star-name a').forEach((a) => { const s = txt(a); if (s && !res.actresses.includes(s)) res.actresses.push(s); });
  } else if (host.includes('javlibrary')) {
    res.source = 'JavLibrary';
    res.titleOrig = txt(document.querySelector('#video_title a'));
    const img = document.querySelector('#video_jacket_img');
    if (img) {
      res.coverUrl = absUrl(img.getAttribute('src') || '');
    }
    res.code = txt(document.querySelector('#video_id td.text'));
    res.releaseDate = day(txt(document.querySelector('#video_date td.text')));
    res.runtime = txt(document.querySelector('#video_length .text'));
    res.director = txt(document.querySelector('#video_director .director a'));
    res.studio = txt(document.querySelector('#video_maker .maker a'));
    res.label = txt(document.querySelector('#video_label .label a'));
    document.querySelectorAll('#video_genres .genre a').forEach((a) => { const s = txt(a); if (s && !res.tags.includes(s)) res.tags.push(s); });
    document.querySelectorAll('#video_cast .star a').forEach((a) => { const s = txt(a); if (s && !res.actresses.includes(s)) res.actresses.push(s); });
    // ชื่ออื่นของนักแสดงที่ JavLibrary เขียนต่อท้ายชื่อ (BUGS ข้อ 395) · หน้าจริงใช้ id="alias…" ไม่มีคลาส (ข้อ 584.35)
    document.querySelectorAll('#video_cast .cast').forEach((c) => {
      const s = txt(c.querySelector('.star a'));
      const al = [...c.querySelectorAll('.alias, [id^="alias"]')].map((x) => txt(x).replace(/^[(\uFF08\s]+|[)\uFF09\s]+$/g, '')).filter((x) => x && x !== s);
      if (s && al.length) res.actressAliases[s] = [...new Set(al)];
    });
  } else if (host.includes('javdb')) {
    res.source = 'JavDB';
    // ชื่อญี่ปุ่นก่อน ตรงกับ fetch_html.rs · ปกต้องเป็นแท็กรูป ไม่ใช่กล่อง div (เดิมได้ปกว่าง · Gemini ชี้ BUGS ข้อ 566)
    res.titleOrig = txt(document.querySelector('.video-detail .origin-title')) || txt(document.querySelector('.video-detail .current-title')) || txt(document.querySelector('.video-detail .title'));
    const img = document.querySelector('img.video-cover, .video-cover img');
    if (img) res.coverUrl = absUrl(img.getAttribute('src') || '');
    document.querySelectorAll('.movie-panel-info .panel-block').forEach((b) => {
      const k = txt(b.querySelector('strong')).toLowerCase();
      const v = b.querySelector('.value');
      if (!v) return;
      if (k.startsWith('id:') || k.startsWith('番號')) res.code = txt(v);
      else if (k.startsWith('released date') || k.startsWith('日期')) res.releaseDate = day(txt(v));
      else if (k.startsWith('duration') || k.startsWith('時長')) res.runtime = txt(v);
      else if (k.startsWith('director') || k.startsWith('導演')) res.director = txt(v.querySelector('a')) || txt(v);
      else if (k.startsWith('maker') || k.startsWith('片商')) res.studio = txt(v.querySelector('a')) || txt(v);
      else if (k.startsWith('publisher') || k.startsWith('發行')) res.label = txt(v.querySelector('a')) || txt(v);
      else if (k.startsWith('series') || k.startsWith('系列')) res.series = txt(v.querySelector('a')) || txt(v);
      else if (k.startsWith('tags') || k.startsWith('類別')) v.querySelectorAll('a').forEach((a) => { const s = txt(a); if (s && !res.tags.includes(s)) res.tags.push(s); });
      else if (k.startsWith('actor') || k.startsWith('演員')) {
        v.querySelectorAll('a.actor-female').forEach((a) => { const s = txt(a); if (s && !res.actresses.includes(s)) res.actresses.push(s); });
      }
    });
  } else {
    res.blocked = 'กรุณาเปิดหน้าข้อมูลหนังของ JavBus / JavLibrary / JavDB ก่อนกดอ่าน';
  }
  // ผลยาวเกินที่ชื่อหน้ารับได้เมื่อนักแสดงหลายสิบคน ฝากไว้ในหน้าแล้วส่งทีละท่อน · ไม่ตั้งเวลาคืนชื่อหน้า โปรแกรมสั่งคืนเองตอนอ่านครบ
  // เดิมตั้งเวลา 0.8 วินาที ชื่อหน้าเดิมทับท่อนของตัวเก็บหน้าเว็บที่ตามมา เก็บไม่สำเร็จเป็นบางครั้ง (BUGS ข้อ 1526)
  if (!prev.startsWith('__MK_JAV')) window.__mkPrev = prev;
  window.__mkHtml = JSON.stringify(res);
  document.title = '__MK_JAV__:' + JSON.stringify({ len: window.__mkHtml.length, url: location.href });
})();
"#;
