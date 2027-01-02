// part-1 · ส่วนหนึ่งของ check-ocr.mjs บรรทัด 1 ถึง 393 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ปุ่มเปิดกับปุ่มเลือกงาน · แถวเลือกตัวอ่าน · อ่านจริงด้วย PaddleOCR ไทย · แก้ข้อความ ตัวเอียง ถูกแล้ว · คัดลอกภาพ บันทึกภาพ เฉพาะซับบังคับ · สีพื้นหลังของภาพซับ (BUGS ข้อ 143.2)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { mkdirSync, rmSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "../lib/cdp-client.mjs";

const NOGATE = process.env.NOGATE === "1";
const gate = () => {
  if (NOGATE) return;
  try {
    execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "scripts/fg-gate.ps1"], {
      stdio: "ignore",
    });
  } catch {
    console.log("หน้าต่าง Medikammer อยู่หน้าสุดของจอ หยุดตรวจ");
    process.exit(2);
  }
};
gate();
const TH = "D:/movie-shelf/test-media/สร้าง/ocr/th.sup";
const ACCA = process.env.MOVIE_SHELF_OCR_SUP?.replace(/\\/g, "/");
const SHOT = "docs/report-2026-11-16/OCR-ขั้น11";
const SHOT12 = "docs/report-2026-11-17/OCR-ขั้น12";
const DB = "ตรวจหน้าOCR";
mkdirSync(SHOT, { recursive: true });
mkdirSync(SHOT12, { recursive: true });

