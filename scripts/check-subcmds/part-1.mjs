// part-1 · ส่วนหนึ่งของ check-subcmds.mjs เนื้อในบล็อก try บรรทัด 138 ถึง 427 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ① ตรรกะล้วน ปรับเวลาทั้งไฟล์ · ② ปุ่มและหน้าต่าง · เลื่อนเวลา · ปรับเวลาทั้งไฟล์ · สอดเวลากับภาพ Ctrl+3 4 5 6 · แทรก
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  L,
  MOVIE,
  ORIG,
  S,
  SHOT,
  V,
  activeId,
  c,
  check,
  clickText,
  ev,
  focusGrid,
  menu,
  nav,
  press,
  q,
  restore,
  seekF,
  sel,
  setOrig,
  setVal,
  shotDlg,
  sleep,
  snap,
  undoTop,
  waitFor,
} from "./head.mjs";

await q(
  `try { for (const k of ['se-shift', 'se-shift-hist', 'se-post', 'se-select', 'se-over', 'se-find']) localStorage.removeItem(k); localStorage.setItem('se-aud', JSON.stringify({ link: false, volume: 0 })); localStorage.setItem('se-vauto', '0'); } catch {} return 1;`,
);
await q("location.reload(); return 1;").catch(() => {});
await sleep(2500);
await nav("ซับไตเติล");
await c.ready("__subClear");
await sleep(300);
await q("window.__subClear(); window.__subOpen(" + JSON.stringify(MOVIE) + "); return 1;");
check("เปิดหนังทดสอบแล้วมีแถบคำสั่งเหนือตาราง", await waitFor("return !!document.querySelector('[data-se-cmds]')", 20000));
check("อ่านเวลาเฟรมของหนังเสร็จ", await waitFor(`return !!${V}.rate() && ${V}.get().pos != null;`, 20000));
await sleep(800);
setOrig(JSON.stringify(await ev()));
const E0 = JSON.parse(ORIG);
// บรรทัดในซับทดสอบ (test-media/src/full.ass) หาจากเวลาเริ่ม
const at = (ms) => E0.findIndex((e) => e.start === ms && !e.comment);
const A = at(500),
  B = at(4100),
  P = at(4000),
  D = at(8300),
  F = at(12000),
  G = at(16100),
  C = E0.findIndex((e) => e.comment);
check(
  "ซับในหนังมี 7 บรรทัดครบ รวมบรรทัดความคิดเห็น",
  E0.length === 7 && [A, B, P, D, F, G, C].every((i) => i >= 0) && B === A + 1,
  JSON.stringify({ A, B, P, D, F, G, C }),
);
const R = (i) => i + 1;

// ================================================================ ① ตรรกะล้วน ปรับเวลาทั้งไฟล์
const lib = await q(`const Lb = ${L}, d0 = ${S}.get().doc, base = d0.events.find((e) => !e.comment);
  const mk = (a) => ({ ...d0, events: a.map(([s, e], i) => ({ ...base, id: 9000 + i, start: s, end: e, comment: false, raw: [], pre: [], ident: null })) });
  const off = { leadIn: null, leadOut: null, adjacent: null, keys: null, onlySel: false, styles: null };
  const t = (r) => typeof r === 'string' ? r : r.events.map((e) => [e.start, e.end]);
  const fr = window.__vidLib.Framerate.fps(24, 480);
  return {
    def: Lb.POST_DEFAULT,
    lin: t(Lb.postProcess(mk([[1000, 2000], [2050, 3000], [2500, 4000]]), new Set(), { ...off, leadIn: 100 }, null, [], 0)),
    lout: t(Lb.postProcess(mk([[1000, 2000], [2200, 3000], [2900, 4000]]), new Set(), { ...off, leadOut: 350 }, null, [], 0)),
    adj: t(Lb.postProcess(mk([[1000, 2000], [2250, 3000], [2980, 4000], [4400, 5000]]), new Set(), { ...off, adjacent: { gap: 300, overlap: 50, bias: 0.9 } }, null, [], 0)),
    kf: t(Lb.postProcess(mk([[3850, 6000], [4100, 7950], [4150, 9000]]), new Set(), { ...off, keys: { sb: 200, sa: 150, eb: 200, ea: 250 } }, fr, [96, 192], 0)),
    bad: t(Lb.postProcess(mk([[1000, 2000], [3000, 2500]]), new Set(), { ...off, leadIn: 100 }, null, [], 0)),
    all: t(Lb.postProcess(mk([[1000, 2000], [2050, 3000], [2500, 4000], [8000, 9000]]), new Set(), Lb.POST_DEFAULT, fr, [96, 192], 0)),
  };`);
