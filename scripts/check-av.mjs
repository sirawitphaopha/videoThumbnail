// เทสหน้าเสียงและซับ (แผนเสียงและซับ ขั้น 2) ในหน้าต่างโปรแกรมจริง ผ่านพอร์ตดีบัก · ถ่ายภาพทุกสถานะลงโฟลเดอร์รายงาน
// ลากไฟล์จำลองด้วยตัวรับไฟล์ของหน้า (window.__avDrop มีเฉพาะตอนทดสอบ) · ไฟล์หนังเป็นสำเนาในโฟลเดอร์ทดสอบ ไม่แตะ test-media
// ใช้: node scripts/check-av.mjs  (โปรแกรมเปิดผ่าน scripts/dev-app.ps1 แบบอยู่หลังสุด)
// แบ่งเป็นส่วนในโฟลเดอร์ check-av/ (BUGS ข้อ 936) part-1 · part-2 · part-3 · part-4
import {
  AV,
  DIR,
  OUT,
  c,
  check,
  copyFileSync,
  drop,
  join,
  q,
  results,
  shot,
  sleep,
  tpBefore,
  utimesSync,
  waitFor,
  writeFileSync,
} from "./check-av/part-1.mjs";
import { clickTextAny, closeDlg, findRow } from "./check-av/part-2.mjs";
import "./check-av/part-4.mjs";

// ---------- ตัวดูซับรูป (ขั้น 6) · หนังที่มีซับ PGS กับ VobSub (สำเนาในโฟลเดอร์ทดสอบ) ----------
copyFileSync(join(AV, "ซับรูป (2024).mkv"), join(DIR, "ซับรูป (2024).mkv"));
// ตัวเก็บภาพซับรูปจำผลด้วยที่อยู่ ขนาด และเวลาแก้ไฟล์ (subtitle/subs/picture.rs cache_key) Windows คงเวลาแก้ไฟล์เดิมของสำเนา
// รอบที่สองจึงได้ผลที่จำไว้ ไม่มีความคืบหน้า แถบค้าง 0% ตั้งเวลาแก้ไฟล์เป็นตอนนี้ให้ถอดใหม่ทุกรอบ (BUGS ข้อ 156)
{
  const now = new Date();
  utimesSync(join(DIR, "ซับรูป (2024).mkv"), now, now);
}
await c.evaluate(`[...document.querySelectorAll('.side .nav')].find(b => b.innerText.includes('เสียงและซับ')).click()`);
await sleep(400);
await clickTextAny(".avfoot button", "ล้างทั้งหมด").catch(() => {});
await sleep(300);
await drop([join(DIR, "ซับรูป (2024).mkv")]);
await waitFor(`return !!${findRow("PGS")}`, 20000);
await c.evaluate(`${findRow("PGS")}.querySelector('[data-subview]').click()`);
await waitFor(
  "return !!document.querySelector('[data-subimgs]') || !!document.querySelector('[data-subviewer] .stat.bad')",
  60000,
);
const pgs = await q(
  "return (document.querySelector('[data-simg-count]')?.innerText ?? '') + ' · ' + document.querySelectorAll('[data-simg] img').length + ' · ' + (document.querySelector('[data-simg] .t')?.innerText.replace(/\\s+/g, ' ') ?? '')",
);
check(
  "ซับรูป PGS ถอดเป็นภาพ 1 ภาพ ขึ้นที่ 0:01.0",
  pgs.startsWith("ภาพที่ 1–1 จาก 1") && pgs.includes("· 1 ·") && pgs.includes("0:01.0"),
  pgs,
);
await closeDlg();
// แถบความคืบหน้าตอนถอดครั้งแรก (BUGS ข้อ 144) · ค้างหน้ากำลังอ่านด้วย __simgHold ไว้วัด แล้วปล่อยเปิดใหม่
// สำเนาในโฟลเดอร์ทดสอบเป็นไฟล์ใหม่ทุกรอบ ผลถอดเดิมไม่มี จึงได้เปอร์เซ็นต์จริงจากตัวอ่าน VobSub
await c.evaluate("window.__simgProg = []; window.__simgHold = true");
await c.evaluate(`${findRow("VobSub")}.querySelector('[data-subview]').click()`);
await waitFor("return (window.__simgProg || []).includes(100)", 60000);
const progLay = await q(`const r = document.querySelector('[data-simg-progress]'); if (!r) return 'ไม่มีแถบ';
  const b = r.getBoundingClientRect(); const kids = [...r.children].map(k => k.getBoundingClientRect());
  const over = kids.some(k => k.right > b.right + 0.5 || k.left < b.left - 0.5) || kids.some((k, i) => i && k.left < kids[i - 1].right - 0.5);
  return JSON.stringify({ h: Math.round(b.height), over, text: r.innerText.replace(/\\s+/g, ' '), seq: window.__simgProg })`);