const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const results = [];
const check = (name, ok, note = "") => {
  results.push(!!ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`);
};
const waitFor = async (js, ms = 8000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await q(js)) return true;
    await sleep(200);
  }
  return false;
};
const nav = (label) =>
  q(
    `[...document.querySelectorAll('.side .nav')].find((b) => b.innerText.trim().split('\\n')[0] === ${JSON.stringify(label)})?.click(); return 1;`,
  );
const click = async (sel) => {
  gate();
  await c.click(sel);
};
const job = (js) => q(`const j = window.__ocrJob; ${js}`);
// กล่อง ⓘ ที่เพิ่มตอนแก้ผลผู้ช่วยตรวจทาน U16 ตรวจจุดตัดบรรทัดทุกย่อหน้า · DUMP=1 พิมพ์จุดตัดไว้อ่านแล้วแก้ตาราง TIPS
const DUMP = process.env.DUMP === "1";
const { linesOf } = await import("../lib/lines.mjs");
// จุดตัดที่คาดไว้ที่หน้าต่าง 1280 × 800 อ่านเองทุกย่อหน้าแล้ว 17 พ.ย. 2569
const TIPS = {
  PaddleOCR: [
    "PaddleOCR เป็นโมเดล AI อ่านตัวหนังสือจากภาพ ⏎ และทำงานในเครื่องทั้งหมด",
    "ONNX Runtime ตัวรันโมเดล AI บนซีพียูของ Microsoft ⏎ Medikammer ใช้ตัวนี้รันโมเดลของ PaddleOCR",
    "PP-OCRv6 รุ่นล่าสุด อ่านอังกฤษ ญี่ปุ่น และจีนได้ในโมเดลเดียว ⏎ มีสามขนาด tiny small และ medium",
    "PP-OCRv5 โมเดลแยกตามภาษา ใช้กับภาษาที่ PP-OCRv6 ไม่มี ⏎ เช่นไทย เกาหลี และรัสเซีย",
  ],
  "ชุดภาษาของ Tesseract": [
    "ชุดภาษาคือไฟล์ที่สอน Tesseract ให้รู้จักตัวอักษรของภาษานั้น ⏎ โดยภาษาละหนึ่งไฟล์",
    "แนบมา อังกฤษ ไทย ญี่ปุ่นแนวนอนกับแนวตั้ง ⏎ และไฟล์หาทิศทางภาพ มากับตัวติดตั้งแล้ว ทั้งหมดเป็นรุ่น best",
    "best รุ่นที่โครงการ Tesseract บอกว่าแม่นที่สุด ⏎ โดยใช้เครื่องยนต์แบบใหม่ (LSTM) อย่างเดียว",
    "มาตรฐาน รุ่นที่ Subtitle Edit โหลดมาใช้ ⏎ ซึ่งบางภาษามีเครื่องยนต์แบบเก่า (Legacy) รวมอยู่ในไฟล์ด้วย",
    "fast รุ่นที่ไฟล์เล็กและอ่านเร็วที่สุด แต่แม่นน้อยกว่า best",
  ],
  ตัวเลือกการอ่าน: [
    "ตัวเลือกที่ใช้ตอนอ่าน ค่าที่ตั้งจำไว้ในเครื่อง ใช้กับการอ่านครั้งต่อไป",
    "แก้คำ OCR แก้คำที่ตัวอ่านมักอ่านผิด เช่นขีดตั้งที่ควรเป็นตัว I ⏎ ด้วยรายการแก้คำของ Subtitle Edit และพจนานุกรม",
    "เดาคำที่ไม่รู้จัก คำที่พจนานุกรมไม่รู้จัก ลองเปลี่ยนตัวที่มักอ่านผิด ⏎ จนได้คำที่รู้จัก",
    "ถามคำที่ไม่รู้จักทีละคำ หยุดถามคำที่ไม่รู้จักระหว่างอ่าน ⏎ ปิดไว้แล้วตรวจจากรายการหลังอ่านได้",
    "หยุดสอนตัวที่ไม่รู้จัก เจอตัวที่ฐานไม่รู้จักแล้วเปิดหน้าต่างสอน ⏎ ปิดไว้จะใส่ * แทน",
    "ฐานสำรอง nOCR อ่านไม่ออกให้ Binary OCR ลอง หรือกลับกัน",
    "ลองบิดตัวเอียง ตัวที่จับคู่กับฐานไม่ได้ บิดภาพให้ตั้งตรงแล้วเทียบใหม่ ⏎ ถ้าตรงจะนับเป็นตัวเอียง ⏎ ข้อดีอ่านซับตัวเอียงได้โดยไม่ต้องสอนตัวเอียงแยก ⏎ ข้อเสียช้าลงเล็กน้อย",
    "เดาตัวที่ใกล้ที่สุด ตัวที่ฐานไม่รู้จัก ใช้ตัวที่หน้าตาใกล้ที่สุดในฐานแทน ⏎ ไม่หยุดเปิดหน้าต่างสอน ⏎ ข้อดีอ่านจบรวดเดียว ⏎ ข้อเสียตัวที่เดาอาจผิด ต้องตรวจทานเอง",
    "ตัวตัดคำไทย ภาษาไทยไม่เว้นวรรคระหว่างคำ จึงตัดเป็นคำก่อน ⏎ แล้วเทียบรายการคำไทย 62,102 คำกับพจนานุกรม th_TH ⏎ คำที่ไม่อยู่ในรายการขึ้นเป็นคำที่ไม่รู้จัก ⏎ ข้อดีkham ตัดเร็ว เป็นค่าตั้งต้น ส่วน nlpo3 ของทีม PyThaiNLP ⏎ ผลอาจต่างกันตอนคำกำกวม ⏎ ข้อเสียชื่อคนหรือคำสแลงที่ไม่อยู่ในรายการขึ้นเป็นคำที่ไม่รู้จัก ⏎ เพิ่มลงพจนานุกรมของผู้ใช้ได้",
    "ตัดบรรทัดเอง เกินสองบรรทัดจะตัดใหม่ให้เหลือสองบรรทัด ⏎ บรรทัดละไม่เกิน 43 ตัว โดยบรรทัดล่างยาวกว่าเล็กน้อย ⏎ ข้อดีบทพูดสองคนที่ขึ้นด้วยขีด เพลงที่มี ♪ ⏎ และป้ายบนจอที่แยกจากบทพูดข้างล่าง ไม่ถูกตัดใหม่",
  ], // เพิ่มหัวข้อตัวตัดคำไทย (0.11.7) และเลิกใช้ · คั่นในข้อความ (เทสเต็มเครื่องบ้าน BUGS ข้อ 500.7.3)
  วิธีวาดเส้น: [
    "วิธีที่โปรแกรมเลือกตำแหน่งเส้นเทียบตอนสอนตัวอักษรหนึ่งตัว ⏎ แบบเดียวกับหน้าต่างสอนของ Subtitle Edit",
    "สุ่มเส้น สุ่มเส้นตั้ง เส้นนอน และเส้นเอียงหลายความยาว ⏎ แล้วเก็บเส้นที่ทับตัวอักษรหรือพื้นจริง ⏎ ข้อดีค่าตั้งต้นของ Subtitle Edit ใช้ได้กับทุกฟอนต์",
    "ตามโครงตัวอักษร หาแกนกลางของตัวอักษรแล้ววางเส้นตามแกน ⏎ ข้อดีแยกตัวที่เส้นบางและคล้ายกันได้ดี ⏎ ข้อเสียตัวเล็กมากจะกลับไปใช้สุ่มเส้น",
    "ตามขอบตัวอักษร หาเส้นตรงที่ยาวที่สุด ⏎ ทั้งบนตัวอักษรและบนพื้นรอบตัว ⏎ ข้อดีเหมาะกับฟอนต์ที่มีเส้นตรงชัด ⏎ ข้อเสียตัวโค้งมากได้เส้นน้อย",
    "แนะนำสุ่มเส้น",
  ],
  เปอร์เซ็นต์ผิดสูงสุด: [
    "Binary OCR เทียบภาพตัวอักษรกับภาพในฐานทีละจุด ⏎ ค่านี้คือเปอร์เซ็นต์ของจุดที่ต่างได้มากสุดที่ยังนับเป็นตัวเดียวกัน",
    "แนะนำใช้ค่าตั้งต้นก่อน ถ้าหยุดสอนบ่อยจึงค่อยเพิ่มทีละน้อย ⏎ ตั้งสูงไปตัวที่คล้ายกันจะอ่านสลับกัน",
  ],
};
const tipCheck = async (scope, title) => {
  const sel = `${scope} .infob[data-info="${title}"]`;
  if (!(await q(`return !!document.querySelector(${JSON.stringify(sel)});`))) {
    check(`ผู้ช่วยตรวจทาน U16 มีปุ่ม ⓘ ${title}`, false);
    return;
  }
  await q(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({ block: 'center' }); return 1;`);
  await sleep(120);
  await click(sel);
  await sleep(350);
  const got = await linesOf(q, `.infotip[data-tip="${title}"]`);
  await c.key("Escape");
  await sleep(200);
  if (DUMP) {
    console.log(`TIP ${JSON.stringify(title)}: ${JSON.stringify(got)},`);
    return;
  }
  const want = TIPS[title];
  if (!want) {
    check(`ผู้ช่วยตรวจทาน U16 กล่อง ⓘ ${title} มีค่าที่คาดไว้ในตัวตรวจ`, false, JSON.stringify(got));
    return;
  }
  const bad = (got ?? []).filter((l, i) => l !== want[i]);
  check(
    `ผู้ช่วยตรวจทาน U16 กล่อง ⓘ ${title} ตัดบรรทัดตรงที่คาดทุกย่อหน้า`,
    !!got && got.length === want.length && !bad.length,
    bad.join(" | ") || `${got?.length} ย่อหน้า`,
  );
};

