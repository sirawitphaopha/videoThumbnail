// part-5 · ส่วนหนึ่งของ check-settings.mjs เนื้อในบล็อก try บรรทัด 1012 ถึง 1134 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี BUGS 91 92 93 หน้าเสียงและซับ
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { MOVIE, OUT, c, check, inv, nav, q, sleep, waitFor } from "./head.mjs";

// ---------- BUGS 91 92 93 หน้าเสียงและซับ ----------
await nav("เสียงและซับ");
await sleep(500);
await q(`window.__avDrop([${JSON.stringify(MOVIE)}], 400, 300)`);
await waitFor("return document.querySelectorAll('[data-pageslot=av] [data-trk]').length > 2;", 20000);
await sleep(500);
// ไม่จางทั้งใบ (จางทั้งใบดูเหมือนกดไม่ได้ พี่กันเคาะ "เอาตามเธอละกัน") · ไอคอนหม่น ตัวหนังสือสีอ่อนลง ทั้งการ์ดยังทึบ
const cards = await q(
  "return [...document.querySelectorAll('[data-pageslot=av] .avm-card')].map((b) => ({ on: b.classList.contains('on'), op: getComputedStyle(b).opacity, ic: getComputedStyle(b.querySelector('.avm-ic')).filter, col: getComputedStyle(b).color }));",
);
check(
  "การ์ดวิธีที่ไม่ได้เลือกหม่นลงแต่ไม่จางทั้งใบ ที่เลือกชัด (BUGS 93)",
  cards.length === 3 && cards.every((x) => x.op === "1" && (x.on ? x.ic === "none" : x.ic.includes("saturate"))),
  JSON.stringify(cards),
);
const p = await c.hover('[data-pageslot=av] .avm-card[data-mode="pair"]');
await sleep(300);
const hv = await q(
  "const b = document.querySelector('[data-pageslot=av] .avm-card[data-mode=pair]'); return { ic: getComputedStyle(b.querySelector('.avm-ic')).filter, cur: getComputedStyle(b).cursor };",
);
check("ชี้การ์ดที่ไม่ได้เลือก กลับเป็นสีเต็ม เคอร์เซอร์รูปมือ", hv.ic === "none" && hv.cur === "pointer", JSON.stringify(hv));
await c.shot(`${OUT}/09b-การ์ดวิธี-ชี้.png`, "[data-pageslot=av] .avm-row");
await c.move(5, 5);
await sleep(300);
void p;
await c.shot(`${OUT}/09-การ์ดวิธี.png`, "[data-pageslot=av] .avm-row");
await q("window.__setTrackPanel('under', false);");
await sleep(200);
await q("document.querySelectorAll('[data-pageslot=av] [data-trk][data-kind=audio]')[0].click();");
await sleep(800);
const main = await q(
  "const p = document.querySelector('[data-pageslot=av] [data-main-panel]'); return p ? { radio: !!p.querySelector('.radio'), box: !!p.querySelector('.cbx'), role: p.getAttribute('role'), tip: !!p.parentElement.querySelector('.avlbl button, .avlbl [aria-label]') } : null;",
);
check(
  "ส่วนตั้งค่าแทร็กใช้ปุ่มวงกลมแบบคอลัมน์หลัก มีปุ่ม ⓘ (BUGS 91)",
  main?.radio && !main.box && main.role === "radio" && main.tip,
  JSON.stringify(main),
);
await c.shot(`${OUT}/10-เสียงหลักวงกลม.png`, "[data-pageslot=av] [data-main-panel]", 40);
await q("document.querySelector('[data-pageslot=av] [data-trk].sel')?.click();");
await sleep(300);
await c.click('[data-pageslot=av] .avm-card[data-mode="extract"]');
await sleep(600);
const dest = await q(
  "const d = document.querySelector('[data-pageslot=av] [data-extract-dest]'); const btn = document.querySelector('[data-pageslot=av] [data-extract-start]'); if (!d) return null; const r = d.getBoundingClientRect(), b = btn.getBoundingClientRect(); return { t: d.innerText.replace(/\\s+/g, ' '), title: d.title, h: Math.round(r.height), gap: Math.round(b.left - r.right), sameRow: Math.abs((r.top + r.bottom) / 2 - (b.top + b.bottom) / 2) < 3, fw: getComputedStyle(d.querySelector('b')).fontWeight };",
);
check(
  "ที่เก็บไฟล์แยกอยู่ข้างปุ่มแยก บรรทัดเดียว ตัวหนา ชี้แล้วเห็นที่อยู่เต็ม (BUGS 92)",
  dest &&
    dest.t.startsWith("เก็บที่") &&
    dest.title.length > 5 &&
    dest.sameRow &&
    dest.h <= 36 &&
    Number(dest.fw) >= 700 &&
    dest.gap < 160,
  JSON.stringify(dest),
);
await c.shot(`${OUT}/11-ที่เก็บไฟล์แยก.png`, "[data-pageslot=av] .avxfoot");
// แถบล่างสูงเท่ากันทุกวิธี สลับวิธีแล้วกล่องที่ตรึงล่างไม่ยืดหด (พี่กันทัก "ก็บอกว่าให้ fix ไง")
const dockH = () =>
  q(
    "const d = document.querySelector('[data-pageslot=av] .avdock').getBoundingClientRect(); return [Math.round(d.top), Math.round(d.height)];",
  );