const pl = (() => {
  try {
    return JSON.parse(progLay);
  } catch {
    return null;
  }
})();
check(
  "ระหว่างถอดซับรูปครั้งแรกขึ้นแถบความคืบหน้า เปอร์เซ็นต์ไม่ถอยหลังและจบที่ 100 ชิ้นในแถบไม่ซ้อนไม่ล้น",
  !!pl &&
    pl.h >= 20 &&
    pl.h <= 34 &&
    !pl.over &&
    /กำลังเก็บภาพซับ 100% .*ใช้ไป \d+:\d\d/.test(pl.text) &&
    pl.seq.every((v, i) => !i || v >= pl.seq[i - 1]),
  progLay,
);
// ช่วงเก็บภาพนับเป็น 85–100% มีความคืบหน้าของตัวเอง ไม่ค้าง 100% ระหว่างยังเขียนภาพ (BUGS ข้อ 151) · ช่วงอ่านจบไม่เกิน 85
check("ข้อ 151 ช่วงอ่านจบที่ 85% แล้วช่วงเก็บภาพนับต่อจนถึง 100", !!pl && pl.seq.includes(85) && pl.seq.at(-1) === 100, progLay);
await shot("ดูซับรูป-แถบความคืบหน้า.png", "[data-subviewer]").catch(() => {});
await c.evaluate("window.__simgHold = false");
await closeDlg();
await c.evaluate(`${findRow("VobSub")}.querySelector('[data-subview]').click()`);
await waitFor(
  "return !!document.querySelector('[data-subimgs]') || !!document.querySelector('[data-subviewer] .stat.bad')",
  60000,
);
const vob = await q(
  "return (document.querySelector('[data-simg-count]')?.innerText ?? '') + ' · ' + document.querySelectorAll('[data-simg] img').length",
);
const imgOk = await waitFor(
  "return [...document.querySelectorAll('[data-simg] img')].every(i => i.complete && i.naturalWidth > 0)",
  8000,
);
// ภาพต่อหน้าคิดจากความสูงกรอบ เป็นแถวละ 3 ภาพ (BUGS ข้อ 141 "เว้นที่ไว้ข้างล่างทำไมเยอะเเยะ") · จำนวนขึ้นกับความสูงหน้าต่างของตัวตรวจ
const per = Number((vob.match(/^ภาพที่ 1–(\d+) จาก 42/) ?? [])[1] ?? 0);
check(
  "ซับรูป VobSub ถอดเป็นภาพ 42 ภาพ ภาพต่อหน้าเต็มแถวละ 3 อย่างน้อย 9 ภาพ รูปขึ้นครบ",
  per >= 9 && per % 3 === 0 && vob.endsWith(`· ${per}`) && imgOk,
  vob,
);
await waitFor("return document.querySelectorAll('[data-simg-at]').length === 42", 15000);
const lay =
  await q(`const d = document.querySelector('.dlg'); const f = document.querySelector('.simgfit').getBoundingClientRect(); const g = document.querySelector('[data-subimgs]').getBoundingClientRect();
  return JSON.stringify({ scroll: d.scrollHeight - d.clientHeight, gap: Math.round(f.bottom - g.bottom), list: document.querySelectorAll('[data-simg-at]').length, on: document.querySelectorAll('.simglist-row.on').length,
    close: !!document.querySelector('[role=dialog] .simgbar [data-sv-close]'), acts: !!document.querySelector('[role=dialog] .acts'), tall: Math.round(d.getBoundingClientRect().height), vh: innerHeight })`);
