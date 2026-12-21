// ตัวตรวจระบบจับคู่รูปปก (แผนจับคู่รูปปก · มอคอัป docs/mockups/poster-link.html)
// ลอกชุดทดสอบไปไว้ D:\dev\tmp\ชั้นจับคู่ ไม่แตะของจริง · ยืนยันจริง เขียนไฟล์จริงในโฟลเดอร์นั้น เช็กด้วยไฟล์บนดิสก์
// ไม่กดปุ่มเลือกไฟล์เลือกโฟลเดอร์ (หน้าต่างเลือกไฟล์จะเด้งขึ้นจอ) · ลากจาก Explorer จำลองด้วย window.__linkDrop ลากจริงพี่กันต้องลองเอง
// ใช้: node scripts/check-link.mjs  (โปรแกรมเปิดผ่าน scripts/dev-app.ps1)
// แบ่งเป็นส่วนในโฟลเดอร์ check-link/ (BUGS ข้อ 936) part-1 · part-2 · part-3 · part-4 · part-5
import {
  DIR,
  IMG,
  MOV,
  c,
  check,
  cpSync,
  drop,
  existsSync,
  inv,
  join,
  nav,
  q,
  readdirSync,
  renameSync,
  results,
  rmSync,
  rowSel,
  shot,
  sleep,
  statSync,
  stateNow,
  waitFor,
  writeFileSync,
} from "./check-link/part-1.mjs";
import { lib, mvOf } from "./check-link/part-3.mjs";
import { scanNow } from "./check-link/part-5.mjs";
import { tidalFile } from "./check-link/part-4.mjs";

// ข้อ 29 ลากเหนือแถว
const hoverOn = async (title, paths) => {
  const b = await q(
    `const r = ${rowSel(title)}; r.scrollIntoView({ block: 'center' }); const b = r.getBoundingClientRect(); return { x: (b.left + 200) * devicePixelRatio, y: (b.top + b.height / 2) * devicePixelRatio };`,
  );
  await sleep(120);
  await c.evaluate(`window.__linkHover(${JSON.stringify(paths)}, ${b.x}, ${b.y})`);
  await sleep(150);
};
await hoverOn("ดาวเหนือ (2023)", [join(IMG, "tidal_alt.jpg")]);
check(
  "ลากรูปเหนือแถว ขึ้นกรอบปล่อยเมาส์พร้อมชื่อรูป",
  await q(
    `const r = ${rowSel("ดาวเหนือ (2023)")}; return r.classList.contains('over') && r.querySelector('[data-link-over]').textContent.includes('tidal_alt.jpg')`,
  ),
);
await hoverOn("ดาวเหนือ (2023)", [join(IMG, "notes.txt")]);
check(
  "ลากไฟล์ที่ไม่ใช่รูปเหนือแถว ขึ้นแดงว่าไม่รับ",
  await q(
    `const r = ${rowSel("ดาวเหนือ (2023)")}; return r.classList.contains('bad') && r.querySelector('[data-link-over]').textContent.includes('ไม่รับ')`,
  ),
);
await c.evaluate("window.__linkHover([], -5, -5)");
await sleep(120);
check("ลากออกนอกแถว กรอบหาย", await q("return !document.querySelector('.lkrow.over')"));
// ข้อ 1 ทาง ก รวมเสียงเข้าไฟล์ ได้ไฟล์ใหม่ชื่อเดิม เลขประจำไฟล์เปลี่ยน · ปกเดิมต้องอยู่
const tidalMkv = join(MOV, "Tidal.2021.1080p.mkv");
const tBefore = await mvOf("Tidal.2021");
cpSync(tidalMkv, tidalMkv + ".ใหม่");
rmSync(tidalMkv);
renameSync(tidalMkv + ".ใหม่", tidalMkv);
await scanNow();
const tAfter = await mvOf("Tidal.2021");
check(
  "ไฟล์ใหม่ชื่อเดิม เลขประจำไฟล์เปลี่ยน ปกจับคู่ยังอยู่ ภาพเล็กไม่โดนลบ",
  tAfter.id !== tBefore.id && tAfter.linked.length === 1 && existsSync(tAfter.linked[0].thumb) && existsSync(tidalFile),
  `เลข ${tBefore.id} เป็น ${tAfter.id}`,
);
// ข้อ 1 ทาง ข MP4 รวมเป็น MKV ชื่อเดิมคนละนามสกุล · ปกตามเรื่องใหม่
const cs4 = join(MOV, "Copper.Sky.2014.mp4"),
  csLinked = (await mvOf("Copper.Sky")).linked.length;