check(
  "ค่าตั้งต้นเท่า default_config.json ของ Aegisub (เผื่อหน้า 100 เผื่อท้าย 350 ห่าง 300 ซ้อน 50 จุดต่อ 0.9 keyframe 200 150 200 250)",
  JSON.stringify(lib.def) ===
    JSON.stringify({
      leadIn: 100,
      leadOut: 350,
      adjacent: { gap: 300, overlap: 50, bias: 0.9 },
      keys: { sb: 200, sa: 150, eb: 200, ea: 250 },
      onlySel: false,
      styles: null,
    }),
  JSON.stringify(lib.def),
);
check(
  "เผื่อหน้า 100 ไม่ล้ำเวลาจบของบรรทัดก่อนที่ไม่ซ้อนกัน แต่บรรทัดที่ซ้อนอยู่แล้วเผื่อได้เต็ม (900 2000 2400)",
  JSON.stringify(lib.lin.map((x) => x[0])) === "[900,2000,2400]",
  JSON.stringify(lib.lin),
);
check(
  "เผื่อท้าย 350 ไม่ล้ำเวลาเริ่มของบรรทัดถัดไปที่ไม่ซ้อนกัน (2200 3350 4350)",
  JSON.stringify(lib.lout.map((x) => x[1])) === "[2200,3350,4350]",
  JSON.stringify(lib.lout),
);
check(
  "ต่อบรรทัด ห่าง 250 ต่อที่ 2230 ซ้อน 20 ต่อที่ 2980 ห่าง 400 ไม่ต่อ (ตัดเศษแบบ int แล้วปัดหนึ่งในร้อยวินาที)",
  JSON.stringify(lib.adj) === "[[1000,2230],[2230,2980],[2980,4000],[4400,5000]]",
  JSON.stringify(lib.adj),
);
check(
  "ดูด keyframe เริ่มก่อน keyframe 129 ms ดูด เริ่มหลัง 121 ms ดูด หลัง 171 ms ไม่ดูด จบก่อน keyframe 29 ms ดูดไปเฟรมก่อน keyframe",
  JSON.stringify(lib.kf) === "[[3980,6000],[3980,7980],[4150,9000]]",
  JSON.stringify(lib.kf),
);
check(
  "บรรทัดที่เวลาจบก่อนเริ่ม ไม่ทำอะไรแล้วบอกเลขบรรทัด",
  typeof lib.bad === "string" && lib.bad.includes("บรรทัดที่ 2"),
  String(lib.bad),
);
check(
  "ค่าตั้งต้นทั้งสี่กติกาได้เวลาเป็นหนึ่งในร้อยวินาทีทุกตัว",
  Array.isArray(lib.all) && lib.all.flat().every((x) => x % 10 === 0),
  JSON.stringify(lib.all),
);

