// หน้า OCR ซับรูป (แผน OCR ขั้น 11 · BUGS ข้อ 143 · src/pages/ocr/OcrPage.tsx OcrDialogs.tsx lib/ocrJob.ts ocrjob.rs)
// ตรวจ ปุ่มเปิด OCR ข้างปุ่มแปลงซับภาพ · ปุ่มเลือกงานสามแบบ · แถวเลือกตัวอ่านไม่ล้นไม่ซ้อน · อ่านจริงทั้งไฟล์ด้วย PaddleOCR ไทย ความคืบหน้า สรุป
//   · แก้ข้อความ ตัวเอียง ถูกแล้ว · แบบตรวจทีละจุด · หน้าต่างสอนตัวอักษรกับฐาน nOCR ว่าง (ขยายกรอบ จำ ข้าม ใช้ครั้งเดียว หยุด) ฐานลงโฟลเดอร์ผู้ใช้แล้วลบลงถังขยะตอนจบ
//   · หน้าต่างแต่งภาพ ตัวอ่านและชุดภาษา ตัวเลือก ขนาดเท่ากัน ไม่ต้องเลื่อน Esc ปิด · ภาพหลังแต่งจาก Rust · ระยะใต้แถวบน กรอบลงถึงล่างหน้าต่าง
//   · ตั้ง MOVIE_SHELF_OCR_SUP (ซับ ACCA) ตรวจหน้าต่างคำที่ไม่รู้จักระหว่างอ่านเพิ่ม ภาพของไฟล์นี้ไม่บันทึก (ห้ามขึ้น git)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-ocr.mjs · ตอนพี่กันทำงานอยู่ส่ง NOGATE=1
// คืนค่าตั้ง OCR แบบตรวจทาน และการถามคำที่ไม่รู้จักเป็นค่าเดิมตอนจบ · ล้างหน้าซับไตเติลก่อนและหลัง · ภาพลง docs/report-2026-11-16/OCR-ขั้น11/
// แบ่งเป็นส่วนในโฟลเดอร์ check-ocr/ (BUGS ข้อ 936) part-1 · part-2 · part-3 · part-4
import { ACCA, DB, SHOT, c, check, click, job, q, results, saved, sleep, waitFor } from "./check-ocr/part-1.mjs";
import "./check-ocr/part-4.mjs";

