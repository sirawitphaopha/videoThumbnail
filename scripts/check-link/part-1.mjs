// part-1 · ส่วนหนึ่งของ check-link.mjs บรรทัด 1 ถึง 326 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { basename, dirname, extname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { connect, sleep } from "../lib/cdp-client.mjs";
import { linesOf } from "../lib/lines.mjs";

const SRC = join("test-media", "สร้าง", "จับคู่");
const OUT = "docs/report-2026-11-08/จับคู่ปก";
const DIR = "D:\\dev\\tmp\\ชั้นจับคู่";
const MOV = join(DIR, "หนัง"),
  IMG = join(DIR, "รูป"),
  DL = join(DIR, "รูปดาวน์โหลด");
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const hashes = (d) =>
  Object.fromEntries(
    readdirSync(d, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => {
        const p = join(e.parentPath ?? e.path, e.name);
        return [p, sha(p)];
      }),
  );

const c = await connect();
// เอาโฟลเดอร์ทดสอบออกจากคลังก่อนลบ · คลังจำหนังตามที่อยู่ไฟล์ด้วย ไม่งั้นปกจับคู่ของรอบก่อนติดมา
const scanOut = async () => {
  await c.evaluate(`window.__TAURI_INTERNALS__.invoke("set_settings", { patch: { folders: [] } })`);
  await c.evaluate(`window.__TAURI_INTERNALS__.invoke("scan_library")`);
  for (let i = 0; i < 100; i++) {
    const l = await c.evaluate(`window.__TAURI_INTERNALS__.invoke("get_library")`);
    if (!l.scanning && l.movies.every((m) => !m.path.startsWith(MOV))) break;
    await sleep(200);
  }
};
await scanOut();
await c.evaluate(`window.__TAURI_INTERNALS__.invoke("dev_clear_parked")`);
// เริ่มจากศูนย์ · ค่าขอบเขตกับรายการโฟลเดอร์รูปจำไว้ข้ามรอบ ถ้าไม่ล้างจะไปปนกับรอบนี้
{
  const st = await c.evaluate(`window.__TAURI_INTERNALS__.invoke("link_auto", { scope: "nocover" })`);
  for (const p of [...st.reply.imageFolders, ...st.reply.loose])
    await c.evaluate(`window.__TAURI_INTERNALS__.invoke("link_remove_images", { path: ${JSON.stringify(p)} })`);
}
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
mkdirSync(OUT, { recursive: true });
cpSync(SRC, DIR, { recursive: true });
const movieHash0 = Object.fromEntries(Object.entries(hashes(MOV)).filter(([p]) => /\.(mkv|mp4)$/i.test(p)));
const imgHash0 = hashes(IMG);

const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass: !!pass });
  console.log(`${pass ? "✅" : "❌"} ${name}${detail !== "" ? " · " + detail : ""}`);
};
const q = (js) => c.evaluate(`(() => { ${js} })()`);
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const waitFor = async (js, ms = 30000) => {
  for (let t = 0; t < ms; t += 150) {
    try {
      if (await q(js)) return true;
    } catch {
      /* หน้ายังโหลด */
    }
    await sleep(150);
  }
  return false;
};
const shot = async (f, sel, h = 1000) => {
  await c.send("Emulation.setDeviceMetricsOverride", { width: 1400, height: h, deviceScaleFactor: 1, mobile: false });
  await sleep(350);
  await c.move(5, h - 5);
  await sleep(250);
  const r = await c.shot(`${OUT}/${f}`, sel, 4);
  await c.send("Emulation.clearDeviceMetricsOverride");
  await sleep(150);
  return r;
};
const nav = (label) =>
  c.evaluate(
    `[...document.querySelectorAll('.side .nav')].find(b => b.innerText.includes(${JSON.stringify(label)})).click()`,
  );
const drop = (paths, x = 400, y = 300) => c.evaluate(`window.__linkDrop(${JSON.stringify(paths)}, ${x}, ${y})`);
const rowSel = (title) =>
  `[...document.querySelectorAll('[data-link-row]')].find(r => r.querySelector('.lname b')?.textContent === ${JSON.stringify(title)})`;
