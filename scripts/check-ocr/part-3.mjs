// part-3 · ส่วนหนึ่งของ check-ocr.mjs บรรทัด 702 ถึง 1043 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี หน้าต่างสอนตัวอักษร ฐาน nOCR ว่าง · หน้าต่างแต่งภาพ ตัวอ่านและชุดภาษา ตัวเลือก · ป้ายผิดได้ของ Binary OCR มีปุ่ม ⓘ (ผู้ช่วยตรวจทาน U16) · โมเดลภาษาของ PaddleOCR ที่โหลดเพิ่ม (BUGS ข้อ 152) แนบแค่อังกฤษ ไทย ญี่ปุ่น
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { DB, SHOT, c, check, click, existsSync, job, join, q, rmSync, sleep, tipCheck, waitFor } from "./part-1.mjs";
import "./part-2.mjs";

// ---------- หน้าต่างสอนตัวอักษร ฐาน nOCR ว่าง ----------
await job(
  `j.setCfg({ engine: 'nocr', nocrDb: ${JSON.stringify(DB)}, fix: false, teach: true, helpers: [] }); return 1;`,
);
await job("j.start([0]); return 1;");
check(
  "ฐานว่างอ่านแล้วขึ้นหน้าต่างสอน",
  await waitFor("return !!document.querySelector('[data-ocr-teach-dlg]') && !!window.__ocrJob.get().teach;", 15000),
);
const t1 = await job(
  "const t = j.get().teach; return { letter: t.letter, exp: t.expandMax, title: document.querySelector('.dlg h2, .dlg .ttl, .dlg header')?.innerText ?? '' };",
);
check(
  "หัวหน้าต่างบอกภาพ ตัวที่ และฐาน",
  /สอนตัวอักษร ภาพที่ 1 ตัวที่ 1 จาก \d+ ฐาน ตรวจหน้าOCR/.test(
    await q("return document.querySelector('.dlg')?.innerText ?? '';"),
  ),
);
check(
  "ปุ่มหดกรอบกดไม่ได้ตอนกรอบเหลือชิ้นเดียว",
  await q("return document.querySelector('[data-teach-shrink]').getAttribute('aria-disabled') === 'true';"),
);
await c.shot(`${SHOT}/04-สอนตัวอักษร.png`);
await click("[data-teach-text]");
await c.type("ก");
await sleep(200);
await click("[data-teach-learn]");
check(
  "จำตัวนี้แล้วถามตัวถัดไป ไม่ถามตัวที่สอนแล้ว",
  await waitFor(`const t = window.__ocrJob.get().teach; return !!t && t.letter > ${t1.letter};`, 15000),
);
const dbs = await q("return await window.__TAURI_INTERNALS__.invoke('ocr_dbs');");
check("ฐานที่สอนไปอยู่ในรายชื่อฐาน", dbs.nocr.includes(DB), JSON.stringify(dbs.nocr));
const l2 = await job("return j.get().teach.letter;");
await click("[data-teach-skip]");
check(
  "ข้ามใส่ * แล้วถามตัวถัดไป",
  await waitFor(`const t = window.__ocrJob.get().teach; return !!t && t.letter > ${l2};`, 15000),
);
await click("[data-teach-text]");
await c.type("x");
await sleep(200);
await click("[data-teach-once]");
check("ใช้ครั้งเดียวแล้วอ่านต่อ", await waitFor("const g = window.__ocrJob.get(); return !!g.teach || !g.running;", 15000));
await click("[data-teach-stop]");
check(
  "หยุดอ่านปิดหน้าต่าง งานหยุด ภาพกลับเป็นรออ่าน",
  await waitFor(
    "const g = window.__ocrJob.get(); return !g.running && !g.teach && !document.querySelector('[data-ocr-teach-dlg]') && g.rows[0].state !== 'work';",
    8000,
  ),
);
// แถบล่างตอนอ่านแล้วบางภาพ ปุ่มครบ · เดิมปุ่มอ่านต่อที่เหลือล้นขวา 47 จุด ข้อความสถานะถูกบีบกว้างศูนย์ · ขั้น 12 เพิ่มปุ่มไปหน้าแก้ซับกับส่งออก รวมเก้าปุ่ม
await sleep(400);
await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }); // ตัวตรวจก่อนหน้าคืนขนาดจอไปแล้วได้ วัดที่ 1280 ตามชื่อข้อ
await sleep(400);
const foot =
  await q(`const f = document.querySelector('[data-ocr-foot]'), fr = f.getBoundingClientRect(), ks = [...f.children].filter((k) => k.getBoundingClientRect().width > 0);
  const st = f.querySelector(':scope > .small'), bs = ks.filter((k) => k.tagName === 'BUTTON').map((k) => k.getBoundingClientRect());
  return { over: f.scrollWidth - f.clientWidth, right: Math.round(Math.max(...ks.map((k) => k.getBoundingClientRect().right)) - fr.right), lap: bs.filter((a, i) => bs.some((b, j) => j !== i && a.left < b.right - 0.5 && b.left < a.right - 0.5)).length,
    status: st ? Math.round(st.getBoundingClientRect().width) : 0, statusNeed: st ? st.scrollWidth - st.clientWidth : 0, buttons: bs.length, start: !!f.querySelector('[data-ocr-start]'), icon: getComputedStyle(f.querySelector('[data-ocr-import] .ocr-tl')).display, at: innerWidth + ' แถบ ' + Math.round(fr.width) };`);