const L = JSON.parse(lay);
check(
  "ตัวดูซับรูปไม่ต้องเลื่อนหน้าต่าง ตารางเต็มกรอบเหลือไม่เกิน 10 จุด ไม่ล้น หน้าต่างสูงเต็มจอเว้นขอบ 24 จุด",
  L.scroll === 0 && L.gap >= 0 && L.gap <= 10 && L.tall === L.vh - 48,
  lay,
);
check(
  "รายการเวลาซ้ายครบ 42 ภาพ ไฮไลต์แถวของหน้านี้เท่าภาพต่อหน้า ปุ่มปิดต่อท้ายปุ่มหน้าถัดไป ไม่มีแถบปุ่มท้ายอีกชั้น",
  L.list === 42 && L.on === per && L.close && !L.acts,
  lay,
);
await shot("19-ดูซับรูป.png", "[role=dialog]", 8);
await c.evaluate("document.querySelector('[data-simg-next]').click()");
const nextOk = await waitFor(
  `return document.querySelector('[data-simg-count]')?.innerText.startsWith('ภาพที่ ${per + 1}–${Math.min(42, per * 2)}') && document.querySelector('[data-simg] img')?.alt === 'ซับภาพ ${per + 1}'`,
  15000,
);
check(
  `หน้าถัดไปได้ภาพ ${per + 1}–${Math.min(42, per * 2)}`,
  nextOk,
  await q("return document.querySelector('[data-simg-count]')?.innerText"),
);
// กดเวลาในรายการ ไปหน้าที่มีภาพนั้น และกรอบภาพนั้นขึ้นสี
await c.evaluate("document.querySelector('[data-simg-at=\"40\"]').click()");
const p40 = Math.floor(39 / per) * per;
const jump = await waitFor(
  `return document.querySelector('[data-simg-count]')?.innerText.startsWith('ภาพที่ ${p40 + 1}–${Math.min(42, p40 + per)}') && document.querySelector('.simg.pick img')?.alt === 'ซับภาพ 40'`,
  15000,
);
check(
  `กดเวลาภาพ 40 ในรายการ ไปหน้าภาพ ${p40 + 1}–${Math.min(42, p40 + per)} กรอบภาพ 40 ขึ้นสี`,
  jump,
  await q(
    "return document.querySelector('[data-simg-count]')?.innerText + ' · ' + document.querySelector('.simg.pick img')?.alt",
  ),
);
await c.evaluate("document.querySelector('.simg.pick').click()");
await sleep(300);
const big = await q(
  "const b = document.querySelector('[data-bigsub]'); if (!b) return ''; const r = b.getBoundingClientRect(); const f = b.parentElement.getBoundingClientRect(); const d = document.querySelector('.dlg'); return Math.round(r.width) + 'x' + Math.round(r.height) + ' · ' + (r.bottom <= f.bottom + 1 && r.right <= f.right + 1) + ' · ' + (d.scrollHeight - d.clientHeight) + ' · ' + document.querySelector('.simgbar .small').innerText",
);
check(
  "กดภาพดูเต็ม วางตรงตำแหน่งจริงบนจอ 720 × 480 ภาพพอดีกรอบ หน้าต่างไม่เลื่อน",
  big.includes("ภาพที่ 40") &&
    big.includes("720 × 480") &&
    big.includes("· true · 0 ·") &&
    Math.abs(Number(big.split("x")[0]) / Number(big.split("x")[1].split(" ")[0]) - 1.5) < 0.05,
  big,
);
// ภาพก่อนกับภาพถัดไปตอนดูภาพเต็ม ลูกศรซ้ายบนแป้น และกลับไปหน้าที่มีภาพที่ดูอยู่ (BUGS ข้อ 141 "ขอปุ่มกดไปข้างหน้า เเละย้อนกลับด้วย")
// ภาพเต็มมีภาพจากหนังวางข้างหลังซับ (img data-bigsub-frame ไม่มีชื่อภาพ) อยู่ก่อนภาพซับ ต้องข้ามภาพนั้น เดิมหยิบ img ตัวแรกได้ชื่อว่าง ตกทั้งที่ปุ่มทำงาน (BUGS ข้อ 156)
await c.evaluate("document.querySelector('[data-bigsub-next]').click()");
const n41 = await waitFor(
  "return document.querySelector('[data-bigsub] img:not([data-bigsub-frame])')?.alt === 'ซับภาพ 41'",
  8000,
);
await c.evaluate("document.querySelector('[data-bigsub-prev]').click()");
const n40 = await waitFor(
  "return document.querySelector('[data-bigsub] img:not([data-bigsub-frame])')?.alt === 'ซับภาพ 40'",
  8000,
);
await c.key("ArrowLeft");
const n39 = await waitFor(
  "return document.querySelector('[data-bigsub] img:not([data-bigsub-frame])')?.alt === 'ซับภาพ 39' && document.querySelector('.simglist-row.on')?.dataset.simgAt === '39'",
  8000,
);
check(
  "ดูภาพเต็ม กดภาพถัดไปได้ภาพ 41 กดภาพก่อนกลับภาพ 40 ลูกศรซ้ายได้ภาพ 39 และรายการเวลาขึ้นสีตาม",
  n41 && n40 && n39,
  await q("return document.querySelector('[data-bigsub] img:not([data-bigsub-frame])')?.alt"),
);
await c.evaluate("document.querySelector('[data-simg-at=\"42\"]').click()");
const last = await waitFor(
  "return document.querySelector('[data-bigsub] img:not([data-bigsub-frame])')?.alt === 'ซับภาพ 42' && document.querySelector('[data-bigsub-next]')?.getAttribute('aria-disabled') === 'true'",
  8000,
);
check(
  "ตอนดูภาพเต็ม กดเวลาภาพ 42 ในรายการ ภาพเต็มเปลี่ยนเป็นภาพ 42 และปุ่มภาพถัดไปกดไม่ได้เพราะเป็นภาพสุดท้าย",
  last,
  await q(
    "return document.querySelector('[data-bigsub] img:not([data-bigsub-frame])')?.alt + ' · ' + document.querySelector('[data-bigsub-next]')?.title",
  ),
);
await c.evaluate("document.querySelector('[data-bigsub-back]').click()");
const backOk = await waitFor(`return document.querySelector('.simg.pick img')?.alt === 'ซับภาพ 42'`, 8000);
check(
  "กลับไปดูทีละหน้า ไปหน้าที่มีภาพ 42 และกรอบภาพนั้นขึ้นสี",
  backOk,
  await q("return document.querySelector('[data-simg-count]')?.innerText"),
);
// แถบเวลาด้านบน กดต้นแถบไปภาพแรก ลูกศรขวาและล้อเมาส์ลงไปหน้าถัดไป (BUGS ข้อ 141 "ใส่บาร์ข้างบนตรงนี้" · "สฎคลเมาส์ต้องเลื่อนลงได้")
const sb = await c.box("[data-simg-seek] .simgseek-bar");
for (const type of ["mousePressed", "mouseReleased"])
  await c.send("Input.dispatchMouseEvent", { type, x: sb.x - sb.w / 2 + 2, y: sb.y, button: "left", clickCount: 1 });