const statusOf = (title) => q(`return ${rowSel(title)}?.dataset.linkStatus ?? null`);
const reasonOf = (title) => q(`return ${rowSel(title)}?.querySelector('[data-link-reason]')?.textContent ?? null`);
const clickIn = (title, sel) => c.evaluate(`${rowSel(title)}.querySelector(${JSON.stringify(sel)}).click()`);
const dropOnRow = async (title, paths) => {
  const b = await q(
    `const r = ${rowSel(title)}; r.scrollIntoView({ block: 'center' }); const b = r.getBoundingClientRect(); return { x: (b.left + 200) * devicePixelRatio, y: (b.top + b.height / 2) * devicePixelRatio };`,
  );
  await sleep(150);
  await drop(paths, b.x, b.y);
};
const stateNow = () => inv("link_state");
/** หนังจริงของพี่กันในคลังผู้ใหญ่ขึ้นหน้านี้ด้วย นับแยกไว้ ไม่เอามาปนกับชุดทดสอบ ไม่แตะ ไม่พิมพ์ชื่อ (BUGS ข้อ 818) */
const mineRows = (st) => st.rows.filter((r) => r.movie.startsWith(DIR)),
  realRows = async () => (await stateNow()).rows.filter((r) => !r.movie.startsWith(DIR)).length;
const bodyHas = (t) => q(`return document.body.innerText.includes(${JSON.stringify(t)})`);

/* ---------- เตรียม ---------- */
await inv("set_settings", { patch: { folders: [MOV], linkStores: ["beside"], posterFormat: "jpg", jpgQuality: 90 } });
await inv("scan_library");
await waitFor("return true", 500);
for (let i = 0; i < 200; i++) {
  const l = await inv("get_library");
  if (!l.scanning && l.movies.filter((m) => m.path.startsWith(MOV)).length === 14) break;
  await sleep(300);
}
const lib0 = await inv("get_library");
check("อ่านชุดทดสอบขึ้นคลัง 14 เรื่อง", lib0.movies.filter((m) => m.path.startsWith(MOV)).length === 14);
// ล้างของค้างจากรอบก่อน
const st0 = await stateNow();
for (const r of st0.rows) await inv("link_row_update", { id: r.id, patch: { skip: true } });
for (const f of [...st0.imageFolders, ...st0.loose]) await inv("link_remove_images", { path: f });
await c.evaluate("location.reload()");
await sleep(1500);
await waitFor("return [...document.querySelectorAll('.side .nav')].some((b) => b.innerText.includes('จับคู่ปก'))");
await sleep(600);

/* ---------- หน้า 1 ลากโฟลเดอร์ ---------- */
await nav("จับคู่ปก");
await waitFor("return !!document.querySelector('[data-link-page]')");
check(
  "เมนูซ้ายมีหน้าจับคู่ปก ต่อจากใส่โปสเตอร์",
  await q(
    "const n = [...document.querySelectorAll('.side .nav')].map(b => b.innerText); return n.findIndex(t => t.includes('จับคู่ปก')) === n.findIndex(t => t.includes('ใส่โปสเตอร์')) + 1",
  ),
);
await drop([IMG]);
await waitFor("return !!document.querySelector('[data-link-summary]')");
const sum = await q("return document.querySelector('[data-link-summary]').innerText");
check(
  "อ่านรูป 15 รูป จับคู่ได้แน่ 9 ไม่แน่ใจ 2 หาคู่ไม่เจอ 2",
  /15 รูป/.test(sum) && /ได้แน่ 9/.test(sum) && /ไม่แน่ใจ 2/.test(sum) && sum.includes(`ไม่เจอ ${2 + (await realRows())} `),
  sum.replace(/\n/g, " "),
);
check("โฟลเดอร์ที่เลือกขึ้นรายการ", await q(`return !!document.querySelector('[data-link-folder]')`));
check("ยังไม่มีไฟล์ใหม่ข้างหนัง ก่อนยืนยัน", !existsSync(join(MOV, "ดาวเหนือ.2023.1080p.BluRay.x265-poster.jpg")));
await shot("1-ลากโฟลเดอร์.png", "[data-link-page]");