// ================================================================ ② ปุ่มและหน้าต่าง
// ---------- เลื่อนเวลา ----------
await sel([A]);
await focusGrid();
await press("KeyI", 2);
check("Ctrl+I เปิดหน้าต่างเลื่อนเวลา", await waitFor("return !!document.querySelector('[data-shift]')", 3000));
await setVal("[data-shift-amount]", "0:00:01.00");
await clickText("[data-shift]", "ไปข้างหน้า");
await clickText("[data-shift]", "ทุกบรรทัด");
await clickText("[data-shift]", "ทั้งเริ่มและจบ");
await shotDlg("1-เลื่อนเวลา");
await q("document.querySelector('[data-shift-run]').click(); return 1;");
await sleep(250);
let e1 = await ev();
check(
  "เลื่อนเวลาทุกบรรทัดไปข้างหน้า 1 วินาที รวมบรรทัดความคิดเห็น ข้อความผลบอกจำนวนบรรทัด",
  e1.every((x, i) => x.start === E0[i].start + 1000 && x.end === E0[i].end + 1000) &&
    (await undoTop()) === "เลื่อนเวลา" &&
    /เลื่อนเวลา 7 บรรทัดแล้ว/.test(await q("return document.querySelector('[data-se-cnote]')?.innerText ?? '';")),
  JSON.stringify(e1.map((x) => x.start)),
);
await c.shot(`${SHOT}/1b-ข้อความผลแทนตัวนับ.png`, ".se-gridbar", 6);
await restore("เลื่อนเวลา");
// เป็นเฟรม เฉพาะที่เลือก เฉพาะเริ่ม
await sel([B]);
await focusGrid();
await press("KeyI", 2);
await waitFor("return !!document.querySelector('[data-shift]')", 3000);
const hist = await q("return document.querySelectorAll('[data-shift-hist] .se-vmi').length;");
check("ประวัติที่เคยเลื่อนขึ้นในหน้าต่าง 1 รายการ", hist === 1, String(hist));
await clickText("[data-shift]", "เฟรม");
await setVal("[data-shift-amount]", "24");
await clickText("[data-shift]", "ถอยหลัง");
await clickText("[data-shift]", "ที่เลือก");
await clickText("[data-shift]", "เฉพาะเริ่ม");
await q("document.querySelector('[data-shift-run]').click(); return 1;");
await sleep(250);
e1 = await ev();
const exF = await q(
  `const f = ${V}.rate(); const s = f.timeAt(f.frameAt(4100, 'start') - 24, 'start'); return s + 5 - ((s + 5) % 10);`,
);
check(
  "เลื่อนเป็นเฟรม ถอยหลัง 24 เฟรม เฉพาะบรรทัดที่เลือก เฉพาะเวลาเริ่ม (4.10 ไปราว 3.10 คิดจากเฟรม)",
  e1[B].start === exF && Math.abs(exF - 3100) <= 50 && e1[B].end === E0[B].end && e1[A].start === E0[A].start,
  `${e1[B].start} ${exF}`,
);
await restore("เลื่อนเป็นเฟรม");
// ตั้งแต่ที่เลือกลงไป
await sel([D]);
await focusGrid();
await press("KeyI", 2);
await waitFor("return !!document.querySelector('[data-shift]')", 3000);
await clickText("[data-shift]", "เวลา");
await setVal("[data-shift-amount]", "0:00:00.50");
await clickText("[data-shift]", "ไปข้างหน้า");
await clickText("[data-shift]", "ตั้งแต่ที่เลือกลงไป");
await clickText("[data-shift]", "ทั้งเริ่มและจบ");
await q("document.querySelector('[data-shift-run]').click(); return 1;");
await sleep(250);
e1 = await ev();
check(
  "ตั้งแต่ที่เลือกลงไป เลื่อนตั้งแต่แถวที่เลือกถึงท้ายไฟล์ แถวก่อนหน้าอยู่ที่เดิม",
  e1.slice(0, D).every((x, i) => x.start === E0[i].start) &&
    e1.slice(D).every((x, i) => x.start === E0[i + D].start + 500),
);
await restore("ตั้งแต่ที่เลือกลงไป");
// พิมพ์เวลาผิด ปุ่มกดไม่ได้พร้อมเหตุผล
await press("KeyI", 2);
await waitFor("return !!document.querySelector('[data-shift]')", 3000);
await setVal("[data-shift-amount]", "abc");
const bad = await q(
  "const b = document.querySelector('[data-shift-run]'); return [b.getAttribute('aria-disabled'), b.title];",
);
check(
  "พิมพ์เวลาอ่านไม่ออก ปุ่มเลื่อนเวลากดไม่ได้และบอกเหตุผล",
  bad[0] === "true" && bad[1].includes("พิมพ์เวลา"),
  JSON.stringify(bad),
);
await c.key("Escape");
await sleep(200);
check("Esc ปิดหน้าต่างเลื่อนเวลา", !(await q("return !!document.querySelector('[data-shift]');")));