cpSync(cs4, join(MOV, "Copper.Sky.2014.mkv"));
rmSync(cs4);
await scanNow();
const csNew = await mvOf("Copper.Sky");
check(
  "MP4 กลายเป็น MKV ชื่อเดิม ปกจับคู่ตามเรื่องใหม่ครบทุกช่อง",
  csNew.ext === "mkv" &&
    csNew.linked.length === csLinked &&
    csLinked > 0 &&
    csNew.linked.every((x) => existsSync(x.thumb)),
  `${csLinked} ช่อง`,
);
// ข้อ 3 เอาโฟลเดอร์ออกจากชั้นแล้วใส่กลับ · ปกกลับมาเอง ไม่มีอะไรถูกลบ
const coverList = async () =>
  JSON.stringify(
    (await lib())
      .filter((m) => m.linked?.length)
      .map((m) => [m.path.toLowerCase(), m.linked.length])
      .sort(),
  );
const coversBefore = await coverList();
const thumbsBefore = (await lib()).flatMap((m) => (m.linked ?? []).map((x) => x.thumb));
await inv("set_settings", { patch: { folders: [] } });
await scanNow();
check(
  "เอาโฟลเดอร์ออก หนังหายจากชั้น ภาพเล็กปกจับคู่ยังอยู่",
  (await lib()).every((m) => !m.path.startsWith(DIR)) && thumbsBefore.every((t) => existsSync(t)),
  `${thumbsBefore.length} ภาพ`,
);
await inv("set_settings", { patch: { folders: [MOV] } });
await scanNow();
const coversAfter = await coverList();
check(
  "ใส่โฟลเดอร์กลับ ปกจับคู่กลับมาครบทุกเรื่อง",
  coversAfter === coversBefore && coversBefore.length > 2,
  `${JSON.parse(coversAfter).length} เรื่อง`,
);