// ---------- เลือกหลายบรรทัด เติมจากคลิปบอร์ด ลบบรรทัด (FillSelectedLinesWithClipboard DeleteSelectedLines) ----------
{
  const rowsN = () => q("return document.querySelectorAll('[data-ocr-table] tbody tr').length;");
  const n0 = await rowsN();
  const clickRow = (k, mod) =>
    q(
      `const r = document.querySelectorAll('[data-ocr-table] tbody tr')[${k}]; r.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: ${mod === "ctrl"}, shiftKey: ${mod === "shift"} })); return 1;`,
    );
  await clickRow(1);
  await sleep(150);
  check(
    "เลือกบรรทัดเดียว ปุ่มเติมจากคลิปบอร์ดกดไม่ได้พร้อมเหตุผล",
    await q(
      "const b = document.querySelector('[data-ocr-fill]'); return b.getAttribute('aria-disabled') === 'true' && b.title.includes('สองบรรทัด');",
    ),
  );
  await clickRow(3, "shift");
  await sleep(150);
  check(
    "Shift เลือกช่วงได้สามบรรทัด",
    (await q("return document.querySelectorAll('[data-ocr-table] tbody tr.on').length;")) === 3,
  );
  await clickRow(5, "ctrl");
  await sleep(150);
  check(
    "Ctrl เลือกเพิ่มเป็นสี่บรรทัด",
    (await q("return document.querySelectorAll('[data-ocr-table] tbody tr.on').length;")) === 4,
  );
  const keep = await job("return [1,2,3,5].map((k) => j.get().rows[k].text);");
  await q("window.__ocrClip = 'ข้อความจากคลิปบอร์ด'; return 1;");
  await click("[data-ocr-fill]");
  check(
    "เติมจากคลิปบอร์ดใส่ข้อความเดียวกันทุกบรรทัดที่เลือก บอกจำนวน",
    await waitFor(
      "const r = window.__ocrJob.get().rows; return [1,2,3,5].every((k) => r[k].text === 'ข้อความจากคลิปบอร์ด') && r[4].text !== 'ข้อความจากคลิปบอร์ด' && (document.querySelector('[data-ocr-clipmsg]')?.innerText ?? '').includes('4 บรรทัด');",
      3000,
    ),
  );
  await job(`[1,2,3,5].forEach((k, x) => j.setText(k, ${JSON.stringify(keep)}[x])); return 1;`);
  await q("delete window.__ocrClip; return 1;");
  // ลบสองบรรทัดที่เลือก ถามก่อน แล้วตารางเหลือน้อยลงสอง
  await clickRow(2);
  await sleep(100);
  await clickRow(4, "ctrl");
  await sleep(150);
  const nums = await q(
    "return [...document.querySelectorAll('[data-ocr-table] tbody tr.on')].map((r) => r.dataset.n);",
  );
  await click("[data-ocr-del]");
  check(
    "ลบบรรทัดถามยืนยันก่อน บอกจำนวน",
    await waitFor("return (document.querySelector('[data-ocr-del-ask]')?.innerText ?? '').includes('2 บรรทัด');", 3000),
  );
  await click("[data-ocr-del-ok]");
  await waitFor(`return document.querySelectorAll('[data-ocr-table] tbody tr').length === ${n0 - 2};`, 5000);
  const left = await q("return [...document.querySelectorAll('[data-ocr-table] tbody tr')].map((r) => r.dataset.n);");
  check(
    "ลบแล้วตารางเหลือน้อยลงสองบรรทัด ภาพที่ลบไม่อยู่",
    left.length === n0 - 2 && nums.every((x) => !left.includes(x)),
    `${n0} → ${left.length} ลบ ${nums}`,
  );
  // U18 ลูกศรขึ้นลงเลือกบรรทัดในตาราง · U6 คีย์ลัดผ่าน useHotkeys กด Delete แล้วถามยืนยัน มีหน้าต่างซ้อนเปิดอยู่ไม่ทำงาน
  await clickRow(0);
  await sleep(150);
  await q("document.activeElement?.blur(); return 1;");
  await c.key("ArrowDown");
  await c.key("ArrowDown");
  await sleep(200);
  check(
    "ผู้ช่วยตรวจทาน U18 ลูกศรลงสองครั้งเลือกบรรทัดที่สาม",
    (await q(
      "return [...document.querySelectorAll('[data-ocr-table] tbody tr')].findIndex((r) => r.classList.contains('on'));",
    )) === 2,
  );
  await c.key("ArrowUp");
  await sleep(200);
  check(
    "ผู้ช่วยตรวจทาน U18 ลูกศรขึ้นกลับบรรทัดที่สอง",
    (await q(
      "return [...document.querySelectorAll('[data-ocr-table] tbody tr')].findIndex((r) => r.classList.contains('on'));",
    )) === 1,
  );
  await c.key("Delete");
  check(
    "ผู้ช่วยตรวจทาน U6 กด Delete ถามยืนยันลบ",
    await waitFor("return !!document.querySelector('[data-ocr-del-ask]');", 3000),
  );
  await q(
    "[...document.querySelectorAll('[data-ocr-del-ask] button')].find((b) => b.innerText.trim() === 'ยกเลิก').click(); return 1;",
  );
  await sleep(200);
  await click("[data-ocr-export]");
  await waitFor("return !!document.querySelector('[data-ocr-exp]');", 5000);
  await q("document.activeElement?.blur(); return 1;");
  await c.key("Delete");
  await sleep(300);
  check(
    "ผู้ช่วยตรวจทาน U6 มีหน้าต่างซ้อนเปิดอยู่ กด Delete ไม่ถามลบบรรทัดข้างหลัง",
    !(await q("return !!document.querySelector('[data-ocr-del-ask]');")),
  );
  await c.key("Escape");
  await sleep(300);
  // U2 เปิดเฉพาะจุดที่ต้องตรวจ แล้ว Shift เลือกช่วง ได้เฉพาะแถวที่เห็น
  const flagged = await q("return document.querySelectorAll('[data-ocr-table] tbody tr.flag').length;");
  if (flagged >= 2) {
    await click("[data-ocr-only] [role=switch], [data-ocr-onlyflag] [role=switch]").catch(() => {});
    await q(
      "const s = [...document.querySelectorAll('[role=switch]')].find((x) => (x.getAttribute('aria-label') ?? '').includes('เฉพาะจุดที่ต้องตรวจ')); if (s && s.getAttribute('aria-checked') !== 'true') s.click(); return 1;",
    );
    await sleep(300);
    const vis = await rowsN();
    await clickRow(0);
    await sleep(100);
    await clickRow(vis - 1, "shift");
    await sleep(150);
    const picked = await q("return document.querySelectorAll('[data-ocr-table] tbody tr.on').length;");
    const all = await job("return j.get().rows.length;");
    check(
      "ผู้ช่วยตรวจทาน U2 เปิดเฉพาะจุดที่ต้องตรวจแล้ว Shift เลือกช่วง ได้เฉพาะแถวที่เห็น",
      vis < all && picked === vis,
      `เห็น ${vis} เลือก ${picked} ทั้งหมด ${all}`,
    );
    await click("[data-ocr-del]");
    check(
      "ผู้ช่วยตรวจทาน U2 แถบยืนยันลบนับเฉพาะแถวที่เห็น",
      await waitFor(
        `return (document.querySelector('[data-ocr-del-ask]')?.innerText ?? '').includes('${vis} บรรทัด');`,
        3000,
      ),
    );
    await q(
      "[...document.querySelectorAll('[data-ocr-del-ask] button')].find((b) => b.innerText.trim() === 'ยกเลิก').click(); const s = [...document.querySelectorAll('[role=switch]')].find((x) => (x.getAttribute('aria-label') ?? '').includes('เฉพาะจุดที่ต้องตรวจ')); if (s && s.getAttribute('aria-checked') === 'true') s.click(); return 1;",
    );
    await sleep(300);
  } else check("ผู้ช่วยตรวจทาน U2 ต้องมีจุดที่ต้องตรวจอย่างน้อยสองบรรทัด", false, String(flagged));
}

