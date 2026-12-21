// part-2 · ส่วนหนึ่งของ check-subcmds.mjs เนื้อในบล็อก try บรรทัด 428 ถึง 738 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ทำสำเนา แยกที่เฟรม Ctrl+D Ctrl+Shift+D · แยกตรงเคอร์เซอร์ · รวม ย้าย สลับ · เรียง · เลือก · คัดลอก ตัด วาง วางทับ
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  S,
  V,
  activeId,
  c,
  check,
  clickText,
  ev,
  focusGrid,
  menu,
  press,
  q,
  restore,
  seekF,
  sel,
  setVal,
  shotDlg,
  sleep,
  snap,
  undoTop,
  waitFor,
} from "./head.mjs";
import { A, B, D, E0, F, P } from "./part-1.mjs";

let e1; // ส่วนนี้กำหนดค่าใหม่ก่อนใช้ทุกครั้ง ใช้ตัวแปรของตัวเอง (แบ่งไฟล์ BUGS ข้อ 936)
// ---------- ทำสำเนา แยกที่เฟรม Ctrl+D Ctrl+Shift+D ----------
await sel([A]);
await menu("line", "dup");
e1 = await ev();
check(
  "ทำสำเนา บรรทัดซ้ำต่อท้าย ทุกช่องเหมือนเดิม เลือกบรรทัดใหม่",
  e1.length === 8 &&
    e1[A + 1].text === E0[A].text &&
    e1[A + 1].start === 500 &&
    e1[A + 1].actor === E0[A].actor &&
    e1[A + 1].id !== E0[A].id &&
    (await activeId()) === e1[A + 1].id,
);
await restore("ทำสำเนา");
await seekF(48);
const T48 = await q(
  `const f = ${V}.rate(); return { s: f.timeAt(48, 'start'), e47: f.timeAt(47, 'end'), e48: f.timeAt(48, 'end'), s49: f.timeAt(49, 'start') };`,
);
await sel([A]);
await focusGrid();
await press("KeyD", 2);
e1 = await ev();
check(
  "Ctrl+D แยกก่อนเฟรมที่แสดง บรรทัดแรกจบที่เฟรม 47 บรรทัดใหม่เริ่มที่เฟรม 48 (1.98)",
  e1.length === 8 &&
    e1[A].end === snap(T48.e47) &&
    e1[A + 1].start === snap(T48.s) &&
    e1[A + 1].end === 3400 &&
    e1[A + 1].text === E0[A].text,
  `${e1[A].end} ${e1[A + 1].start}`,
);
await restore("Ctrl+D");
await press("KeyD", 2 + 8);
e1 = await ev();
check(
  "Ctrl+Shift+D แยกหลังเฟรมที่แสดง บรรทัดแรกจบที่เฟรม 48 บรรทัดใหม่เริ่มเฟรม 49 (2.02)",
  e1[A].end === snap(T48.e48) && e1[A + 1].start === snap(T48.s49),
  `${e1[A].end} ${e1[A + 1].start}`,
);
await restore("Ctrl+Shift+D");

// ---------- แยกตรงเคอร์เซอร์ ----------
const putCursor = (k) =>
  q(`const t = document.querySelector('[data-se-text]'); t.focus(); t.setSelectionRange(${k}, ${k}); return t.value;`);