// เริ่มจากหน้าโหลดใหม่ ตัวเก็บงานว่าง · เก็บค่าตั้งเดิมไว้คืนตอนจบ
await q("location.reload(); return 1;").catch(() => {});
await sleep(5000);
const saved = await q(
  "return { cfg: localStorage.getItem('ms.ocrCfg'), prompt: localStorage.getItem('ms.ocrPrompt'), view: localStorage.getItem('ms.ocrView'), bg: localStorage.getItem('ms.ocrImgBg') };",
);
await q(
  "localStorage.removeItem('ms.ocrCfg'); localStorage.removeItem('ms.ocrPrompt'); localStorage.removeItem('ms.ocrImgBg'); localStorage.setItem('ms.ocrView', 'table'); location.reload(); return 1;",
).catch(() => {});
await sleep(5000);
await q(
  `await window.__TAURI_INTERNALS__.invoke('ocr_db_delete', { kind: 'nocr', name: ${JSON.stringify(DB)} }).catch(() => {}); return 1;`,
);
await nav("ซับไตเติล");
await c.ready("__subClear");
await sleep(600);
await q(`window.__subClear(); window.__subOpen(${JSON.stringify(TH)}); return 1;`);

// ---------- ปุ่มเปิดกับปุ่มเลือกงาน ----------
check(
  "ซับรูปมีปุ่ม OCR เป็นตัวหนังสือข้างปุ่มแปลงซับภาพ",
  await waitFor(
    "const a = document.querySelector('[data-imgconv-open]'), b = document.querySelector('[data-ocr-open]'); return !!(a && b && a.nextElementSibling === b);",
    30000,
  ),
);
const modes = await q(
  "return [...document.querySelectorAll('[data-sub-mode] button')].map((b) => ({ t: b.innerText.trim(), off: b.getAttribute('aria-disabled'), why: b.title }));",
);
check(
  "ปุ่มเลือกงานสามแบบ ดูซับ OCR แก้ซับกับวิดีโอ",
  modes.length === 3 && modes[0].t === "ดูซับ" && modes[1].t.includes("OCR"),
  JSON.stringify(modes.map((m) => m.t)),
);
check("แก้ซับกับวิดีโอยังกดไม่ได้พร้อมเหตุผล", modes[2]?.off === "true" && modes[2].why.includes("OCR"), modes[2]?.why);
await click("[data-ocr-open]");
check(
  "กดแล้วขึ้นหน้า OCR แทนตัวดูซับรูป 17 ภาพ",
  await waitFor(
    "return document.querySelectorAll('[data-ocr-table] tbody tr').length === 17 && !document.querySelector('[data-subviewer-inline]');",
    30000,
  ),
);
check(
  "ปุ่มเลือกงานเปลี่ยนเป็น OCR",
  await q("return document.querySelector('[data-sub-mode] button[aria-pressed=true]')?.innerText.includes('OCR');"),
);