/* ---------- หน้า 2 ตาราง ---------- */
await c.evaluate("document.querySelector('[data-link-open]').click()");
await waitFor("return !!document.querySelector('[data-link-table]')");
const tabs = await q(
  "return Object.fromEntries([...document.querySelectorAll('[data-link-tab]')].map(b => [b.dataset.linkTab, b.innerText]))",
);
check(
  "แท็บนับถูก ทั้งหมด 13 แน่ 9 ไม่แน่ใจ 2 ไม่เจอ 2",
  await (async () => {
    const x = await realRows(),
      n = (t) => +(t.match(/\d+/)?.[0] ?? -1);
    return n(tabs.all) === 13 + x && n(tabs.sure) === 9 && n(tabs.unsure) === 2 && n(tabs.none) === 2 + x;
  })(),
  JSON.stringify(tabs),
);
check("เหตุผล ชื่อกับปีตรง", (await reasonOf("ดาวเหนือ (2023)")) === "ชื่อกับปีตรง");
check("เหตุผล รูปอยู่ข้างไฟล์หนัง", (await reasonOf("ฝนสุดท้ายของฤดู (2019)")) === "รูปอยู่ข้างไฟล์หนัง");
check("เหตุผล เลข IMDb", (await reasonOf("Night Bus (2020)")) === "เลข IMDb ตรงกัน");
check(
  "แถวไม่แน่ใจมีรูปใกล้เคียง 3 รูป ชื่อคล้าย 82%",
  await q(
    `const r = ${rowSel("เมืองในหมอก (2015)")}; return r.querySelectorAll('[data-link-cand]').length === 3 && r.querySelector('[data-link-reason]').textContent.includes('82%')`,
  ),
);
// พี่กันเคาะ 10 พ.ย. 2569 รูปแนวนอนเป็นปกนอนอย่างเดียว ไม่ครอปกลางเป็นปกตั้งให้เอง
check(
  "รูปแนวนอนเป็นปกนอนอย่างเดียว ไม่ครอปเป็นปกตั้ง",
  await q(
    `const t = ${rowSel("Silent Orbit (2018)")}.textContent; return t.includes('ปกนอน') && !t.includes('ครอปเป็นปกตั้ง')`,
  ),
);
await c.evaluate(`${rowSel("ดาวเหนือ (2023)")}.scrollIntoView({ block: 'center' })`);
await waitFor(`return ${rowSel("ดาวเหนือ (2023)")}.querySelector('[data-link-chosen] img')?.naturalWidth > 0`, 20000);
check(
  "ภาพเล็กของรูปขึ้นในแถว",
  await q(`return ${rowSel("ดาวเหนือ (2023)")}.querySelector('[data-link-chosen] img')?.naturalWidth > 0`),
);
await c.evaluate(`${rowSel("ฝนสุดท้ายของฤดู (2019)")}.scrollIntoView({ block: 'center' })`);
await waitFor(
  `return ${rowSel("ฝนสุดท้ายของฤดู (2019)")}.querySelector('[data-link-chosen] img')?.naturalWidth > 0`,
  20000,
);
check(
  "ภาพเล็กของรูปข้างไฟล์หนังขึ้นด้วย",
  await q(`return ${rowSel("ฝนสุดท้ายของฤดู (2019)")}.querySelector('[data-link-chosen] img')?.naturalWidth > 0`),
);
const countText = () => q("return document.querySelector('[data-link-count]')?.innerText ?? ''");
check("ท้ายตาราง รอยืนยัน 9 ติ๊กไว้ 8 แถวที่ไม่มีปีไม่ติ๊กให้", /รอยืนยัน 9 คู่ และติ๊กไว้ 8 คู่/.test(await countText()), await countText());
check(
  "ปุ่มยืนยันทั้งหมดบอกจำนวน",
  await q("return document.querySelector('[data-link-confirm-all]').innerText === 'ยืนยันทั้งหมด 9 คู่'"),
);
check(
  "เมนูซ้ายขึ้นเลขคู่ที่รอ",
  await q(
    "return [...document.querySelectorAll('.side .nav')].find(b => b.innerText.includes('จับคู่ปก')).innerText.includes('9')",
  ),
);

// ติ๊กออก · เริ่มที่ติ๊กไว้ 8 (แถวที่ไม่มีปีไม่ติ๊กให้) เอาติ๊ก Tidal ออกเหลือ 7
// เดิมคาดว่าเหลือ 8 ตามตัวเลขรุ่นแรกที่เริ่มที่ 9 ข้อตรวจผ่านเฉพาะรอบที่อ่านก่อนเลขเปลี่ยน ผลไม่นิ่ง (เจอ 15 พ.ย. 2569)
await clickIn("Tidal (2021)", "[data-link-tick]");
await waitFor(`return /ติ๊กไว้ 7 คู่/.test(document.querySelector('[data-link-count]')?.innerText)`, 10000);
check("เอาติ๊กออก ที่ติ๊กไว้เหลือ 7 ทั้งหมดยังนับ 9", /รอยืนยัน 9 คู่ และติ๊กไว้ 7 คู่/.test(await countText()), await countText());
// รอปุ่มขึ้นตัวเลขก่อนอ่าน · บอกข้อความบนปุ่มทุกครั้ง (เดิมล้มบางรอบโดยไม่รู้ว่าปุ่มขึ้นอะไร)
const twoBtn =
  "const t = document.querySelector('[data-link-confirm-ticked]')?.innerText ?? '', a = document.querySelector('[data-link-confirm-all]')?.innerText ?? ''; return";