// ---------- สีของ VobSub (VobSubColorChooserWindow) ซับไทย 480p ----------
{
  const VOB = "D:/movie-shelf/test-media/สร้าง/ocr/th-480.idx";
  const vob0 = await q("return localStorage.getItem('ms.ocrVobColors');");
  await q(`window.__subClear(); window.__subOpen(${JSON.stringify(VOB)}); return 1;`);
  await waitFor(
    "return !!document.querySelector('[data-ocr-open]') || !!document.querySelector('[data-ocr-page]');",
    60000,
  );
  if (!(await q("return !!document.querySelector('[data-ocr-page]');"))) await click("[data-ocr-open]");
  // ผล OCR ของซับก่อนค้างอยู่ ไม่เปิดทับเงียบ ๆ ถามก่อน งานเดิมยังอยู่จนกดเปิด (ผู้ช่วยตรวจทาน U1 · เดิมผลหายทันที)
  const other = await waitFor("return !!document.querySelector('[data-ocr-other]');", 8000);
  const kept = await job("return j.get().rows.filter((r) => r.state === 'done').length;");
  check(
    "ผู้ช่วยตรวจทาน U1 เปิดซับอื่นตอนผล OCR เดิมค้าง ขึ้นการ์ดถามก่อน ผลเดิมยังอยู่",
    other && kept > 0 && (await q("return document.querySelector('[data-ocr-other]').innerText;")).includes("th.sup"),
    String(kept),
  );
  await click("[data-ocr-other-open]");
  await waitFor(
    "return document.querySelectorAll('[data-ocr-table] tbody tr').length > 0 && window.__ocrJob.get().kind === 'vobsub';",
    60000,
  );
  check(
    "ซับ VobSub มีปุ่มสีของ VobSub ในแถบล่าง",
    await waitFor("return !!document.querySelector('[data-ocr-vob-open]');", 5000),
  );
  await click("[data-ocr-vob-open]");
  const okV = await waitFor("return !!document.querySelector('[data-vob-prev] img');", 15000);
  const vm = await q(
    "const d = [...document.querySelectorAll('.dlg')].pop().getBoundingClientRect(), b = document.querySelector('[data-ocr-vob-dlg]'); return { w: Math.round(d.width), h: Math.round(d.height), scroll: b.scrollHeight - b.clientHeight, rows: document.querySelectorAll('[data-vob-row]').length, reset: document.querySelector('[data-vob-reset]').getAttribute('aria-disabled') };",
  );
  check(
    "หน้าต่างสีของ VobSub ขนาดเท่าหน้าต่างอื่น สี่สี ตัวอย่างภาพ คืนค่าตั้งต้นกดไม่ได้ตอนเป็นค่าตั้งต้น",
    okV && vm.w === 880 && vm.scroll <= 0 && vm.rows === 4 && vm.reset === "true",
    JSON.stringify(vm),
  );
  // Pattern กับ Emphasis เป็นแดง แล้วใช้สีนี้ ภาพในตารางเป็นสีแดง
  await q(`const set = (sel, v) => { const e = document.querySelector(sel); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); };
    set('[data-vob-color="1"]', '#ff0000'); set('[data-vob-color="2"]', '#ff0000'); set('[data-vob-color="3"]', '#ff0000'); return 1;`);
  await sleep(600);
  await c.shot(`${SHOT}/12-สีของVobSub.png`);
  await click("[data-vob-apply]");
  // ระหว่างวาดใหม่ ปุ่มที่กดไม่ได้บอกเหตุผลติดปุ่ม ไม่ใช้ disabled เปล่า (ผู้ช่วยตรวจทาน U15) · วาดเสร็จก่อนอ่านได้ บอกในหมายเหตุ
  const busyV = await q(
    "const d = document.querySelector('[data-ocr-vob-dlg]'); if (!d) return { gone: true }; const dlg = d.closest('.dlg') ?? document; const sw = dlg.querySelector('[data-vob-swap]'); return { gone: false, swap: sw?.getAttribute('aria-disabled'), why: sw?.title ?? '', bare: dlg.querySelectorAll('button[disabled]').length };",
  );
  check(
    "ผู้ช่วยตรวจทาน U15 ระหว่างวาดใหม่ ปุ่มที่กดไม่ได้บอกเหตุผล ไม่มีปุ่ม disabled เปล่า",
    busyV.gone || (busyV.swap === "true" && busyV.why.includes("กำลังวาด") && busyV.bare === 0),
    JSON.stringify(busyV),
  );
  await waitFor("return !document.querySelector('[data-ocr-vob-dlg]');", 30000);
  await sleep(1500);
  // รอแถวแรกวาดภาพใหม่เสร็จ (ระหว่างวาดเป็นกล่องว่าง aria-busy ไม่มี img) เครื่องบ้านช้ากว่า 1.5 วินาทีแล้วตัวตรวจล้ม (เทสเต็มเครื่องบ้าน BUGS ข้อ 500)
  await waitFor("return !!document.querySelector('[data-ocr-table] tbody tr .ocr-line img');", 15000);
  const red =
    await q(`const img = document.querySelector('[data-ocr-table] tbody tr .ocr-line img'); if (!img) return null; await img.decode().catch(() => {});
    const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight; const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, cv.width, cv.height).data; let ink = 0, r = 0; for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 0) { ink++; if (d[k] > 200 && d[k + 1] < 40 && d[k + 2] < 40) r++; } return { ink, r };`);
  check("ใช้สีแดงแล้วภาพในตารางวาดใหม่เป็นสีแดง", red && red.ink > 0 && red.r / red.ink > 0.95, JSON.stringify(red));
  check("สีที่ตั้งจำไว้ในเครื่อง", (await q("return localStorage.getItem('ms.ocrVobColors') ?? '';")).includes("255,0,0"));
  // คืนค่าตั้งต้น กลับไปใช้จานสีของไฟล์
  await click("[data-ocr-vob-open]");
  await waitFor("return !!document.querySelector('[data-vob-reset]');", 5000);
  await click("[data-vob-reset]");
  await click("[data-vob-apply]");
  await waitFor("return !document.querySelector('[data-ocr-vob-dlg]');", 30000);
  await sleep(1500);
  const back =
    await q(`const img = document.querySelector('[data-ocr-table] tbody tr .ocr-line img'); await img.decode().catch(() => {});
    const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight; const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, cv.width, cv.height).data; let r = 0; for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 0 && d[k] > 200 && d[k + 1] < 40 && d[k + 2] < 40) r++; return r;`);
  check("คืนค่าตั้งต้นแล้วภาพกลับไปใช้จานสีของไฟล์ ไม่มีสีแดง", back === 0, String(back));
  await q(
    vob0 == null
      ? "localStorage.removeItem('ms.ocrVobColors'); return 1;"
      : `localStorage.setItem('ms.ocrVobColors', ${JSON.stringify(vob0)}); return 1;`,
  );
}