// ---------- แถวเลือกตัวอ่าน ----------
const row =
  await q(`const r = document.querySelector('[data-ocr-engine]'); const kids = [...r.children].map((k) => k.getBoundingClientRect()).filter((b) => b.width > 0);
  let lap = 0; for (let i = 1; i < kids.length; i++) if (kids[i].left < kids[i - 1].right - 0.5) lap++;
  return { over: r.scrollWidth - r.clientWidth, lap, right: Math.max(...kids.map((b) => b.right)), box: r.getBoundingClientRect().right };`);
check(
  "แถวเลือกตัวอ่านไม่ล้นไม่ซ้อนที่หน้าต่าง 1280 × 800",
  row.over <= 0 && row.lap === 0 && row.right <= row.box + 0.5,
  JSON.stringify(row),
);
// ตัวอ่านแบบเทียบภาพมีปุ่มจัดการฐานเพิ่มในแถว ต้องไม่ล้นไม่ซ้อนทุกแบบ (ชื่อฐานที่ยาวจางท้ายในดรอปดาวน์ได้)
{
  const cfg0 = await job("return JSON.stringify(j.get().cfg);");
  for (const e of ["nocr", "binary", "own"]) {
    await job(`j.setCfg({ engine: '${e}' }); return 1;`);
    await sleep(250);
    const r2 =
      await q(`const r = document.querySelector('[data-ocr-engine]'); const kids = [...r.children].map((k) => k.getBoundingClientRect()).filter((b) => b.width > 0);
      let lap = 0; for (let i = 1; i < kids.length; i++) if (kids[i].left < kids[i - 1].right - 0.5) lap++;
      return { over: r.scrollWidth - r.clientWidth, lap, right: Math.max(...kids.map((b) => b.right)), box: r.getBoundingClientRect().right, db: !!document.querySelector('[data-ocr-db-open]') };`);
    check(
      `แถวเลือกตัวอ่าน ${e} มีปุ่มจัดการฐาน ไม่ล้นไม่ซ้อน`,
      r2.db && r2.over <= 0 && r2.lap === 0 && r2.right <= r2.box + 0.5,
      JSON.stringify(r2),
    );
  }
  await job(`j.setCfg(${cfg0}); return 1;`);
  await sleep(250);
}
const gap = await q(
  "const b = document.querySelector('.titlebar').getBoundingClientRect(), d = document.querySelector('[data-ocr-engine] > div').getBoundingClientRect(), f = document.querySelector('[data-ocr-foot]').getBoundingClientRect(); return { gap: Math.round(d.top - b.bottom), foot: Math.round(innerHeight - f.bottom) };",
);
check("ระยะใต้แถบชื่อโปรแกรมถึงแถวเลือกตัวอ่านไม่เกิน 16 จุด (แถวบนย้ายขึ้นแถบชื่อ BUGS 149)", gap.gap <= 16, `${gap.gap} จุด`);
check(
  "แถวบนของหน้าซับไตเติลอยู่ในแถบชื่อโปรแกรม",
  await q(
    "return !!document.querySelector('.titlebar [data-sub-bar] [data-sub-mode]') && !document.querySelector('.ag [data-sub-bar]');",
  ),
);
check("แถบล่างลงถึงล่างหน้าต่าง เหลือไม่เกิน 16 จุด", gap.foot <= 16, `${gap.foot} จุด`);
await c.shot(`${SHOT}/01-ก่อนอ่าน.png`);

