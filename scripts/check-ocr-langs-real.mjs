// ตัวตรวจการโหลดชุดภาษา Tesseract ตามรุ่นที่เลือก ในโปรแกรมจริง (BUGS ข้อ 1528)
// เดิมจอบอกว่าโหลดรุ่น best แต่ได้รุ่นมาตรฐานทุกภาษา · ออกเน็ตไป GitHub ของ Tesseract ราว 2.5 MB ใช้ภาษาเชอโรกีที่ไฟล์เล็กที่สุด
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้วรันจากแท็บ Terminal node scripts/check-ocr-langs-real.mjs · มีภาษานี้ในเครื่องอยู่แล้วไม่รัน · จบแล้วลบไฟล์ที่โหลดมาลอง
import { existsSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const CODE = "chr",
  SIZE = { best: 2258703, fast: 374944 },
  FILE = join(process.env.LOCALAPPDATA ?? "", "com.pkh.medikammer/ocr/tessdata", `${CODE}.traineddata`),
  SUP = resolve("test-media/สร้าง/ocr/th.sup"),
  SHOTS = process.env.SHOTS;
if (existsSync(FILE)) {
  console.log(`มีชุดภาษา ${CODE} ในเครื่องอยู่แล้ว ไม่แตะของผู้ใช้ ข้าม`);
  process.exit(0);
}
const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
let pass = 0,
  fail = 0;
const check = (name, ok, note = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : ` · ${JSON.stringify(note)}`}`);
};
const until = async (js, ms = 20000) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) if (await q(js).catch(() => false)) return true;
  return false;
};
const text = (sel) => q(`return document.querySelector('${sel}')?.innerText.replace(/\\s+/g, ' ').trim() ?? '';`);
/** กางดรอปดาวน์แล้วเลือกแถวที่ขึ้นต้นด้วยคำนี้ · คืนข้อความทุกแถวที่เห็น */
async function choose(box, start, search) {
  await c.click(`${box} .dd`);
  await until("return !!document.querySelector('.menu[role=listbox] [role=option]');");
  if (search) {
    await c.click(".menu [data-ddsearch]");
    await c.type(search);
    await sleep(400);
  }
  const rows = await q(
    "return [...document.querySelectorAll('.menu[role=listbox] [role=option]')].map((o) => o.innerText.replace(/\\s+/g, ' ').trim());",
  );
  await q(
    `[...document.querySelectorAll('.menu[role=listbox] [role=option]')].find((o) => o.innerText.trim().startsWith(${JSON.stringify(start)}))?.click(); return 1;`,
  );
  await sleep(300);
  return rows;
}
const button = () =>
  q(
    "const b = document.querySelector('[data-tess-get]'); return { off: b?.getAttribute('aria-disabled') === 'true', title: b?.title };",
  );
const shot = (name) => (SHOTS ? c.shot(join(SHOTS, `${name}.png`), ".dlg") : null);
const size = () => (existsSync(FILE) ? statSync(FILE).size : 0);
/** กดโหลดแล้วรอจนแถวของภาษานี้บอกรุ่นที่ต้องได้ */
async function get(row) {
  await c.click("[data-tess-get]");
  return until(
    `return [...document.querySelectorAll('.ocr-mrow')].some((r) => r.innerText.includes(' ${CODE}') && r.innerText.includes(${JSON.stringify(row)}));`,
    60000,
  );
}

try {
  await q(
    "[...document.querySelectorAll('[data-navbar] button')].find((b) => b.querySelector('.navtxt')?.textContent.trim() === 'ซับไตเติล')?.click(); return 1;",
  );
  await c.ready("__subClear");
  await q(`window.__subClear(); window.__subOpen(${JSON.stringify(SUP)}); return 1;`);
  // ปุ่มเข้าหน้า OCR กับปุ่มยืนยันเปิดเรื่องนี้แทนเรื่องที่ค้างอยู่ กดจนถึงหน้าที่มีปุ่มตัวอ่านและชุดภาษา
  for (let n = 0; n < 3 && !(await q("return !!document.querySelector('[data-ocr-models-open]');")); n++) {
    await until("return !!document.querySelector('[data-ocr-open], [data-ocr-other-open], [data-ocr-models-open]');");
    for (const b of ["[data-ocr-other-open]", "[data-ocr-open]"])
      if (await q(`return !!document.querySelector('${b}');`)) await c.click(b);
    await until("return !!document.querySelector('[data-ocr-models-open]');", 4000);
  }
  await c.click("[data-ocr-models-open]");
  await until("return [...document.querySelectorAll('.ocr-mrow')].some((r) => r.innerText.includes(' tha'));");

  const thai = await q(
    "return [...document.querySelectorAll('.ocr-mrow')].find((r) => r.innerText.includes(' tha')).innerText;",
  );
  check("ภาษาที่แนบมาบอกว่าเป็นรุ่น best", thai.includes("แนบมา รุ่น best"), thai);
  const none = await button();
  check("ยังไม่เลือกภาษา ปุ่มโหลดกดไม่ได้และบอกเหตุผล", none.off && none.title === "เลือกภาษาก่อน", none);
  const room = await q(
    "const b = document.querySelector('[data-ocr-models-dlg]'); return b.scrollHeight - b.clientHeight;",
  );
  check("หน้าต่างไม่ต้องเลื่อน", room <= 0, room);
  const gaps = await q(
    "return [...document.querySelectorAll('.ocr-mcol')].map((col) => { const [a, b] = [...col.children].map((x) => x.getBoundingClientRect()); return Math.round(b.top - a.bottom); });",
  );
  check("การ์ดในคอลัมน์ห่างกัน 10 จุดทั้งสองข้าง ไม่มีที่ว่างค้าง", gaps.join() === "10,10", gaps);
  await shot("1-ยังไม่เลือกภาษา");

  await choose("[data-tess-lang]", "Cherokee", "cherokee");
  check("เลือกภาษาแล้ว รุ่นตั้งต้นเป็น best พร้อมขนาด", (await text("[data-tess-edition] .dd")).includes("best แม่นที่สุด 2.2 MB"));
  const rows = await choose("[data-tess-edition]", "fast");
  check(
    "มีให้เลือกสามรุ่น บอกขนาดทุกรุ่น",
    rows.length === 3 &&
      ["best แม่นที่สุด 2.2 MB", "มาตรฐาน 1.4 MB", "fast เล็กและเร็ว 0.4 MB"].every((t, i) => rows[i].startsWith(t)),
    rows,
  );
  await shot("2-เลือกรุ่น-fast");
  check(
    "เลือก fast แล้วโหลดได้ แถวบอกว่ารุ่น fast",
    await get("โหลดแล้ว รุ่น fast"),
    await text("[data-ocr-models-dlg] .stat.bad"),
  );
  check("ไฟล์ในเครื่องเป็นรุ่น fast จริง", size() === SIZE.fast, size());

  await choose("[data-tess-lang]", "Cherokee", "cherokee");
  const same = await button();
  check("รุ่นที่มีแล้ว ปุ่มโหลดกดไม่ได้และบอกเหตุผล", same.off && same.title === "มีรุ่นนี้ในเครื่องแล้ว", same);
  await choose("[data-tess-edition]", "best");
  check(
    "เปลี่ยนเป็น best โหลดทับได้ แถวบอกว่ารุ่น best",
    await get("โหลดแล้ว รุ่น best"),
    await text("[data-ocr-models-dlg] .stat.bad"),
  );
  check("ไฟล์ในเครื่องเปลี่ยนเป็นรุ่น best จริง", size() === SIZE.best, size());
  await sleep(300);
  const more = await q(
    "const b = document.querySelector('[data-ocr-models-dlg]'); return b.scrollHeight - b.clientHeight;",
  );
  check("โหลดเพิ่มหนึ่งภาษาแล้วหน้าต่างยังไม่ต้องเลื่อน", more <= 0, more);
  await shot("3-โหลดครบ");
} finally {
  await c.key("Escape");
  await sleep(300);
  await q("window.__subClear(); return 1;").catch(() => {});
  rmSync(FILE, { force: true });
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