// ---------- คำที่ไม่รู้จักระหว่างอ่าน (ซับ ACCA ไม่บันทึกภาพ) ----------
if (ACCA) {
  await q(`window.__subClear(); window.__subOpen(${JSON.stringify(ACCA)}); return 1;`);
  // หน้ายังอยู่ในงาน OCR ต่อจากไฟล์ก่อน หน้า OCR ขึ้นเลย ไม่ต้องกดปุ่มเปิด
  await waitFor(
    "return !!document.querySelector('[data-ocr-open]') || !!document.querySelector('[data-ocr-page]');",
    60000,
  );
  if (await waitFor("return !!document.querySelector('[data-ocr-other-open]');", 5000))
    await click("[data-ocr-other-open]");
  check(
    "เปิดไฟล์อื่นตอนอยู่ในงาน OCR หน้า OCR ขึ้นต่อเลย",
    await q(
      "return !!document.querySelector('[data-ocr-page]') && !document.querySelector('[data-subviewer-inline]');",
    ),
  );
  await waitFor("return document.querySelectorAll('[data-ocr-table] tbody tr').length === 439;", 120000);
  // อ่าน 12 ภาพแรกโดยไม่ถาม หาภาพแรกที่มีคำที่ไม่รู้จัก แล้วอ่านภาพนั้นใหม่แบบถามทีละคำ
  // ทดสอบด้วยปุ่มข้ามทุกที่ซึ่งไม่จำถาวร ตัวตรวจรันซ้ำได้ (เพิ่มชื่อกับเพิ่มพจนานุกรมจำลงไฟล์ของผู้ใช้ คำที่เคยเพิ่มจะไม่ถูกถามอีก)
  await job(
    "j.setCfg({ engine: 'paddle', paddle: { lang: '', size: 'small', vertical: 'auto', orientation: false }, helpers: [], fix: true, lang3: 'eng', dict: 'en_US' }); j.setPrompt(false); j.start([0,1,2,3,4,5,6,7,8,9,10,11]); return 1;",
  );
  await waitFor(
    "const g = window.__ocrJob.get(); return !g.running && g.rows.slice(0, 12).every((r) => r.state === 'done');",
    60000,
  );
  const hit = await job(
    "const k = j.get().rows.findIndex((r) => r.line && r.line.unknown.length); return k < 0 ? null : { k, w: j.get().rows[k].line.unknown[0] };",
  );
  check("ACCA 12 ภาพแรกมีคำที่ไม่รู้จัก", !!hit, JSON.stringify(hit));
  if (hit) {
    await job(`j.setPrompt(true); j.start([${hit.k}]); return 1;`);
    check(
      `ถามคำที่ไม่รู้จัก ${hit.w} ระหว่างอ่าน`,
      await waitFor(
        `const a = window.__ocrJob.get().ask; return !!a && a.word === ${JSON.stringify(hit.w)} && !!document.querySelector('[data-ocr-unknown-dlg]');`,
        20000,
      ),
    );
    check("ช่องเปลี่ยนเป็นตั้งต้นเป็นคำเดิม", (await q("return document.querySelector('[data-unk-to]')?.value;")) === hit.w);
    await click("[data-unk-skipall]");
    check(
      "ข้ามทุกที่แล้วอ่านจบ คำนั้นไม่ติดเหตุแล้ว",
      await waitFor(
        `const g = window.__ocrJob.get(); return !g.running && !g.ask && g.rows[${hit.k}].state === 'done' && !g.rows[${hit.k}].line.unknown.includes(${JSON.stringify(hit.w)});`,
        10000,
      ),
    );
  }
  await job("j.setPrompt(false); return 1;");
} else console.log("ข้าม คำที่ไม่รู้จักระหว่างอ่าน ไม่ได้ตั้ง MOVIE_SHELF_OCR_SUP");

// ---------- คืนค่า ----------
await q(
  `await window.__TAURI_INTERNALS__.invoke('ocr_db_delete', { kind: 'nocr', name: ${JSON.stringify(DB)} }); return 1;`,
).catch((e) => console.log("ลบฐานทดสอบไม่ได้", e.message));
check(
  "ลบฐานทดสอบลงถังขยะแล้ว",
  !(await q("return (await window.__TAURI_INTERNALS__.invoke('ocr_dbs')).nocr;")).includes(DB),
);
check(
  "ฐานที่แนบมาลบไม่ได้",
  await q(
    "try { await window.__TAURI_INTERNALS__.invoke('ocr_db_delete', { kind: 'nocr', name: 'Latin' }); return false; } catch (e) { return String(e).includes('แนบมา'); }",
  ),
);
await q(
  `const s = ${JSON.stringify(saved)}; for (const [k, v] of [['ms.ocrCfg', s.cfg], ['ms.ocrPrompt', s.prompt], ['ms.ocrView', s.view], ['ms.ocrImgBg', s.bg]]) { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } window.__subClear(); return 1;`,
);
await q("location.reload(); return 1;").catch(() => {});
const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} จาก ${results.length} ข้อ`);
process.exit(bad ? 1 : 0);