// ---------- อ่านจริงด้วย PaddleOCR ไทย ----------
await job(
  "j.setCfg({ engine: 'paddle', paddle: { lang: 'th', size: 'small', vertical: 'auto', orientation: false }, helpers: ['own'], lang3: 'tha', dict: '' }); return 1;",
);
await click("[data-ocr-start]");
check(
  "ระหว่างอ่านมีแถบความคืบหน้ากับปุ่มหยุดชั่วคราว",
  await waitFor(
    "return !!document.querySelector('[data-ocr-prog]') && !!document.querySelector('[data-ocr-pause]');",
    8000,
  ),
);
check(
  "ระหว่างอ่านแถวเลือกตัวอ่านเปลี่ยนไม่ได้พร้อมเหตุผล",
  await q(
    "return [...document.querySelectorAll('[data-ocr-engine] .dd')].some((d) => (d.title || d.closest('[title]')?.title || '').includes('หยุดอ่านก่อน'));",
  ),
);
check(
  "อ่านครบ 17 ภาพ",
  await waitFor(
    "const g = window.__ocrJob.get(); return !g.running && g.rows.every((r) => r.state === 'done');",
    120000,
  ),
);
const sum = await q(
  "return { sum: document.querySelector('[data-ocr-sum]')?.innerText ?? '', foot: document.querySelector('[data-ocr-foot]')?.innerText ?? '', flagged: document.querySelectorAll('[data-ocr-table] tbody tr.flag').length, rs: window.__ocrJob.get().rows.filter((r) => !r.ok && r.line && (r.line.reasons.length + r.names.length)).length };",
);
check(
  "สรุปบอกอ่านครบกับจำนวนภาพที่ควรตรวจ",
  sum.sum.includes("อ่านครบ 17 ภาพแล้ว") && sum.sum.includes(`${sum.rs} ภาพที่ควรตรวจ`),
  sum.sum.replace(/\n/g, " "),
);
check("แถวที่ติดแถบเหลืองเท่าจำนวนที่ควรตรวจ", sum.flagged === sum.rs, `${sum.flagged} กับ ${sum.rs}`);
check("แถบล่างบอกเวลาที่ใช้อ่าน", /อ่าน 17 ภาพ ใช้เวลา \d+:\d\d/.test(sum.foot), sum.foot.replace(/\n/g, " "));
check("ตัวช่วยตรวจ (ตัวสอนเองฐานว่าง) อ่านไม่ตรงจึงถูกชี้ทุกภาพที่มีข้อความ", sum.rs >= 15, `${sum.rs} ภาพ`);
await c.shot(`${SHOT}/02-อ่านครบ.png`);

// ---------- แก้ข้อความ ตัวเอียง ถูกแล้ว ----------
await q("document.querySelector('[data-ocr-table] tbody tr[data-i=\"0\"]').click(); return 1;");
await sleep(400);
const t0 = await job("return j.get().rows[0].text;");
await click("[data-ocr-edit] [aria-label=ตัวเอียง]");
await sleep(300);
check("ปุ่มตัวเอียงไม่ได้เลือกครอบทั้งบรรทัดด้วย <i>", (await job("return j.get().rows[0].text;")) === `<i>${t0}</i>`);
await click("[data-ocr-edit] [aria-label=ตัวเอียง]");
await sleep(300);
check("กดซ้ำเอาแท็กออก", (await job("return j.get().rows[0].text;")) === t0);
await click("[data-ocr-text]");
await c.key("End");
await c.type(" ก");
await sleep(300);
check("พิมพ์ในช่องข้อความแล้วงานเปลี่ยนตาม", (await job("return j.get().rows[0].text;")) === `${t0} ก`);
await job(`j.setText(0, ${JSON.stringify(t0)}); return 1;`);
const before = await q("return document.querySelectorAll('[data-ocr-table] tbody tr.flag').length;");
await click("[data-ocr-ok]");
await sleep(400);
check(
  "ถูกแล้วเอาบรรทัดออกจากจุดที่ต้องตรวจ",
  (await q("return document.querySelectorAll('[data-ocr-table] tbody tr.flag').length;")) === before - 1 &&
    (await job("return j.get().rows[0].ok;")),
);
check(
  "แถวที่กดถูกแล้วขึ้นว่าตรวจแล้ว",
  (await q("return document.querySelector('[data-ocr-table] tbody tr[data-i=\"0\"]').innerText;")).includes("ตรวจแล้ว"),
);