check(
  "แถบล่างตอนปุ่มครบไม่ล้น ปุ่มไม่ซ้อน ข้อความสถานะเห็นครบ ที่ 1280 × 800",
  foot.start &&
    foot.buttons === 9 &&
    foot.over <= 0 &&
    foot.right <= 0 &&
    foot.lap === 0 &&
    foot.status > 60 &&
    foot.statusNeed <= 0,
  JSON.stringify(foot),
);
check("แถบล่างแคบกว่า 1,280 จุด ปุ่มเครื่องมือเหลือไอคอน", foot.icon === "none", `${foot.icon} จอ ${foot.at}`);
const hist = await q("return await window.__TAURI_INTERNALS__.invoke('ocr_history');");
check(
  "ประวัติที่สอนมีตัวที่จำ",
  hist.some((h) => h.text === "ก" && h.db === DB),
  JSON.stringify(hist.slice(0, 3).map((h) => ({ ...h, png: h.png.slice(0, 30) }))),
);
// หน้าต่างตัวที่สอนไปแล้ว (NOcrCharacterHistoryWindow) เปิดจากหน้าต่างฐาน แก้เป็น ข แล้วฐานเปลี่ยนตาม แล้วแก้คืนเป็น ก
{
  await click("[data-ocr-db-open]");
  await waitFor("return !!document.querySelector('[data-db=history]');", 8000);
  await click("[data-db=history]");
  const okH = await waitFor(
    "return document.querySelectorAll('[data-ocr-hist-dlg] [data-hist-item] img').length > 0;",
    8000,
  );
  const hm = await q(
    "const d = [...document.querySelectorAll('.dlg')].pop().getBoundingClientRect(), b = document.querySelector('[data-ocr-hist-dlg]'); return { w: Math.round(d.width), h: Math.round(d.height), scroll: b.scrollHeight - b.clientHeight, img: !!document.querySelector('[data-hist-canvas] img'), text: document.querySelector('[data-hist-text]')?.value };",
  );
  check(
    "หน้าต่างตัวที่สอนไปแล้ว มีภาพตัวที่สอน ขนาดเท่าหน้าต่างอื่น ไม่เลื่อน",
    okH && hm.img && hm.text === "ก" && hm.w === 880 && hm.scroll <= 0,
    JSON.stringify(hm),
  );
  await c.shot(`${SHOT}/09-ตัวที่สอนไปแล้ว.png`);
  await q("const t = document.querySelector('[data-hist-text]'); t.focus(); t.select(); return 1;");
  await c.type("ข");
  await click("[data-hist-save]");
  await waitFor("return !!document.querySelector('[data-hist-msg]');", 5000);
  const dbH = await q(
    `return await window.__TAURI_INTERNALS__.invoke('ocr_db_chars', { kind: 'nocr', name: ${JSON.stringify(DB)} });`,
  );
  const hs = await q("return await window.__TAURI_INTERNALS__.invoke('ocr_history');");
  check(
    "แก้จากหน้าต่างตัวที่สอนแล้ว ฐานกับประวัติเป็น ข",
    dbH.items.some((i) => i.text === "ข") && !dbH.items.some((i) => i.text === "ก") && hs.some((h) => h.text === "ข"),
    JSON.stringify(dbH.items.map((i) => i.text)),
  );
  await q("const t = document.querySelector('[data-hist-text]'); t.focus(); t.select(); return 1;");
  await c.type("ก");
  await click("[data-hist-saveclose]");
  check(
    "บันทึกแล้วปิด หน้าต่างตัวที่สอนปิด หน้าต่างฐานยังเปิด",
    await waitFor(
      "return !document.querySelector('[data-ocr-hist-dlg]') && !!document.querySelector('[data-ocr-db-dlg]');",
      5000,
    ),
  );
  check(
    "แก้คืนเป็น ก แล้ว",
    (
      await q(
        `return await window.__TAURI_INTERNALS__.invoke('ocr_db_chars', { kind: 'nocr', name: ${JSON.stringify(DB)} });`,
      )
    ).items.some((i) => i.text === "ก"),
  );
  await c.key("Escape");
  await waitFor("return !document.querySelector('[data-ocr-db-dlg]');", 3000);
}
// หน้าต่างตรวจบรรทัด (NOcrInspectWindow) ภาพแรกของซับไทย ฐานทดสอบที่สอน ก ไว้แล้ว
{
  await q("document.querySelector('[data-ocr-table] tbody tr')?.click(); return 1;");
  await sleep(300);
  await click("[data-ocr-inspect]");
  const okI = await waitFor("return document.querySelectorAll('[data-insp-let]').length > 0;", 15000);
  await sleep(500);
  const im = await q(
    "const d = [...document.querySelectorAll('.dlg')].pop().getBoundingClientRect(), b = document.querySelector('[data-ocr-insp-dlg]'); const ls = [...document.querySelectorAll('[data-insp-let]')]; return { w: Math.round(d.width), h: Math.round(d.height), scroll: b.scrollHeight - b.clientHeight, n: ls.length, ko: ls.findIndex((x) => x.innerText === 'ก'), miss: ls.filter((x) => x.classList.contains('miss')).length, sent: !!document.querySelector('[data-insp-sentence] img') && !!document.querySelector('.ocr-insprect') };",
  );
  check(
    "หน้าต่างตรวจบรรทัด ขนาดเท่าหน้าต่างอื่น ไม่เลื่อน มีปุ่มทีละตัว ภาพบรรทัดกับกรอบแดง",
    okI && im.w === 880 && im.scroll <= 0 && im.n > 3 && im.sent,
    JSON.stringify(im),
  );
  check("ตัวที่สอน ก ไว้จับคู่ได้ ตัวที่ฐานไม่รู้จักเป็นปุ่มแดง", im.ko >= 0 && im.miss > 0, JSON.stringify(im));
  await q(`document.querySelectorAll('[data-insp-let]')[${im.ko}].click(); return 1;`);
  await sleep(300);
  const before = await q("return document.querySelector('[data-insp-canvas] svg').querySelectorAll('line').length;");
  await q("const n = document.querySelector('[data-insp-n]'); n.focus(); n.select(); return 1;");
  await c.type("12");
  await click("[data-insp=draw]");
  await waitFor(
    `return document.querySelector('[data-insp-canvas] svg').querySelectorAll('line').length !== ${before};`,
    5000,
  );
  const after = await q("return document.querySelector('[data-insp-canvas] svg').querySelectorAll('line').length;");
  check(
    "วาดใหม่ 12 เส้น (เส้นเขียวกับเส้นแดงอย่างละไม่เกิน 12 แบบ GenerateLineSegments) แล้วเส้นบนภาพเปลี่ยน ปุ่มบันทึกกดได้",
    after > 0 &&
      after <= 24 &&
      after !== before &&
      (await q("return document.querySelector('[data-insp=save]').getAttribute('aria-disabled') !== 'true';")),
    `${before} → ${after}`,
  );
  await click("[data-insp=undo]");
  check(
    "ย้อนแล้วกลับเป็นเส้นเดิม",
    await waitFor(
      `return document.querySelector('[data-insp-canvas] svg').querySelectorAll('line').length === ${before};`,
      3000,
    ),
  );
  await click("[data-insp=redo]");
  await waitFor(
    `return document.querySelector('[data-insp-canvas] svg').querySelectorAll('line').length === ${after};`,
    3000,
  );
  await click("[data-insp=save]");
  check(
    "บันทึกเส้นที่วาดลงฐาน",
    await waitFor("return /บันทึกตัว\\s*ก/.test(document.querySelector('[data-insp-msg]')?.innerText ?? '');", 5000),
  );
  const dbI = await q(
    `return await window.__TAURI_INTERNALS__.invoke('ocr_db_chars', { kind: 'nocr', name: ${JSON.stringify(DB)} });`,
  );
  check(
    "ตัว ก ในฐานมีเส้นตามที่วาด",
    dbI.items.some((i) => i.text === "ก" && i.fg.length + i.bg.length === after),
    JSON.stringify(dbI.items.map((i) => [i.text, i.fg.length + i.bg.length])),
  );
  await c.shot(`${SHOT}/10-ตรวจบรรทัด.png`);
  // เพิ่มคู่ที่ดีกว่าให้ตัวที่ไม่รู้จัก ขึ้นหน้าต่างสอนตัวอักษรตัวเดิม กดหยุดแล้วกลับมาที่หน้าต่างตรวจบรรทัด
  await q("document.querySelector('[data-insp-let].miss').click(); return 1;");
  await sleep(300);
  check(
    "ตัวที่ไม่รู้จัก ปุ่มบันทึกกับลบกดไม่ได้พร้อมเหตุผล",
    await q(
      "return ['save','del'].every((k) => { const b = document.querySelector(`[data-insp=${k}]`); return b.getAttribute('aria-disabled') === 'true' && b.title.includes('ยังไม่มีในฐาน'); });",
    ),
  );
  await click("[data-insp=better]");
  check("เพิ่มคู่ที่ดีกว่าเปิดหน้าต่างสอนตัวอักษร", await waitFor("return !!document.querySelector('[data-ocr-teach-dlg]');", 8000));
  await click("[data-teach-stop]");
  check(
    "หยุดสอนแล้วกลับมาที่หน้าต่างตรวจบรรทัด",
    await waitFor(
      "return !document.querySelector('[data-ocr-teach-dlg]') && !!document.querySelector('[data-ocr-insp-dlg]');",
      5000,
    ),
  );
  await c.key("Escape");
  check("หน้าต่างตรวจบรรทัดกด Esc ปิด", await waitFor("return !document.querySelector('[data-ocr-insp-dlg]');", 3000));
  await job("j.setCfg({ engine: 'paddle' }); return 1;");
  await sleep(300);
  check(
    "ตัวอ่าน PaddleOCR ปุ่มตรวจบรรทัดกดไม่ได้พร้อมเหตุผล",
    await q(
      "const b = document.querySelector('[data-ocr-inspect]'); return b.getAttribute('aria-disabled') === 'true' && b.title.includes('nOCR');",
    ),
  );
  await job(`j.setCfg({ engine: 'nocr', nocrDb: ${JSON.stringify(DB)} }); return 1;`);
  await sleep(300);
}