// ---------- ปรับเวลาทั้งไฟล์ ----------
await q("document.querySelector('[data-se-post]').click(); return 1;");
check("ปุ่มปรับเวลาเปิดหน้าต่าง", await waitFor("return !!document.querySelector('[data-post]')", 3000));
await shotDlg("2-ปรับเวลาทั้งไฟล์");
const expPost = await q(
  `const r = ${L}.postProcess(${S}.get().doc, new Set(), ${L}.POST_DEFAULT, ${V}.rate(), ${V}.keys().list, 0); return typeof r === 'string' ? r : r.events.map((e) => [e.start, e.end]);`,
);
await q("document.querySelector('[data-post-run]').click(); return 1;");
await sleep(300);
e1 = await ev();
const got = e1.map((x) => [x.start, x.end]);
check(
  "ปรับเวลาด้วยค่าตั้งต้น ผลตรงกับตรรกะ บรรทัดความคิดเห็นไม่ถูกแตะ หน้าต่างปิด",
  JSON.stringify(got) === JSON.stringify(expPost) &&
    e1[C].start === E0[C].start &&
    e1[C].end === E0[C].end &&
    !(await q("return !!document.querySelector('[data-post]');")) &&
    (await undoTop()) === "ปรับเวลาทั้งไฟล์",
  `${JSON.stringify(got)} ตรรกะ ${JSON.stringify(expPost)}`,
);
// บรรทัด 0.50 ถึง 3.40 เผื่อหน้าเหลือ 0.40 (keyframe 0 ห่างเกิน 150 ms ไม่ดูด) · เผื่อท้าย 3.75 ต่อกับป้ายในฉากที่ 3.89 แล้วดูดไปเฟรมก่อน keyframe 96 ที่ 3.98
check(
  "บรรทัด 0.50 ถึง 3.40 ได้ 0.40 ถึง 3.98 (เผื่อหน้า เผื่อท้าย ต่อบรรทัด แล้วดูดเข้า keyframe ตามลำดับ)",
  e1[A].start === 400 && e1[A].end === 3980,
  `${e1[A].start} ${e1[A].end}`,
);
await restore("ปรับเวลาทั้งไฟล์");