// ---------- คัดลอกภาพ บันทึกภาพ เฉพาะซับบังคับ ----------
// คัดลอกส่ง dry ไม่แตะคลิปบอร์ดของคนที่ใช้คอม · บันทึกลงโฟลเดอร์ทดสอบแทนกล่องเลือกที่เก็บ แล้วลบตอนจบ
const IMGDIR = "D:/dev/tmp/ชั้นตรวจOCR";
rmSync(IMGDIR, { recursive: true, force: true });
mkdirSync(IMGDIR, { recursive: true });
await q(`window.__ocrImgDry = true; window.__ocrImgTarget = ${JSON.stringify(IMGDIR)}; return 1;`);
// กดถูกแล้วเลื่อนไปจุดถัดไป เลือกแถวแรกกลับมาก่อน
await q("document.querySelector('[data-ocr-table] tbody tr[data-i=\"0\"]').click(); return 1;");
await sleep(400);
await click("[data-ocr-copyimg]");
check(
  "คัดลอกภาพขึ้นผลสำเร็จ (ไม่แตะคลิปบอร์ด)",
  await waitFor(
    "const s = document.querySelector('[data-ocr-imgst]'); return s?.dataset.ocrImgst === 'ok' && s.innerText.includes('คัดลอกภาพ 1');",
    5000,
  ),
);
await click("[data-ocr-saveimg]");
await sleep(800);
await click("[data-ocr-saveimg]");
await sleep(800);
const saved1 = existsSync(`${IMGDIR}/ภาพซับ 1.png`),
  saved2 = existsSync(`${IMGDIR}/ภาพซับ 1 (2).png`);
check(
  "บันทึกภาพเป็น PNG ชื่อชนต่อท้ายเลข ไม่เขียนทับ",
  saved1 && saved2 && readFileSync(`${IMGDIR}/ภาพซับ 1.png`).subarray(1, 4).toString() === "PNG",
  `${saved1} ${saved2}`,
);
check(
  "ผลบันทึกบอกชื่อไฟล์ที่ได้",
  (await q("return document.querySelector('[data-ocr-imgst]')?.innerText ?? '';")).includes("ภาพซับ 1 (2).png"),
);
await q("delete window.__ocrImgDry; delete window.__ocrImgTarget; return 1;");
rmSync(IMGDIR, { recursive: true, force: true });
check("ซับไม่มีซับบังคับ ไม่ขึ้นสวิตช์เฉพาะซับบังคับ", await q("return !document.querySelector('[data-ocr-forced]');"));
check(
  "หัวช่องภาพในช่องแก้อยู่บรรทัดเดียว เวลาอยู่ในคำบอกตอนชี้",
  await q(
    "const h = document.querySelector('[data-ocr-edit] .ocr-editl .ocr-edhead').getBoundingClientRect().height, t = document.querySelector('[data-ocr-edtitle]'); return h <= 30 && /\\d:\\d\\d\\.\\d\\d/.test(t.title);",
  ),
);