await sel([A]);
await sleep(150);
const box0 = await putCursor(9);
await menu("line", "splitest");
e1 = await ev();
check(
  "แยกตรงเคอร์เซอร์ แบ่งเวลาตามความยาวข้อความ 9 กับ 12 ตัว ได้ 1.74 (Aegisub ตัดเศษ)",
  e1.length === 8 &&
    e1[A].text === "สวัสดีค่ะ" &&
    e1[A + 1].text === "นี่คือฉากแรก" &&
    e1[A].end === 1740 &&
    e1[A + 1].start === 1740 &&
    e1[A + 1].end === 3400,
  `${box0} · ${e1[A].end}`,
);
await restore("แยกแบ่งเวลา");
await sel([A]);
await sleep(120);
await putCursor(9);
await menu("line", "splitkeep");
e1 = await ev();
check(
  "แยกตรงเคอร์เซอร์ ใช้เวลาเดิมทั้งสองบรรทัด",
  e1[A].start === 500 && e1[A].end === 3400 && e1[A + 1].start === 500 && e1[A + 1].end === 3400,
);
await restore("แยกเวลาเดิม");
await sel([A]);
await sleep(120);
await putCursor(9);
await menu("line", "splitvid");
e1 = await ev();
check(
  "แยกตรงเคอร์เซอร์ที่เฟรมที่แสดง (เฟรม 48 จบ 2.02)",
  e1[A].end === snap(T48.e48) && e1[A + 1].start === snap(T48.e48),
  `${e1[A].end}`,
);
await restore("แยกที่เฟรม");
// บรรทัดที่มี \N เคอร์เซอร์ต้นบรรทัดที่สองของช่องพิมพ์ ไม่ทิ้ง \N ค้าง
await sel([B]);
await sleep(150);
const b1 = await q("return document.querySelector('[data-se-text]').value;");
await putCursor(b1.indexOf("\n") + 1);
await q("document.querySelector('[data-se-split]').click(); return 1;");
await sleep(200);
e1 = await ev();
check(
  "ปุ่มแยกในช่องแก้บรรทัด เคอร์เซอร์ต้นบรรทัดที่สอง ท่อนแรกไม่มี \\N ค้าง ท่อนหลังเป็นบรรทัดที่สอง",
  e1.length === 8 && !e1[B].text.endsWith("\\N") && e1[B].text.endsWith("{\\b0}") && e1[B + 1].text === "ขึ้นบรรทัดใหม่",
  `${JSON.stringify(e1[B].text)} | ${JSON.stringify(e1[B + 1].text)}`,
);
await restore("แยกที่ขึ้นบรรทัด");

// ---------- รวม ย้าย สลับ ----------
await sel([A, B]);
await menu("line", "joincat");
e1 = await ev();
check(
  "รวม ต่อข้อความด้วยเว้นวรรค เวลาจบช้าสุด 7.20",
  e1.length === 6 && e1[A].text === `${E0[A].text} ${E0[B].text}` && e1[A].start === 500 && e1[A].end === 7200,
);
await restore("รวมต่อข้อความ");
await sel([A, B]);
await menu("line", "joinfirst");
e1 = await ev();
check("รวม เก็บข้อความบรรทัดแรก", e1.length === 6 && e1[A].text === E0[A].text && e1[A].end === 7200);
await restore("รวมเก็บข้อความแรก");
await sel([A]);
await q("document.querySelector('[data-se-join]').click(); return 1;");
await sleep(200);
e1 = await ev();
check(
  "ปุ่มรวมกับถัดไปในช่องแก้บรรทัด เลือกบรรทัดเดียวรวมกับบรรทัดถัดไป",
  e1.length === 6 && e1[A].text === `${E0[A].text} ${E0[B].text}`,
);
await restore("ปุ่มรวมกับถัดไป");
await sel([B]);
await focusGrid();
await press("ArrowDown", 1);
e1 = await ev();
check(
  "Alt+↓ ในตาราง ย้ายบรรทัดลงหนึ่งแถว แถวที่เลือกยังเป็นบรรทัดเดิม",
  e1[B + 1].id === E0[B].id &&
    e1[B].id === E0[B + 1].id &&
    (await activeId()) === E0[B].id &&
    (await undoTop()) === "ย้ายบรรทัดลง",
);
await press("ArrowUp", 1);
check("Alt+↑ ย้ายกลับ", JSON.stringify((await ev()).map((x) => x.id)) === JSON.stringify(E0.map((x) => x.id)));
await restore("ย้ายบรรทัด", 2);
await sel([A, P]);
await menu("line", "swap");
e1 = await ev();
check("สลับสองบรรทัดที่เลือก", e1[A].id === E0[P].id && e1[P].id === E0[A].id);
await restore("สลับ");
await sel([A]);
check("เลือกบรรทัดเดียว สลับกดไม่ได้ บอกเหตุผล", (await menu("line", "swap")) === "เลือกให้ครบสองบรรทัดก่อน");

// ---------- เรียง ----------
await q("document.querySelector('[data-cmdmenu=time]').click(); return 1;");
await sleep(150);
await q("document.querySelector('[data-cmdpanel=time] [data-cmd=sort]').click(); return 1;");
await sleep(250);
check("เมนูเวลา เรียงบรรทัด เปิดหน้าต่าง", await waitFor("return !!document.querySelector('[data-sort]')", 3000));
await shotDlg("3-เรียงบรรทัด");
await clickText("[data-sort]", "เวลาเริ่ม");
await clickText("[data-sort]", "ทั้งไฟล์");
await q("document.querySelector('[data-sort-run]').click(); return 1;");
await sleep(200);
e1 = await ev();
const sorted = E0.slice()
  .sort((x, y) => x.start - y.start)
  .map((x) => x.id);