// ---------- หน้าต่างแต่งภาพ ตัวอ่านและชุดภาษา ตัวเลือก ----------
await job("j.setCfg({ engine: 'paddle', fix: true }); return 1;");
const sizes = [];
for (const [btn, sel, name] of [
  ["[data-ocr-prep-open]", "[data-ocr-prep-dlg]", "05-แต่งภาพ"],
  ["[data-ocr-models-open]", "[data-ocr-models-dlg]", "06-ตัวอ่านและชุดภาษา"],
  ["[data-ocr-options-open]", "[data-ocr-options-dlg]", "07-ตัวเลือก"],
]) {
  await click(btn);
  const ok = await waitFor(`return !!document.querySelector('${sel}');`, 5000);
  await sleep(1500);
  const m = await q(
    `const d = document.querySelector('.dlg').getBoundingClientRect(), b = document.querySelector('${sel}'); return { w: Math.round(d.width), h: Math.round(d.height), scroll: b.scrollHeight - b.clientHeight, prev: !!document.querySelector('[data-prep-preview] img') };`,
  );
  sizes.push(m);
  check(`${name.slice(3)} เปิดได้ ไม่ต้องเลื่อน`, ok && m.scroll <= 0, JSON.stringify(m));
  if (name.includes("แต่งภาพ")) check("ภาพที่ส่งให้ตัวอ่านมาจาก Rust", m.prev);
  if (name.includes("ชุดภาษา")) {
    await tipCheck("[data-ocr-models-dlg]", "PaddleOCR");
    await tipCheck("[data-ocr-models-dlg]", "ชุดภาษาของ Tesseract");
  }
  if (name.includes("ตัวเลือก")) {
    await tipCheck("[data-ocr-options-dlg]", "ตัวเลือกการอ่าน");
    await tipCheck("[data-ocr-options-dlg]", "วิธีวาดเส้น");
  }
  check(`${name.slice(3)} กด Esc ปิดกล่อง ⓘ แล้วหน้าต่างยังอยู่`, await q(`return !!document.querySelector('${sel}');`));
  if (name.includes("ตัวเลือก")) {
    // ตัดบรรทัดเอง (ocrbreak.rs) ค่าตั้งต้นเปิดแบบ DoAutoBreak ของ Subtitle Edit · กดแล้วค่าตั้งเปลี่ยนจริง แล้วคืน
    const sw = "[data-ocr-options-dlg] [role=switch][aria-label='ตัดบรรทัดเอง']";
    const before = await job("return j.get().cfg.autoBreak;");
    check(
      "สวิตช์ตัดบรรทัดเองมี ค่าตั้งต้นเปิด",
      (await q(`return document.querySelector("${sw}")?.getAttribute('aria-checked');`)) === "true" && before === true,
      String(before),
    );
    await click(sw);
    const off = await job("return j.get().cfg.autoBreak;");
    await click(sw);
    check(
      "กดสวิตช์ตัดบรรทัดเองแล้วค่าตั้งเปลี่ยน กดอีกครั้งคืน",
      off === false && (await job("return j.get().cfg.autoBreak;")) === true,
      String(off),
    );
  }
  await c.shot(`${SHOT}/${name}.png`);
  await c.key("Escape");
  check(`${name.slice(3)} กด Esc ปิด`, await waitFor(`return !document.querySelector('${sel}');`, 3000));
}
// ---------- ป้ายผิดได้ของ Binary OCR มีปุ่ม ⓘ (ผู้ช่วยตรวจทาน U16) ----------
{
  const eng0 = await job("return j.get().cfg.engine;");
  await job("j.setCfg({ engine: 'binary' }); return 1;");
  await sleep(300);
  await tipCheck("[data-ocr-engine]", "เปอร์เซ็นต์ผิดสูงสุด");
  await job(`j.setCfg({ engine: ${JSON.stringify(eng0)} }); return 1;`);
}
// ---------- โมเดลภาษาของ PaddleOCR ที่โหลดเพิ่ม (BUGS ข้อ 152) แนบแค่อังกฤษ ไทย ญี่ปุ่น ----------
{
  const inv = (cmd, a = {}) =>
    q(`return await window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)});`);
  const ELDIR = join(process.env.LOCALAPPDATA, "com.pkh.medikammer", "ocr", "paddle", "el_PP-OCRv5_mobile_rec");
  rmSync(ELDIR, { recursive: true, force: true });
  const langs = await inv("ocr_paddle_langs");
  const bundled = await inv("ocr_paddle_models");
  check(
    "ข้อ 152 โหลดเพิ่มได้เก้าภาษา ภาษาที่แนบมาเหลือ PP-OCRv5 ไทยกับอังกฤษ",
    langs.length === 9 &&
      !langs.some((l) => ["th", "en"].includes(l.code)) &&
      bundled
        .filter((m) => m.endsWith("_PP-OCRv5_mobile_rec"))
        .sort()
        .join(",") === "en_PP-OCRv5_mobile_rec,th_PP-OCRv5_mobile_rec",
    JSON.stringify({ langs: langs.map((l) => l.code + (l.have ? "+" : "")), bundled }),
  );
  const lang0 = await job("return j.get().cfg.paddle.lang;");
  await job("j.setCfg({ engine: 'paddle', paddle: { ...j.get().cfg.paddle, lang: 'el' } }); return 1;");
  const card = await waitFor("return !!document.querySelector('[data-ocr-need-lang]');", 5000);
  const st = await q(
    "const b = document.querySelector('[data-ocr-start]'); return { dis: b?.getAttribute('aria-disabled'), why: b?.title ?? '', text: document.querySelector('[data-ocr-need-lang]')?.innerText ?? '' };",
  );
  check(
    "ข้อ 152 เลือกภาษาที่ยังไม่ได้โหลด ขึ้นการ์ดบอกขนาด ปุ่มเริ่มอ่านกดไม่ได้พร้อมเหตุผล",
    card && st.dis === "true" && st.why.includes("โหลดโมเดลภาษากรีก") && st.text.includes("MB"),
    JSON.stringify(st),
  );
  // กรีก 7.5 MB เล็กที่สุดชุดหนึ่ง โหลดจริงจาก Hugging Face ตรวจค่า SHA-256 ในโปรแกรม แล้วลบทิ้งตอนจบ
  await click("[data-ocr-need-get]");
  const got = await waitFor("return !document.querySelector('[data-ocr-need-lang]');", 180000);
  const after = await inv("ocr_paddle_langs");
  check(
    "ข้อ 152 กดโหลดในการ์ด โหลดจริงสำเร็จ การ์ดหาย ภาษากรีกนับว่ามีแล้ว ปุ่มเริ่มอ่านกดได้",
    got &&
      after.find((l) => l.code === "el")?.have === true &&
      existsSync(join(ELDIR, "inference.onnx")) &&
      (await q("return document.querySelector('[data-ocr-start]')?.getAttribute('aria-disabled');")) == null,
    (await q("return document.querySelector('[data-ocr-lang-err]')?.innerText ?? '';")) || "",
  );
  await click("[data-ocr-models-open]");
  await waitFor("return !!document.querySelector('[data-paddle-dl]');", 5000);
  // รอรายชื่อโมเดลโหลดเสร็จก่อนอ่าน (รอบแรกอ่านเร็วไปแล้วตก ทั้งที่ภาพมีกรีกอยู่)
  await waitFor("return (document.querySelector('[data-paddle-v5]')?.dataset.paddleV5 ?? '').includes('กรีก');", 8000);
  await sleep(500);
  const dl = await q(
    "const b = document.querySelector('[data-ocr-models-dlg]'); return { list: (document.querySelector('[data-paddle-v5]')?.dataset.paddleV5 ?? '').includes('กรีก'), get: document.querySelector('[data-paddle-get]')?.getAttribute('aria-disabled'), scroll: b.scrollHeight - b.clientHeight };",
  );
  check(
    "ข้อ 152 หน้าต่างตัวอ่านมีแถวโหลดโมเดลภาษา ภาษาที่โหลดแล้วขึ้นในแถว PP-OCRv5 ปุ่มโหลดกดไม่ได้จนกว่าจะเลือกภาษา หน้าต่างไม่ต้องเลื่อน",
    dl.list && dl.get === "true" && dl.scroll <= 0,
    JSON.stringify(dl),
  );
  await c.shot(`docs/report-2026-11-17/OCR-ขั้น14/7-โหลดโมเดลภาษา.png`, ".dlg").catch(() => {});
  await c.key("Escape");
  await sleep(300);
  await job(`j.setCfg({ paddle: { ...j.get().cfg.paddle, lang: ${JSON.stringify(lang0)} } }); return 1;`);
  rmSync(ELDIR, { recursive: true, force: true });
}

export { t1, dbs, l2, foot, hist, sizes };