// ---------- สีพื้นหลังของภาพซับ (BUGS ข้อ 143.2) ----------
const bg0 = await q(
  "return { v: document.documentElement.dataset.ocrImgbg, c: getComputedStyle(document.querySelector('[data-ocr-table] .ocr-line')).backgroundColor, txt: document.querySelector('[data-ocr-bg] button').innerText };",
);
check("ปุ่มสีพื้นหลังอยู่หัวคอลัมน์ภาพ ตั้งต้นพื้นเทา", bg0.v === "gray" && bg0.txt.includes("พื้นเทา"), JSON.stringify(bg0));
const bgBox = await q(
  "const b = document.querySelector('[data-ocr-bg] button').getBoundingClientRect(), th = b && document.querySelector('[data-ocr-bg]').closest('th').getBoundingClientRect(); return b.top >= th.top - 0.5 && b.bottom <= th.bottom + 0.5 && b.right <= th.right;",
);
check("ปุ่มสีพื้นหลังไม่ล้นหัวตาราง", bgBox);
for (const [name, v] of [
  ["ดำ", "dark"],
  ["ขาว", "white"],
  ["ลายตาราง", "check"],
  ["เทา", "gray"],
]) {
  await click("[data-ocr-bg] button");
  await sleep(400);
  await q(
    `const o = [...document.querySelectorAll('[role=option]')].find((b) => b.innerText.trim() === ${JSON.stringify(name)}); o?.setAttribute('data-pick-bg', ''); return 1;`,
  );
  await click("[data-pick-bg]");
  await sleep(400);
  const r = await q(
    "return { v: document.documentElement.dataset.ocrImgbg, saved: localStorage.getItem('ms.ocrImgBg'), c: getComputedStyle(document.querySelector('[data-ocr-table] .ocr-line')).background };",
  );
  check(`เลือกพื้น${name} ภาพในตารางเปลี่ยนและจำไว้`, r.v === v && r.saved === v && (v !== "dark" || r.c !== bg0.c), r.v);
  if (v === "dark") await c.shot(`${SHOT}/08-พื้นดำ.png`, "[data-ocr-table]");
}

// ---------- ค้นและแทนที่ ----------
const w0 = await job("return j.get().rows[1].text.split(/\\s/)[0];");
await click("[data-ocr-find-open]");
await waitFor("return !!document.querySelector('[data-ocr-find-dlg]');", 3000);
await click("[data-find-a]");
await c.type(w0);
await sleep(200);
const hitsTxt = await q("return document.querySelector('[data-find-status]').innerText;");
await click("[data-find-b]");
await c.type("ทดแทน");
await click("[data-find-run]");
await sleep(300);
check(
  "ค้นและแทนที่ แทนคำในบรรทัดที่เจอ บอกจำนวน",
  (await job("return j.get().rows[1].text;")).includes("ทดแทน") &&
    /เจอใน \d+ บรรทัด/.test(hitsTxt) &&
    (await q("return document.querySelector('[data-find-status]').innerText;")).startsWith("แทนที่แล้ว"),
  hitsTxt,
);
await c.key("Escape");
await sleep(300);
await job("const r = j.get().rows[1]; j.setText(1, r.line.text); return 1;");

// ---------- นำข้อความจากไฟล์ซับ (ไฟล์ต้นทางของ th.sup เวลาตรงกันทุกภาพ) ----------
await q(`window.__ocrImport = ${JSON.stringify("D:/movie-shelf/test-media/src/ocr/th.ass")}; return 1;`);
const keep = await job("return j.get().rows.map((r) => r.text);");
await job("j.get().rows.forEach((r, i) => j.setText(i, '')); return 1;");
await click("[data-ocr-import]");
await sleep(1500);
const imp = await job("return j.get().rows.map((r) => r.text);");
check(
  "นำข้อความจากไฟล์ซับใส่ทุกบรรทัดตามเวลา (ล้างข้อความก่อนนำเข้า)",
  imp.filter((t) => t).length === imp.length && !(await q("return !!document.querySelector('[data-ocr-import-err]');")),
  imp[0],
);
await job(`const k = ${JSON.stringify(keep)}; k.forEach((t, i) => j.setText(i, t)); return 1;`);
await q("delete window.__ocrImport; return 1;");

export {
  mkdirSync,
  rmSync,
  existsSync,
  readFileSync,
  join,
  execFileSync,
  connect,
  sleep,
  NOGATE,
  gate,
  TH,
  ACCA,
  SHOT,
  SHOT12,
  DB,
  c,
  q,
  results,
  check,
  waitFor,
  nav,
  click,
  job,
  DUMP,
  linesOf,
  TIPS,
  tipCheck,
  saved,
  modes,
  row,
  gap,
  sum,
  t0,
  before,
  IMGDIR,
  saved1,
  saved2,
  bg0,
  bgBox,
  w0,
  hitsTxt,
  keep,
  imp,
};