check(
  "เรียงตามเวลาเริ่ม บรรทัดความคิดเห็น 8.00 ย้ายไปอยู่ตามเวลา ป้ายในฉาก 4.00 ขึ้นก่อน 4.10",
  JSON.stringify(e1.map((x) => x.id)) === JSON.stringify(sorted) && e1[0].id === E0[A].id && e1[1].id === E0[P].id,
  JSON.stringify(e1.map((x) => x.start)),
);
await restore("เรียงบรรทัด");

// ---------- เลือก ----------
await q("document.querySelector('[data-cmdmenu=sel]').click(); return 1;");
await sleep(150);
await q("document.querySelector('[data-cmdpanel=sel] [data-cmd=select]').click(); return 1;");
await sleep(250);
check("เมนูเลือก เปิดหน้าต่างเลือกบรรทัด", await waitFor("return !!document.querySelector('[data-select]')", 3000));
await setVal("[data-select-find]", "ดาว");
await clickText("[data-select]", "ตัวละคร");
await clickText("[data-select]", "ตรงทั้งช่อง");
await clickText("[data-select]", "เลือกใหม่");
await q("document.querySelector('[data-select-run]').click(); return 1;");
await sleep(200);
let st = await q(
  `const s = ${S}.get(); return { sel: s.sel, msg: document.querySelector('[data-dlgmsg]')?.innerText ?? '' };`,
);
check(
  "เลือกตัวละคร ดาว ได้บรรทัด 0.50 กับ 8.30 บอกผลในหน้าต่าง",
  JSON.stringify(st.sel) === JSON.stringify([E0[A].id, E0[D].id]) && st.msg === "เลือกไว้ 2 บรรทัด",
  JSON.stringify(st),
);
await shotDlg("4-เลือกบรรทัด");
await clickText("[data-select]", "รูปแบบค้นหา");
await setVal("[data-select-find]", "(");
await q("document.querySelector('[data-select-run]').click(); return 1;");
await sleep(150);
st = await q(`return { m: document.querySelector('[data-dlgmsg]')?.innerText ?? '', sel: ${S}.get().sel };`);
check("รูปแบบค้นหาผิด บอกว่ารูปแบบไม่ถูกต้อง ไม่เปลี่ยนที่เลือก", st.m.startsWith("รูปแบบค้นหาไม่ถูกต้อง") && st.sel.length === 2, st.m);
await c.key("Escape");
await sleep(150);
await seekF(120);
await menu("sel", "visible");
st = await q(`return ${S}.get().sel;`);
check(
  "เลือกบรรทัดที่ขึ้นบนภาพเฟรม 120 ได้บรรทัด 4.10 กับป้ายในฉาก",
  JSON.stringify(st) ===
    JSON.stringify(
      [E0[B].id, E0[P].id].sort((x, y) => E0.findIndex((e) => e.id === x) - E0.findIndex((e) => e.id === y)),
    ),
  JSON.stringify(st),
);
await menu("sel", "goto");
await waitFor("return !!document.querySelector('[data-goto-q]')", 3000);
await setVal("[data-goto-q]", "0:00:12.50");
await q("document.querySelector('[data-goto-go]').click(); return 1;");
await sleep(200);
check("ไปที่เวลา 0:00:12.50 ได้บรรทัด 12.00", (await activeId()) === E0[F].id);
await menu("sel", "goto");
await waitFor("return !!document.querySelector('[data-goto-q]')", 3000);
await setVal("[data-goto-q]", "99");
await q("document.querySelector('[data-goto-go]').click(); return 1;");
await sleep(150);
check(
  "ไปที่บรรทัด 99 ที่ไม่มี หน้าต่างไม่ปิด บอกว่าไม่เจอ",
  await q(
    "return !!document.querySelector('[data-goto-q].err') && document.querySelector('.dlg .se-dlgtext').innerText.startsWith('ไม่เจอ');",
  ),
);
await setVal("[data-goto-q]", "5");
await q("document.querySelector('[data-goto-go]').click(); return 1;");
await sleep(150);
check("ไปที่บรรทัด 5 ตามเลขแถวในตาราง", (await activeId()) === E0[4].id);