const seekFirst = await waitFor(
  "return document.querySelector('[data-simg-count]')?.innerText.startsWith('ภาพที่ 1–')",
  8000,
);
check(
  "กดต้นแถบเวลา ไปหน้าแรกที่มีภาพ 1",
  seekFirst,
  await q(
    "return document.querySelector('[data-simg-count]')?.innerText + ' · ' + document.querySelector('.simgseek-t')?.innerText",
  ),
);
await c.key("ArrowRight");
const keyNext = await waitFor(
  `return document.querySelector('[data-simg-count]')?.innerText.startsWith('ภาพที่ ${per + 1}–')`,
  8000,
);
const fb = await c.box(".simgfit");
await c.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: fb.x, y: fb.y, deltaX: 0, deltaY: -120 });
const wheelBack = await waitFor(
  "return document.querySelector('[data-simg-count]')?.innerText.startsWith('ภาพที่ 1–')",
  8000,
);
check(
  "ดูทีละหน้า ลูกศรขวาไปหน้าถัดไป ล้อเมาส์หมุนขึ้นกลับหน้าแรก",
  keyNext && wheelBack,
  await q("return document.querySelector('[data-simg-count]')?.innerText"),
);
// เส้น 1 จุดบนจอที่ตั้งขยาย 125% เบราว์เซอร์ปัดเป็นจุดจริงของจอ อ่านได้ 0.8px จึงเทียบกับเส้น 1px ที่วางเอง
const thin = await q(
  "const d = document.body.appendChild(document.createElement('div')); d.style.borderTop = '1px solid'; const w = getComputedStyle(d).borderTopWidth; d.remove(); return w;",
);
const lines = await q(
  "const b = getComputedStyle(document.querySelector('.simgmain > .simgbar')); const h = getComputedStyle(document.querySelector('[data-mode=image] > .sv-imghead')); return b.borderTopWidth + ' ' + b.borderTopColor + ' | ' + h.borderBottomWidth + ' ' + h.borderBottomColor + ' | ตั้ง ' + document.querySelectorAll('.simgbar .sv-sep').length",
);
check(
  "เส้นแบ่งแนวนอนเหนือแถวปุ่มล่างกับใต้หัวหนา 1 จุด สีเข้มกว่าสีเส้นจางของโปรแกรม และมีเส้นตั้งก่อนปุ่มปิด",
  new RegExp(`^${thin} (?!rgb\\(246, 230, 236\\)).+\\| ${thin} (?!rgb\\(246, 230, 236\\)).+\\| ตั้ง 1$`).test(lines),
  lines,
);
await closeDlg();

await c.send("Emulation.clearDeviceMetricsOverride");
if (tpBefore) await q(`window.__setTrackPanel(${JSON.stringify(tpBefore)}, false); return 1;`);
writeFileSync(`${OUT}/ผลเทส.json`, JSON.stringify(results, null, 2) + "\n");
const failed = results.filter((x) => !x.pass);
console.log(`\nผ่าน ${results.length - failed.length} จาก ${results.length}`);
c.close();
process.exit(failed.length ? 1 : 0);