await waitFor(`${twoBtn} t.includes('7') && a.includes('9')`, 10000);
check("สองปุ่มนับต่างกัน", await q(`${twoBtn} t.includes('7') && a.includes('9')`), await q(`${twoBtn} t + ' | ' + a`));

// แถวไม่แน่ใจ กดเลือกรูป
await c.evaluate(`${rowSel("เมืองในหมอก (2015)")}.querySelector('[data-link-cand="เมืองหมอก.jpg"]').click()`);
await waitFor(`return !!${rowSel("เมืองในหมอก (2015)")}.querySelector('[data-link-chosen]')`);
check(
  "กดรูปใกล้เคียงแล้วถูกเลือกและติ๊ก",
  await q(
    `const r = ${rowSel("เมืองในหมอก (2015)")}; return r.querySelector('[data-link-tick]').getAttribute('aria-checked') === 'true' && r.querySelector('[data-link-confirm]').textContent === 'ยืนยัน' && r.querySelector('.lcand.sel') !== null`,
  ),
);
check("รอยืนยันเพิ่มเป็น 10 แถวไม่แน่ใจที่ยังไม่เลือกไม่นับ", /รอยืนยัน 10 คู่/.test(await countText()), await countText());

// ลากรูปจาก Explorer ลงแถว · หลายรูปแยกแนว · ไฟล์ที่ไม่ใช่รูปไม่รับ
await dropOnRow("Paper Kites (2012)", [join(DL, "ไม่ใช่รูป.txt")]);
await waitFor("return document.body.innerText.includes('ไม่ใช่รูป')");
check("ไฟล์ที่ไม่ใช่รูปไม่รับ", (await statusOf("Paper Kites (2012)")) === "none" && (await bodyHas("ไม่ใช่รูป")));
await c.evaluate("document.querySelectorAll('.toasts .x').forEach(b => b.click())");
await dropOnRow("Copper Sky (2014)", [join(DL, "copper-wide.jpg"), join(DL, "copper-tall.jpg")]);
await waitFor(`return ${rowSel("Copper Sky (2014)")}?.dataset.linkStatus === 'manual'`);
const copper = (await stateNow()).rows.find((r) => r.title === "Copper Sky (2014)");
check(
  "ลากสองรูปลงแถวเดียว แนวตั้งเป็นปกตั้ง แนวนอนเป็นปกนอน",
  copper?.tall?.name === "copper-tall.jpg" && copper?.wide?.name === "copper-wide.jpg" && !copper.derivedTall,
);
check("เหตุที่จับคู่บอก ลากจาก Explorer", (await reasonOf("Copper Sky (2014)")) === "ลากจาก Explorer");
await clickIn("Copper Sky (2014)", "[data-link-undo]");
await waitFor(`return ${rowSel("Copper Sky (2014)")}?.dataset.linkStatus === 'none'`);
check("กดย้อนกลับเป็นหาคู่ไม่เจอ", (await statusOf("Copper Sky (2014)")) === "none");
await dropOnRow("Copper Sky (2014)", [join(DL, "copper-wide.jpg"), join(DL, "copper-tall.jpg")]);
await waitFor(`return ${rowSel("Copper Sky (2014)")}?.dataset.linkStatus === 'manual'`);

// กรองแท็บ ค้นหา
await c.evaluate("document.querySelector('[data-link-tab=\"manual\"]').click()");
await sleep(200);
check("แท็บจับคู่เอง เหลือแถวเดียว", await q("return document.querySelectorAll('[data-link-row]').length === 1"));
await c.evaluate("document.querySelector('[data-link-tab=\"all\"]').click()");
await sleep(150);
await shot("2-ตารางตรวจผล.png", "[data-link-table]", 1100);