// ---------- คัดลอก ตัด วาง วางทับ ----------
await q("window.__subClipOut = []; return 1;");
await sel([A, B]);
await focusGrid();
await press("KeyC", 2);
const out = await q("return window.__subClipOut;");
check(
  "Ctrl+C คัดลอกสองบรรทัดเป็นบรรทัด Dialogue ของ ASS ไม่แตะคลิปบอร์ดจริง",
  out.length === 1 &&
    out[0].split("\r\n").length === 2 &&
    out[0].startsWith("Dialogue: 0,0:00:00.50,0:00:03.40,Default,ดาว,0,0,0,,สวัสดีค่ะ"),
  JSON.stringify(out[0]?.slice(0, 80)),
);
await q("window.__subClip = window.__subClipOut[0]; return 1;");
await sel([D]);
await focusGrid();
await press("KeyV", 2);
e1 = await ev();
check(
  "Ctrl+V วางสองบรรทัดก่อนบรรทัดที่กำลังแก้ ทุกช่องเหมือนต้นฉบับ เลือกบรรทัดที่วาง",
  e1.length === 9 &&
    e1[D].text === E0[A].text &&
    e1[D + 1].text === E0[B].text &&
    e1[D + 1].start === 4100 &&
    e1[D].actor === "ดาว" &&
    e1[D + 2].id === E0[D].id &&
    JSON.stringify(await q(`return ${S}.get().sel;`)) === JSON.stringify([e1[D].id, e1[D + 1].id]),
);
await restore("วาง");
await sel([A]);
await focusGrid();
await press("KeyX", 2);
e1 = await ev();
check(
  "Ctrl+X ตัดบรรทัด คัดลอกแล้วลบ",
  e1.length === 6 && e1[A].id === E0[B].id && (await q("return window.__subClipOut.length;")) === 2,
);
await restore("ตัด");
await q(`window.__subClip = "Dialogue: 3,0:00:01.00,0:00:02.00,Song,X,0,0,0,,ข้อความวางทับ"; return 1;`);
await sel([A]);
await focusGrid();
await press("KeyV", 2 + 8);
check("Ctrl+Shift+V เปิดหน้าต่างวางทับ", await waitFor("return !!document.querySelector('[data-over]')", 3000));
await q(
  `for (const b of document.querySelectorAll('[data-over-field]')) { const want = ['start', 'end'].includes(b.dataset.overField); if (b.checked !== want) b.click(); } return 1;`,
);
await shotDlg("5-วางทับ");
await q("document.querySelector('[data-over-run]').click(); return 1;");
await sleep(200);
e1 = await ev();
check(
  "วางทับเฉพาะเวลาเริ่มจบ ข้อความ สไตล์ ตัวละคร เลเยอร์เดิมอยู่ครบ",
  e1[A].start === 1000 &&
    e1[A].end === 2000 &&
    e1[A].text === E0[A].text &&
    e1[A].style === E0[A].style &&
    e1[A].actor === E0[A].actor &&
    e1[A].layer === E0[A].layer,
);
await restore("วางทับ");
await q(
  `window.__subClip = "Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,ก\\r\\nDialogue: 0,0:00:05.00,0:00:06.00,Default,,0,0,0,,ข"; return 1;`,
);
await sel([A, D]);
await focusGrid();
await press("KeyV", 2 + 8);
await waitFor("return !!document.querySelector('[data-over]')", 3000);
await q("document.querySelector('[data-over-run]').click(); return 1;");
await sleep(200);
e1 = await ev();
check(
  "เลือกสองบรรทัดที่ไม่ติดกัน วางทับเฉพาะบรรทัดที่เลือกตามลำดับ (แบบ Aegisub)",
  e1[A].start === 1000 && e1[D].start === 5000 && e1[B].start === E0[B].start,
  `${e1[A].start} ${e1[D].start}`,
);
await restore("วางทับหลายบรรทัด");
await q("delete window.__subClip; delete window.__subClipOut; return 1;");
await sel([P]);
await focusGrid();
await press("Delete", 2);
e1 = await ev();
check("Ctrl+Delete ลบบรรทัดที่เลือก", e1.length === 6 && !e1.some((x) => x.id === E0[P].id));
await restore("ลบ");

export { T48, putCursor, box0, b1, sorted, st, out };
