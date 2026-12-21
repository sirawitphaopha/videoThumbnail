// สลับดูซับรูปกับ OCR ของไฟล์เดิม ต้องไม่รู้สึกว่าโหลดใหม่ (BUGS ข้อ 263.1 346 346.1 · เขียน 12 ธ.ค. 2569)
// ตรวจทั้ง 11 จุดที่แก้ในข้อ 346.1
//   ① กลับมาหน้าดูซับ ภาพขึ้นตั้งแต่เฟรมแรก ไม่มีโครงจาง ② จำนวนภาพต่อหน้าไม่ขอสองรอบ ③ รายการเวลาไม่ขึ้นโครงจาง
//   ④ หน้าที่ดูค้างไว้กับภาพที่ขยายอยู่ยังอยู่ ⑤ ภาพจากหนังที่เป็นพื้นหลังไม่ถอดใหม่ (ต้องตั้งหนัง)
//   ⑥ ตาราง OCR วาดก่อนไม่เกิน 200 แถวแล้วครบทีหลัง ⑦ ตัวดูแถวสร้างครั้งเดียวต่อตาราง พิมพ์แก้ข้อความแล้วไม่สร้างใหม่
//   ⑧ ภาพเล็กในตาราง OCR ขึ้นทันที ⑨ รายการฐานตัวอักษร ชุดภาษา รายชื่อภาษา Paddle ไม่ถาม Rust ใหม่ ⑩ ภาพจากหนังของบรรทัดที่เลือกไม่ถอดใหม่
//   ⑪ ภาพที่จำไว้นับตามขนาด ไม่ใช่ 16 ชุด
// วิธี นับคำสั่งที่หน้าจอส่งไปฝั่ง Rust ด้วยตัวครอบ invoke ระหว่างสลับ แล้ววัดหน้าจอในเฟรมแรกหลังสลับ
// ใช้: เปิด scripts/dev-app.ps1 ก่อน · ต้องมี test-media/สร้าง/ocr/th.sup (node scripts/make-test-media.mjs) · ล้างหน้าซับไตเติลก่อนและหลัง
import { existsSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";

const TH = "D:/movie-shelf/test-media/สร้าง/ocr/th.sup";
if (!existsSync(TH)) {
  console.log(`ไม่มีไฟล์ทดสอบ ${TH} · รัน node scripts/make-test-media.mjs ก่อน`);
  process.exit(2);
}
const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const results = [];
const check = (name, ok, note = "") => {
  results.push(!!ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`);
};
const waitFor = async (js, ms = 30000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await q(js)) return true;
    await sleep(200);
  }
  return false;
};
const nav = (label) =>
  q(
    `[...document.querySelectorAll('.side .nav')].find((b) => b.querySelector('.navtxt')?.textContent.trim() === ${JSON.stringify(label)})?.click(); return 1;`,
  );
// ตัวนับอยู่ใน call ของ src/lib/api/core.ts (รุ่นทดสอบ) ตั้งค่าว่างแล้วอ่าน · เดิมครอบ __TAURI_INTERNALS__.invoke ซึ่ง Tauri ล็อกไว้ ครอบไม่ได้ นับได้ศูนย์ทุกครั้ง (BUGS ข้อ 361)
const COUNT = "window.__cmdCount = {}; return 1;";
const counts = () => q("return { ...window.__cmdCount };");
const frame = "await new Promise((r) => requestAnimationFrame(() => r(0)));";
const mode = (t) =>
  q(
    `[...document.querySelectorAll('[data-sub-mode] button')].find((b) => b.innerText.trim().includes(${JSON.stringify(t)}))?.click(); return 1;`,
  );

// จอ 2K เห็นครบ 17 ภาพในหน้าเดียว ไม่มีหน้าที่สองให้ลอง วัดที่หน้าต่างเล็กสุด
await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
try {
  await nav("ซับไตเติล");
  await c.ready("__subClear");
  await sleep(600);
  await q(`window.__subClear(); window.__subOpen(${JSON.stringify(TH)}); return 1;`);
  // หน้าซับไตเติลจำโหมดของรอบก่อน (จบรอบที่หน้า OCR) เลือกโหมดดูซับก่อนเสมอ (BUGS ข้อ 361.3 รอบสองของตัวตรวจแดงเพราะเปิดมาที่หน้า OCR)
  await waitFor("return !!document.querySelector('[data-sub-mode] button');", 30000);
  await q(
    "[...document.querySelectorAll('[data-sub-mode] button')].find((b) => b.innerText.trim() === 'ดูซับ')?.click(); return 1;",
  );
  check(
    "เปิด th.sup แล้วตัวดูซับรูปขึ้นภาพ",
    await waitFor("return document.querySelectorAll('[data-subviewer-inline] .simg img').length > 0;"),
  );
  // ④ ไปหน้าที่สองก่อน แล้วจำภาพแรกของหน้า
  // กดปุ่มหน้าถัดไปจริง (เดิมส่งลูกศรขวาที่ window ไม่เปลี่ยนหน้า ค่าก่อนสลับเป็นหน้า 1 ข้อ ④ ตรวจอะไรไม่ได้ BUGS ข้อ 361.3)
  await q("document.querySelector('[data-subviewer-inline] [data-simg-next]')?.click(); return 1;");
  await sleep(800);
  const page2 = await q(
    "return document.querySelector('[data-subviewer-inline] .simg')?.innerText.match(/\\d+/)?.[0] ?? '';",
  );
  // ครั้งแรกที่เปิด OCR โหลดตามปกติ
  await mode("OCR");
  check(
    "เปิดหน้า OCR ครั้งแรกขึ้นตาราง 17 แถว",
    await waitFor("return document.querySelectorAll('[data-ocr-table] tbody tr').length === 17;"),
  );
  await waitFor("return document.querySelectorAll('[data-ocr-table] tbody img').length >= 17;", 15000);

  // ---------- กลับหน้าดูซับ ----------
  await q(COUNT);
  const back =
    await q(`${"[...document.querySelectorAll('[data-sub-mode] button')].find((b) => b.innerText.trim() === 'ดูซับ')?.click();"} ${frame} ${frame}
    const v = document.querySelector('[data-subviewer-inline]');
    return { imgs: v?.querySelectorAll('.simg img').length ?? 0, skel: v?.querySelectorAll('.skel').length ?? -1, first: v?.querySelector('.simg')?.innerText.match(/\\d+/)?.[0] ?? '' };`);
  await sleep(800);
  const c1 = await counts();
  check(
    "① กลับหน้าดูซับ ภาพขึ้นตั้งแต่เฟรมที่สอง ไม่มีโครงจางทั้งตารางภาพและรายการเวลา (③)",
    back.imgs > 0 && back.skel === 0,
    JSON.stringify(back),
  );
  check(
    "② ③ ⑪ กลับหน้าดูซับไม่ส่ง sub_images กับ sub_image_times ไปฝั่ง Rust",
    !c1.sub_images && !c1.sub_image_times,
    JSON.stringify(c1),
  );
  check("④ กลับมาแล้วยังอยู่หน้าที่ดูค้างไว้ ไม่ย้อนหน้าแรก", back.first === page2 && page2 !== "1", `${back.first} ${page2}`);
  const fit = await q("return window.__simgKeep?.();");
  check("② จำจำนวนภาพต่อหน้าที่วัดได้ ไม่ใช่ 40", fit && fit.fit.per !== 40 && fit.fit.per > 0, JSON.stringify(fit));

  // ---------- ไปหน้า OCR อีกรอบ ----------
  await q(COUNT);
  const ocr =
    await q(`[...document.querySelectorAll('[data-sub-mode] button')].find((b) => b.innerText.trim().includes('OCR'))?.click(); ${frame} ${frame}
    return { rows: document.querySelectorAll('[data-ocr-table] tbody tr').length, img: document.querySelectorAll('[data-ocr-table] tbody img').length, skel: document.querySelectorAll('[data-ocr-table] .skel').length, shown: window.__ocrRowsShown };`);
  await sleep(1000);
  const c2 = await counts();
  check(
    "⑧ กลับหน้า OCR ภาพเล็กขึ้นตั้งแต่เฟรมที่สอง ไม่มีโครงจาง",
    ocr.rows === 17 && ocr.img >= 17 && ocr.skel === 0,
    JSON.stringify(ocr),
  );
  check("⑧ ⑪ กลับหน้า OCR ไม่ส่ง sub_images ไปฝั่ง Rust", !c2.sub_images, JSON.stringify(c2));
  check(
    "⑨ ไม่ถามรายการฐานตัวอักษร ชุดภาษา Tesseract รายชื่อภาษา Paddle ใหม่",
    !c2.ocr_dbs && !c2.ocr_tess_langs && !c2.ocr_paddle_langs,
    JSON.stringify(c2),
  );
  check("⑥ ตารางไม่เกิน 200 แถววาดครบทุกแถว", ocr.shown === 17, `${ocr.shown}`);

  // ⑦ พิมพ์ในช่องแก้ข้อความ ตัวดูแถวไม่ถูกสร้างใหม่
  const io0 = await q("return window.__ocrIoMade ?? 0;");
  await q(
    `const ta = document.querySelector('[data-ocr-page] textarea'); if (ta) { const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; for (const ch of ['ท','ด','ส','อ','บ']) { set.call(ta, ta.value + ch); ta.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 30)); } } return 1;`,
  );
  const io1 = await q("return window.__ocrIoMade ?? 0;");
  check("⑦ พิมพ์ห้าตัวในช่องแก้ข้อความ ตัวดูแถวของตารางไม่ถูกสร้างใหม่", io1 === io0, `${io0} → ${io1}`);
  // คืนข้อความเดิม (ลบห้าตัวที่พิมพ์)
  await q(
    `const ta = document.querySelector('[data-ocr-page] textarea'); if (ta) { const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(ta, ta.value.slice(0, -5)); ta.dispatchEvent(new Event('input', { bubbles: true })); } return 1;`,
  );

  const memo = await q("return window.__subMemo?.();");
  check("⑪ ที่จำภาพนับขนาด มีข้อมูลจำอยู่", memo && memo.bytes > 0, JSON.stringify(memo));
  // ⑤ กับ ⑩ ต้องมีหนังคู่กับซับ th.sup ไม่มีหนัง ข้ามและบอกไว้
  console.log("ℹ️ ⑤ ⑩ ภาพจากหนัง ต้องเปิดซับในหนัง ไฟล์ทดสอบนี้ไม่มีหนังคู่ ตรวจด้วยมือหรือเพิ่มไฟล์ทดสอบ");
} finally {
  await q("delete window.__cmdCount; window.__subClear?.(); return 1;").catch(() => null);
}
const pass = results.filter(Boolean).length;
console.log(`\nผ่าน ${pass} จาก ${results.length} ข้อ`);
process.exit(pass === results.length ? 0 : 1);