/* ---------- ยืนยันทีละเรื่อง ---------- */
const moviePoster = (stem) => join(MOV, `${stem}-poster.jpg`);
await clickIn("ดาวเหนือ (2023)", "[data-link-confirm]");
await waitFor(`return ${rowSel("ดาวเหนือ (2023)")}?.dataset.linkStatus === 'saved'`);
const dao = moviePoster("ดาวเหนือ.2023.1080p.BluRay.x265");
check("ยืนยันเรื่องเดียว ได้ไฟล์ -poster ข้างหนัง", existsSync(dao));
const m1 = (await inv("get_library")).movies.find((m) => m.path.includes("ดาวเหนือ.2023"));
check(
  "คลังจดปกจับคู่ ที่เก็บ beside เป็นของโปรแกรม",
  m1?.linked?.length === 1 && m1.linked[0].store === "beside" && m1.linked[0].owned && m1.linked[0].orient === "tall",
);
check(
  "แถวขึ้นบันทึกแล้วกับปุ่มเอาปกออก (AUDIT ข้อ 13 เดิมชื่อยกเลิก)",
  await q(
    `const r = ${rowSel("ดาวเหนือ (2023)")}; const b = r.querySelector('[data-link-unsave]'); return r.textContent.includes('บันทึกแล้ว') && !!b && b.innerText.trim() === 'เอาปกออก'`,
  ),
);
// AUDIT ข้อ 13 กดแล้วถามก่อน กดไม่เอาออก ปกยังอยู่ · กดเอาปกออกในหน้าต่างถึงเอาออก
await clickIn("ดาวเหนือ (2023)", "[data-link-unsave]");
await waitFor("return !!document.querySelector('[data-link-unsave-ok]')", 5000);
await sleep(600); // รอหน้าต่างค่อย ๆ ขึ้นจนครบ ภาพไม่ซ้อนตารางข้างหลัง
await c.shot("docs/report-2026-11-15/AUDIT-ชุดแรก/13-หน้าต่างถามเอาปกออก.png", ".dlg", 8);
const ask13 = await q(
  "return { text: document.querySelector('[data-link-unsave-text]')?.innerText ?? '', title: document.querySelector('[data-link-unsave-ok]')?.closest('.dlg')?.innerText.split('\\n')[0] ?? '' };",
);
check(
  "AUDIT 13 กดเอาปกออกแล้วขึ้นหน้าต่างถาม บอกว่าปกหายจากชั้นวางและรูปลงถังขยะ ไฟล์ยังไม่ถูกแตะ",
  existsSync(dao) &&
    (await statusOf("ดาวเหนือ (2023)")) === "saved" &&
    /หายจากชั้นวาง/.test(ask13.text) &&
    /ถังขยะ/.test(ask13.text) &&
    /ดาวเหนือ/.test(ask13.title),
  JSON.stringify(ask13),
);
const lines13 = await linesOf(q, "[data-link-unsave-text]");
check(
  "AUDIT 13 ข้อความในหน้าต่างถาม บรรทัดละความหมาย ไม่มีคำตกบรรทัด",
  JSON.stringify(lines13) ===
    JSON.stringify([
      "ปกนี้จะหายจากชั้นวาง และรูปที่โปรแกรมทำไว้จะย้ายลงถังขยะซึ่งกู้คืนได้",
      "รูปต้นฉบับกับไฟล์หนังไม่ถูกแตะ แต่ปกที่เรื่องนี้มีก่อนยืนยันจะไม่กลับมา",
    ]),
  JSON.stringify(lines13),
);
await c.evaluate("[...document.querySelectorAll('.dlg .btn')].find((b) => b.innerText.trim() === 'ไม่เอาออก').click()");
await sleep(300);
check(
  "AUDIT 13 กดไม่เอาออก หน้าต่างปิด ปกยังอยู่ แถวยังบันทึกแล้ว",
  !(await q("return !!document.querySelector('[data-link-unsave-ok]')")) &&
    existsSync(dao) &&
    (await statusOf("ดาวเหนือ (2023)")) === "saved",
);
await clickIn("ดาวเหนือ (2023)", "[data-link-unsave]");
await waitFor("return !!document.querySelector('[data-link-unsave-ok]')", 5000);
await c.evaluate("document.querySelector('[data-link-unsave-ok]').click()");
await waitFor(`return ${rowSel("ดาวเหนือ (2023)")}?.dataset.linkStatus === 'sure'`);
check(
  "AUDIT 13 เอาปกออกแล้วแถวนับว่าแตะแล้ว",
  (await inv("link_state")).rows.find((r) => r.title === "ดาวเหนือ (2023)")?.touched === true,
);
check("ยกเลิก ไฟล์ลงถังขยะ แถวกลับไปรอ", !existsSync(dao) && (await statusOf("ดาวเหนือ (2023)")) === "sure");

export {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
  createHash,
  basename,
  dirname,
  extname,
  join,
  spawnSync,
  connect,
  sleep,
  linesOf,
  SRC,
  OUT,
  DIR,
  MOV,
  IMG,
  DL,
  sha,
  hashes,
  c,
  scanOut,
  movieHash0,
  imgHash0,
  results,
  check,
  q,
  inv,
  waitFor,
  shot,
  nav,
  drop,
  rowSel,
  statusOf,
  reasonOf,
  clickIn,
  dropOnRow,
  stateNow,
  mineRows,
  realRows,
  bodyHas,
  lib0,
  st0,
  sum,
  tabs,
  countText,
  twoBtn,
  copper,
  moviePoster,
  dao,
  m1,
  ask13,
  lines13,
};