// ---------- สอดเวลากับภาพ Ctrl+3 4 5 6 ----------
await seekF(120);
const T120 = await q(
  `const f = ${V}.rate(); return { s: f.timeAt(120, 'start'), e: f.timeAt(120, 'end'), k0: f.timeAt(96, 'start'), k1: f.timeAt(191, 'end') };`,
);
await sel([B]);
await focusGrid();
await press("Digit3", 2);
e1 = await ev();
check(
  "Ctrl+3 เวลาเริ่มไปที่เฟรม 120 ที่ภาพแสดง (4.98)",
  e1[B].start === snap(T120.s) && e1[B].end === E0[B].end && (await undoTop()) === "สอดเวลาเริ่มกับภาพ",
  `${e1[B].start} ${T120.s}`,
);
await restore("Ctrl+3");
await press("Digit4", 2);
e1 = await ev();
check(
  "Ctrl+4 เวลาจบไปที่เฟรม 120 (5.02) เวลาเริ่มเดิม",
  e1[B].end === snap(T120.e) && e1[B].start === E0[B].start,
  `${e1[B].end} ${T120.e}`,
);
await restore("Ctrl+4");
await press("Digit5", 2);
e1 = await ev();
check(
  "Ctrl+5 ยาวเต็มฉาก จาก keyframe 96 (3.98) ถึงเฟรมก่อน keyframe 192 (7.98)",
  e1[B].start === snap(T120.k0) && e1[B].end === snap(T120.k1),
  `${e1[B].start} ${e1[B].end}`,
);
await restore("Ctrl+5");
await press("Digit6", 2);
e1 = await ev();
check(
  "Ctrl+6 เลื่อนบรรทัดให้เริ่มที่เฟรม 120 ความยาวเท่าเดิม",
  e1[B].start === snap(T120.s) && e1[B].end - e1[B].start === E0[B].end - E0[B].start,
  `${e1[B].start} ${e1[B].end}`,
);
await restore("Ctrl+6");
// เมนูเวลา ทำให้เวลาต่อกัน
await sel([A, B]);
check("ทำให้เวลาต่อกัน เปลี่ยนเวลาเริ่ม กดได้", (await menu("time", "adjstart")) === null);
e1 = await ev();
check("บรรทัด 4.10 เริ่มที่เวลาจบของบรรทัด 0.50 (3.40)", e1[B].start === 3400 && e1[A].end === 3400, `${e1[B].start}`);
await restore("ทำให้เวลาต่อกัน เปลี่ยนเวลาเริ่ม");
await menu("time", "adjend");
e1 = await ev();
check(
  "ทำให้เวลาต่อกัน เปลี่ยนเวลาจบ บรรทัด 0.50 จบที่เวลาเริ่มของบรรทัดถัดไป (4.10)",
  e1[A].end === 4100 && e1[B].start === 4100,
  `${e1[A].end}`,
);
await restore("ทำให้เวลาต่อกัน เปลี่ยนเวลาจบ");
await sel([A, P]);
const adjWhy = await menu("time", "adjstart");
check("เลือกบรรทัดไม่ติดกัน ทำให้เวลาต่อกันกดไม่ได้ บอกเหตุผล", adjWhy === "บรรทัดที่เลือกต้องอยู่ติดกัน", String(adjWhy));

// ---------- แทรก ----------
await sel([A]);
await menu("line", "insafter");
e1 = await ev();
check(
  "แทรกหลัง บรรทัดใหม่ 3.40 ถึง 4.00 (ยาวไม่เกินบรรทัดที่เริ่ม 4.00) เลเยอร์ 0 สไตล์เดิม ข้อความว่าง ถูกเลือก",
  e1.length === 8 &&
    e1[A + 1].start === 3400 &&
    e1[A + 1].end === 4000 &&
    e1[A + 1].text === "" &&
    e1[A + 1].style === E0[A].style &&
    (await activeId()) === e1[A + 1].id,
  JSON.stringify(e1[A + 1]),
);
await restore("แทรกหลัง");
await sel([A]);
await menu("line", "insbefore");
e1 = await ev();
check(
  "แทรกก่อนบรรทัด 0.50 เวลาไม่ติดลบ 0.00 ถึง 0.50",
  e1[A].start === 0 && e1[A].end === 500 && e1[A + 1].id === E0[A].id,
  JSON.stringify(e1[A]),
);
await restore("แทรกก่อน");
await sel([A]);
await menu("line", "insafterv");
e1 = await ev();
check(
  "แทรกหลังที่เวลาภาพ เริ่มเฟรม 120 ยาว 3 วินาที",
  e1[A + 1].start === snap(T120.s) && e1[A + 1].end === snap(T120.s + 3000),
  `${e1[A + 1].start} ${e1[A + 1].end}`,
);
await restore("แทรกที่เวลาภาพ");

export { E0, at, A, B, P, D, F, G, C, R, lib, e1, hist, exF, bad, expPost, got, T120, adjWhy };