const docks = {};
for (const m of ["merge", "pair", "extract"]) {
  await c.click(`[data-pageslot=av] .avm-card[data-mode="${m}"]`);
  await sleep(400);
  docks[m] = await dockH();
  await c.shot(`${OUT}/12-แถบล่าง-${m}.png`, "[data-pageslot=av] .avdock", 0);
}
await q(
  "document.querySelector('[data-pageslot=av] [data-trk] [role=checkbox], [data-pageslot=av] [data-trk] input[type=checkbox]')?.click();",
);
await sleep(400);
docks.extractPicked = await dockH();
const picked = await q("return document.querySelector('[data-pageslot=av] .xpicks')?.innerText.trim();");
await q(
  "document.querySelector('[data-pageslot=av] [data-trk] [role=checkbox][aria-checked=true], [data-pageslot=av] [data-trk] input[type=checkbox]:checked')?.click();",
);
await sleep(300);
// BUGS 94 ที่ว่างไม่พอ เตือนข้างปุ่มก่อนกด · จำลองไดรฟ์เหลือ 1 MB ด้วย dev_fake_free (free_space ตัวเดียวกับที่งานเช็กตอนเริ่ม)
await c.click('[data-pageslot=av] .avm-card[data-mode="extract"]');
await sleep(300);
await q(
  "document.querySelector('[data-pageslot=av] [data-trk] [role=checkbox], [data-pageslot=av] [data-trk] input[type=checkbox]')?.click();",
);
await sleep(300);
await inv("dev_fake_free", { bytes: 1024 * 1024 });
await q("window.dispatchEvent(new Event('focus'));");
const sp = await waitFor(
  "return /ต้องใช้ราว .+ แต่เหลือ 1.00.MB/.test(document.querySelector('[data-pageslot=av] .xpicks')?.innerText ?? '');",
  6000,
);
const spInfo = await q(
  "const b = document.querySelector('[data-pageslot=av] [data-extract-start]'); return { hint: document.querySelector('[data-pageslot=av] .xpicks')?.innerText.replace(/\\s+/g, ' '), dis: b.getAttribute('aria-disabled'), dock: Math.round(document.querySelector('[data-pageslot=av] .avdock').getBoundingClientRect().height) };",
);
check(
  "ไดรฟ์เหลือไม่พอ การ์ดแยกไฟล์บอกต้องใช้เท่าไหร่ เหลือเท่าไหร่ ปุ่มแยกกดไม่ได้ แถบล่างไม่สูงขึ้น (BUGS 94)",
  sp && spInfo.dis === "true" && spInfo.dock === docks.merge[1],
  JSON.stringify(spInfo),
);
await c.shot(`${OUT}/13-ที่ว่างไม่พอ-แยกไฟล์.png`, "[data-pageslot=av] .avdock", 0);
await inv("dev_fake_free", { bytes: 0 });
await q("window.dispatchEvent(new Event('focus'));");
await sleep(600);
check(
  "ไดรฟ์มีที่ว่างพอ คำเตือนหาย ปุ่มแยกกดได้",
  await q(
    "return !/แต่เหลือ/.test(document.querySelector('[data-pageslot=av] .xpicks')?.innerText ?? '') && document.querySelector('[data-pageslot=av] [data-extract-start]').getAttribute('aria-disabled') !== 'true';",
  ),
);
await q(
  "document.querySelector('[data-pageslot=av] [data-trk] [role=checkbox][aria-checked=true], [data-pageslot=av] [data-trk] input[type=checkbox]:checked')?.click();",
);
await sleep(300);
const hs = Object.values(docks).map((x) => x.join(","));
check(
  "แถบล่างสูงเท่ากันทุกวิธี ทั้งตอนยังไม่ติ๊กและติ๊กแล้ว ไม่ยืดหดตอนสลับวิธี",
  new Set(hs).size === 1,
  JSON.stringify({ ...docks, picked }),
);
await c.click('[data-pageslot=av] .avm-card[data-mode="merge"]');
await sleep(300);

export { cards, p, hv, main, dest, dockH, docks, picked, sp, spInfo, hs };