// AUDIT 12 พ.ย. 2569 ข้อ 10 จับคู่อัตโนมัติถือตัวกันงานตลอดงาน · ระหว่างนั้นแก้แถวหรือเริ่มจับคู่ซ้อนไม่ได้ บอกว่ารอให้เสร็จ
// เดิมเช็กว่างแค่ตอนเริ่ม ทั้งสามคำสั่งสำเร็จ แล้วรายการตอนเริ่มเขียนทับสิ่งที่แก้ระหว่างกลาง
{
  await nav("จับคู่ปก");
  await waitFor("return !!document.querySelector('[data-link-table], [data-link-page]')");
  const st10 = await stateNow();
  const r10 = st10.rows.find((r) => r.status !== "saved" && (r.tall || r.wide)) ?? st10.rows[0];
  let got10 = null;
  // ชุดรูปทดสอบเล็ก งานจับคู่บางรอบจบก่อนคำสั่งที่ตามไปถึง ลองซ้ำได้ห้ารอบ ไม่เว้นเวลา (พลาดหนึ่งรอบ 15 พ.ย. 2569)
  for (let i = 0; i < 5 && r10; i++) {
    got10 = await c.evaluate(
      `(async () => { const I = window.__TAURI_INTERNALS__.invoke; const a = I('link_auto', { scope: ${JSON.stringify(st10.scope)} }); const u = I('link_row_update', { id: ${JSON.stringify(r10.id)}, patch: { ticked: ${!!r10.ticked} } }); const b = I('link_auto', { scope: ${JSON.stringify(st10.scope)} }); const s = await Promise.allSettled([a, u, b]); return s.map((x) => x.status + ':' + String(x.reason ?? '')); })()`,
    );
    if (!got10[0].startsWith("fulfilled") || got10[1].includes("กำลังอ่านรูป")) break;
  }
  check(
    "AUDIT ข้อ 10 ระหว่างจับคู่อัตโนมัติ แก้แถวกับเริ่มจับคู่ซ้อนไม่ได้ ขึ้นว่ากำลังอ่านรูปรอให้เสร็จ",
    !!got10 &&
      got10[0].startsWith("fulfilled") &&
      got10[1].startsWith("rejected") &&
      got10[1].includes("กำลังอ่านรูป") &&
      got10[2].startsWith("rejected"),
    JSON.stringify(got10),
  );
  // หน้าจอระหว่างอ่าน ตารางบอกว่ากำลังอ่าน ปุ่มยืนยันกดไม่ได้พร้อมเหตุผล ปุ่มในแถวบอกเหตุผล
  await c.evaluate("window.__linkReading(true)");
  await sleep(250);
  const t10 = await q(
    `const f = document.querySelector('[data-link-foot]'), all = document.querySelector('[data-link-confirm-all]'), brd = document.querySelector('[data-link-goboard]'), ok = document.querySelector('[data-link-row] .btn-wait[title], [data-link-row] [aria-disabled][title]'); return { text: document.querySelector('[data-link-reading-table]')?.innerText ?? '', h: Math.round(f.getBoundingClientRect().height), dis: all?.getAttribute('aria-disabled'), why: all?.title ?? '', board: brd?.getAttribute('aria-disabled'), row: ok?.title ?? '' }`,
  );
  await shot("../../report-2026-11-15/AUDIT-กลุ่ม2/10-ตารางระหว่างอ่านรูป.png", "[data-link-foot]", 900).catch(() => {});
  await c.evaluate("window.__linkReading(false)");
  await sleep(250);
  const h10 = await q("return Math.round(document.querySelector('[data-link-foot]').getBoundingClientRect().height)");
  check(
    "AUDIT ข้อ 10 ตารางระหว่างอ่านรูป แถบล่างบอกกำลังอ่าน ปุ่มยืนยันทั้งหมดกดไม่ได้พร้อมเหตุผล ปุ่มในแถวบอกเหตุผล แถบล่างสูงเท่าเดิม",
    t10.text.includes("กำลังอ่านรูปเพื่อจับคู่") &&
      t10.dis === "true" &&
      t10.board === "true" &&
      t10.why.includes("กำลังอ่านรูป") &&
      t10.row.includes("กำลังอ่านรูป") &&
      t10.h === h10,
    JSON.stringify({ ...t10, h10 }),
  );
  // ข้อ 12 ในตาราง วางรูปนอกแถว ไม่เพิ่มเป็นแหล่งรูป ไม่จับคู่ใหม่ ขึ้นแถบบอกให้วางบนแถว
  const before12 = await stateNow();
  const loose12 = readdirSync(IMG).find((f) => /\.(jpe?g|png)$/i.test(f));
  await drop([join(IMG, loose12)], 5, 5);
  await sleep(800);
  const after12 = await stateNow();
  const toast12 = await q("return [...document.querySelectorAll('.toast')].map((t) => t.innerText).join(' | ')");
  check(
    "AUDIT ข้อ 12 ในตารางวางรูปนอกแถว ไม่เพิ่มแหล่งรูปและไม่จับคู่ใหม่ ขึ้นแถบบอกให้วางบนแถวของเรื่องที่ต้องการ",
    JSON.stringify(after12.loose) === JSON.stringify(before12.loose) &&
      JSON.stringify(after12.imageFolders) === JSON.stringify(before12.imageFolders) &&
      toast12.includes("วางรูปบนแถวของเรื่องที่ต้องการ"),
    toast12,
  );
  await shot("../../report-2026-11-15/AUDIT-กลุ่ม2/12-วางนอกแถว.png", ".toast", 900).catch(() => {});
  // ไฟล์ที่ไม่ใช่รูปวางนอกแถว ขึ้นแถบบอกว่าไม่ใช่รูปในตาราง ไม่ไปค้างที่หน้าแรก
  const txt12 = join(DIR, "ไม่ใช่รูป.txt");
  writeFileSync(txt12, "x");
  await drop([txt12], 5, 5);
  await sleep(500);
  const toast12b = await q("return [...document.querySelectorAll('.toast')].map((t) => t.innerText).join(' | ')");
  check(
    "AUDIT ข้อ 12 ในตารางวางไฟล์ที่ไม่ใช่รูป ขึ้นแถบบอกว่าไม่ใช่รูปในตาราง",
    toast12b.includes("ไฟล์ที่ลากมาไม่ใช่รูป") && JSON.stringify((await stateNow()).loose) === JSON.stringify(before12.loose),
    toast12b,
  );
  // แถบผลการลากวางแทนแถบเดิม ไม่ซ้อนกันหลายแถบ (พี่กันทัก 15 พ.ย. 2569 "มันจะค้างไปถึงไหน")
  check("แถบผลการลากวางแถบใหม่แทนแถบเดิม ไม่ซ้อนกัน", !toast12b.includes("วางรูปบนแถวของเรื่องที่ต้องการ"), toast12b);
  rmSync(txt12, { force: true });
  // หน้าแรกระหว่างอ่าน ช่องวางกับปุ่มเลือกโฟลเดอร์ไม่รับ บอกเหตุผล
  await c.evaluate("document.querySelector('[data-link-addmore]')?.click()");
  await waitFor("return !!document.querySelector('[data-link-drop]')", 5000);
  await c.evaluate("window.__linkReading(true)");
  await sleep(250);
  const s10 = await q(
    `const d = document.querySelector('[data-link-drop]'), p = document.querySelector('[data-link-pick]'); return { cls: d.className, dis: d.getAttribute('aria-disabled'), text: d.innerText, pick: p.getAttribute('aria-disabled'), why: p.title }`,
  );
  const srcBefore = JSON.stringify((await stateNow()).imageFolders);
  await drop([IMG], 400, 300);
  await sleep(500);
  const srcAfter = JSON.stringify((await stateNow()).imageFolders);
  const toast10 = await q("return [...document.querySelectorAll('.toast')].map((t) => t.innerText).join(' | ')");
  await shot("../../report-2026-11-15/AUDIT-กลุ่ม2/10-หน้าแรกระหว่างอ่านรูป.png", "[data-link-drop]", 900).catch(() => {});
  await c.evaluate("window.__linkReading(false)");
  await sleep(200);
  check(
    "AUDIT ข้อ 10 หน้าแรกระหว่างอ่านรูป ช่องวางกับปุ่มเลือกโฟลเดอร์กดไม่ได้บอกเหตุผล ลากมาวางไม่เพิ่มรูป",
    s10.cls.includes("wait") &&
      s10.dis === "true" &&
      s10.text.includes("กำลังอ่านรูปเพื่อจับคู่") &&
      s10.pick === "true" &&
      s10.why.includes("กำลังอ่านรูป") &&
      srcAfter === srcBefore &&
      toast10.includes("กำลังอ่านรูปเพื่อจับคู่"),
    JSON.stringify({ ...s10, toast10 }),
  );
  // แถบผลการลากวางหายเองใน 6 วินาที ไม่ค้างในหน้าต่าง
  await sleep(6500);
  const left10 = await q("return [...document.querySelectorAll('.toast')].map((t) => t.innerText).join(' | ')");
  check("แถบผลการลากวางหายเองใน 6 วินาที ไม่ค้าง", !/กำลังอ่านรูปเพื่อจับคู่อยู่|ไฟล์ที่ลากมาไม่ใช่รูป|วางรูปบนแถว/.test(left10), left10);
  await q("document.querySelectorAll('.toast .x').forEach((b) => b.click()); return 1");
  await c.evaluate("document.querySelector('[data-link-open]')?.click()");
}

const pass = results.filter((r) => r.pass).length;
console.log(`\nผ่าน ${pass} จาก ${results.length} ข้อ`);
c.close();
if (pass !== results.length) process.exitCode = 1;
void statSync;
