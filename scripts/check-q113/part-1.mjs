// part-1 · ส่วนหนึ่งของ check-q113.mjs เนื้อในบล็อก try บรรทัด 143 ถึง 472 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { MOVIE, S, SHOT, c, check, doc, esc, nav, q, size, sleep, tb, waitFor } from "./head.mjs";

await q("location.reload(); return 1;").catch(() => {});
await sleep(3000);
// เมนูซ้ายพับไว้ก่อน (สภาพที่พี่กันใช้) ไล่คำใต้ไอคอนทีหลัง
const wasMini = await q("return document.querySelector('.side')?.classList.contains('mini-nav')");

/* ---------------------------------------------------------------- 116 117 เมนูซ้าย */
if (!wasMini) {
  await c.click(".navtoggle");
  await sleep(600);
}
const sb = await q(`const navs = [...document.querySelectorAll('.side .nav')];
  return navs.map((n) => { const r = n.getBoundingClientRect(), w = n.querySelector('.naven'), cnt = n.querySelector('.count'), svg = n.querySelector('svg');
    const wr = w?.getBoundingClientRect(), cr = cnt?.getBoundingClientRect(), sr = svg?.getBoundingClientRect();
    return { en: w?.innerText ?? '', op: w ? getComputedStyle(w).opacity : '0', h: Math.round(r.height), nw: Math.round(r.width), ww: wr ? Math.ceil(w.scrollWidth) : 0, wl: wr ? Math.round(wr.left - r.left) : 0, wr: wr ? Math.round(r.right - wr.right) : 0,
      overCnt: !!(wr && cr && !(cr.bottom <= wr.top || cr.top >= wr.bottom || cr.right <= wr.left || cr.left >= wr.right)), iconAbove: !!(wr && sr && sr.bottom <= wr.top + 1) }; });`);
const words = sb.map((x) => x.en).join(" ");
check(
  "เมนูพับ คำอังกฤษใต้ไอคอนครบทุกปุ่ม",
  // เมนูเพิ่มได้เรื่อย ๆ ดูว่าทุกปุ่มมีคำ ไม่จดรายชื่อ
  sb.length > 16 && sb.every((x) => /^[A-Za-z ]+$/.test(x.en)),
  words,
);
check(
  "คำขึ้นชัด (ทึบเต็ม) ทุกปุ่มตอนพับ",
  sb.every((x) => x.op === "1"),
  sb.map((x) => x.op).join(" "),
);
check(
  "คำไม่ล้นปุ่ม ทุกคำกว้างไม่เกินปุ่ม",
  sb.every((x) => x.ww <= x.nw && x.wl >= 0 && x.wr >= 0),
  sb.map((x) => `${x.en} ${x.ww}/${x.nw}`).join(" "),
);
check(
  "คำอยู่ใต้ไอคอน ไม่ทับจุดตัวเลข",
  sb.every((x) => x.iconAbove && !x.overCnt),
  sb
    .filter((x) => !x.iconAbove || x.overCnt)
    .map((x) => x.en)
    .join(" ") || "ครบ",
);
const miniH = sb[0].h;
check(
  "ปุ่มเมนูตอนพับสูงเท่ากันทุกปุ่ม",
  sb.every((x) => x.h === miniH),
  sb.map((x) => x.h).join(" "),
);
await c.shotRect(`${SHOT}/01-เมนูพับคำใต้ไอคอน.png`, 0, 30, 70, 760);
await c.click(".navtoggle");
await sleep(600);
const wide = await q(
  `return [...document.querySelectorAll('.side .nav')].map((n) => { const w = n.querySelector('.naven'); return [getComputedStyle(w).visibility, Math.round(n.getBoundingClientRect().height), n.classList.contains('sub')]; })`,
);
// ตอนกางสูง 42 มาแต่เดิม (ระยะบนล่าง 9 กับบรรทัด 24) ตอนพับต้องเท่ากัน กดย่อขยายแล้วปุ่มไม่กระโดด
check(
  "เมนูกาง ซ่อนคำอังกฤษ ปุ่มสูงเท่าตอนพับ ไม่กระโดด",
  // เมนูย่อยตอนกางเตี้ยกว่าเมนูหลักโดยตั้งใจ (mi-guide.css .nav.sub)
  wide.every(([v, h, sub]) => v === "hidden" && (sub ? h < miniH && miniH - h <= 2 : h === miniH)),
  `พับ ${miniH} กาง ${JSON.stringify(wide.slice(0, 3))}`,
);
const gear = await q(
  "return document.querySelector('.side .nav[aria-label=\"ตั้งค่า\"] svg path')?.getAttribute('d') ?? ''",
);
check(
  "ไอคอนตั้งค่าในเมนูซ้ายเป็นฟันเฟือง",
  ["M18.86 10.16", "M9.671 4.136"].some((d) => gear.startsWith(d)),
  gear.slice(0, 12),
);
await c.shotRect(`${SHOT}/02-ไอคอนฟันเฟือง.png`, 0, 30, 210, 600);
if (wasMini) {
  await c.click(".navtoggle");
  await sleep(600);
}

/* ---------------------------------------------------------------- 113 หน้าแก้ซับ */
await nav("ซับไตเติล");
await c.ready("__subClear");
await sleep(400);
await q(
  `try { localStorage.setItem('se-vauto', '0'); } catch {} window.__subClear(); window.__subOpen(${JSON.stringify(MOVIE)}); return 1;`,
);
check(
  "เปิดสำเนาหนังทดสอบ อ่านเวลาเฟรมเสร็จ",
  await waitFor("return / - \\d+$/.test(document.querySelector('[data-vpos]')?.innerText ?? '')", 25000),
);
if (await q("return document.querySelector('[data-vauto]')?.getAttribute('aria-pressed') === 'true'"))
  await c.click("[data-vauto]");
await q("window.__vidLib.setZoom(0); return 1;");
await sleep(500);
const hEnc = await q(
  "const u = document.querySelector('[data-se-undo]').getBoundingClientRect().height, e = document.querySelector('[data-se-tools] .se-enc .dd').getBoundingClientRect().height, t = document.querySelector('[data-se-tools]').getBoundingClientRect().height; return [Math.round(u), Math.round(e), Math.round(t)];",
);
check("ปุ่มรหัสอักษรสูงเท่าปุ่มเลิกทำ แถวบนเตี้ยลงจาก 44", hEnc[0] === hEnc[1] && hEnc[2] <= 39, hEnc.join(" "));

// ผังแถวเหนือตารางสามขนาด ไม่มีปุ่มซ้อน ไม่ล้น ปุ่มที่เห็นกับในเมนูรวมกันครบ 18
for (const [w, h] of [
  [1280, 800],
  [1600, 852],
  [1920, 1032],
]) {
  await size(w, h);
  const lay =
    await q(`const g = document.querySelector('[data-se-gridbar]'); const rs = [...g.querySelectorAll('button, .se-gslot, .seg')].filter((b) => !b.closest('.menu')).map((b) => b.getBoundingClientRect()).filter((r) => r.width > 0);
    let overlap = 0; for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b = rs[j]; if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) { const inA = b.left >= a.left && b.right <= a.right && b.top >= a.top && b.bottom <= a.bottom, inB = a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom; if (!inA && !inB) overlap++; } }
    const bar = document.querySelector('[data-mainbar]'); const shown = Number(bar.dataset.tbshown);
    return { compact: !!document.querySelector('[data-se-cmds][data-compact]'), shown, more: !!document.querySelector('[data-tb-more]'), overlap, over: g.scrollWidth - g.clientWidth, right: Math.round(g.getBoundingClientRect().right), vw: innerWidth, barRight: Math.round([...bar.children].reduce((m, k) => Math.max(m, k.getBoundingClientRect().right), 0)), barEnd: Math.round(bar.getBoundingClientRect().right) };`);
  let hidden = 0;
  if (lay.more) {
    await c.click("[data-tb-more]");
    await sleep(250);
    hidden = await q("return document.querySelectorAll('[data-tbm]').length");
    const pr = await q(
      "const r = document.querySelector('[data-tb-morepanel]').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), Math.round(r.left), Math.round(r.right), innerHeight, innerWidth]",
    );
    check(`${w} × ${h} เมนูปุ่มอื่นอยู่ในจอ`, pr[0] >= 0 && pr[1] <= pr[4] && pr[2] >= 0 && pr[3] <= pr[5], pr.join(" "));
    const y0 = Math.max(0, pr[0] - 12),
      x0 = 60;
    await c.shotRect(
      `${SHOT}/03-แถวคำสั่ง-${w}-เมนูปุ่มอื่น.png`,
      x0,
      y0,
      Math.min(w, pr[3] + 40) - x0,
      Math.min(h, pr[1] + 70) - y0,
    );
    await esc();
  }
  check(
    `${w} × ${h} แถวเหนือตารางไม่มีปุ่มซ้อน ไม่ล้น ปุ่มในแถบไม่เลยขอบแถบ`,
    lay.overlap === 0 && lay.over <= 0 && lay.right <= lay.vw && lay.barRight <= lay.barEnd + 1,
    JSON.stringify(lay),
  );
  check(
    `${w} × ${h} ปุ่มย่อที่เห็น ${lay.shown} กับในเมนู ${hidden} รวมครบ 18`,
    lay.shown + hidden === 18,
    `${lay.shown} + ${hidden}${lay.compact ? " (ปุ่มคำสั่งเหลือไอคอน)" : ""}`,
  );
  if (w === 1920)
    check("1920 × 1032 ปุ่มย่อขึ้นครบ 18 ปุ่ม ปุ่มคำสั่งมีชื่อ", lay.shown === 18 && !lay.more && !lay.compact, JSON.stringify(lay));
  await c.shot(`${SHOT}/04-แถวคำสั่ง-${w}.png`, "[data-se-gridbar]", 6);
}
await size(1280, 800);

// ทุกปุ่มในแถบทำงาน
const ev0 = await q(
  `const d = ${S}.get().doc; const e = d.events.find((x) => !x.comment && x.start === 500); ${S}.select([e.id], e.id); return { id: e.id, start: e.start, end: e.end };`,
);
await sleep(300);
await tb("jump");
check("ข้ามไปยัง เปิดหน้าต่างข้ามไปยังเฟรมหรือเวลา", await waitFor("return !!document.querySelector('[data-vjump-go]')", 3000));
await esc();
const z0 = await q("return window.__vidLib.get().zoom");
await tb("zoomin");
await sleep(250);
const z1 = await q("return window.__vidLib.get().zoom");
await tb("zoomout");
await sleep(250);
const z2 = await q("return window.__vidLib.get().zoom");
check("ซูมเข้าออกทีละ 12.5% จากพอดีกรอบ", z0 === 0 && z1 > 0 && Math.abs(z1 - z2 - 12.5) < 0.01, `${z0} ${z1} ${z2}`);
await q("window.__vidLib.setZoom(0); return 1;");
await q("window.__vidLib.seek(60); return 1;");
await sleep(300);
await tb("jumpstart");
await sleep(300);
const fr = await q(
  `const r = window.__vidLib.rate(); return [window.__vidLib.get().pos, r.frameAt(${ev0.start}, 'start'), r.frameAt(${ev0.end}, 'end')];`,
);
await tb("jumpend");
await sleep(300);
const pe = await q("return window.__vidLib.get().pos");
check(
  "ภาพไปเฟรมแรกกับเฟรมสุดท้ายของบรรทัด (Ctrl+1 Ctrl+2)",
  fr[0] === fr[1] && pe === fr[2],
  `${fr[0]}=${fr[1]} ${pe}=${fr[2]}`,
);
await q("window.__vidLib.seek(30); return 1;");
await sleep(300);
const before = await doc();
await tb("snapstart");
await sleep(250);
const snapped = await q(
  `const e = ${S}.get().doc.events.find((x) => x.id === ${ev0.id}); return [e.start, Math.round(window.__vidLib.rate().timeAt(30, 'start'))];`,
);
check("สอดเวลาเริ่มกับภาพ เวลาเริ่มเป็นเฟรมที่เห็น", Math.abs(snapped[0] - snapped[1]) <= 10, snapped.join(" "));
await q(`${S}.undo(); return 1;`);
await tb("snapend");
await sleep(250);
check("สอดเวลาจบกับภาพ แก้เอกสาร", (await doc()) !== before);
await q(`${S}.undo(); return 1;`);
await tb("visible");
await sleep(250);
const vis = await q(`return ${S}.get().sel.length`);
check("เลือกบรรทัดที่ขึ้นบนภาพ", vis >= 1, vis);
await q(`${S}.select([${ev0.id}], ${ev0.id}); return 1;`);
await sleep(200);
await tb("snapscene");
await sleep(250);
const sc = (await doc()) !== before;
await q(`${S}.undo(); return 1;`);
await tb("toframe");
await sleep(250);
const tf = (await doc()) !== before;
await q(`${S}.undo(); return 1;`);
check("สอดเวลาไปยังฉาก กับเลื่อนไปยังเฟรมปัจจุบัน แก้เอกสาร เลิกทำแล้วเหมือนเดิม", sc && tf && (await doc()) === before);
for (const [id, sel, name] of [
  ["styles", "[data-style-mgr]", "จัดการสไตล์"],
  ["shift", "[data-shift-run]", "เลื่อนเวลา"],
  ["translate", "[data-translate]", "ตัวช่วยแปล"],
  ["resample", "[data-resample]", "เปลี่ยนความละเอียด"],
  ["post", "[data-post]", "ปรับเวลาทั้งไฟล์"],
]) {
  await tb(id);
  check(`ปุ่ม${name} เปิดหน้าต่าง`, await waitFor(`return !!document.querySelector('${sel}')`, 3000));
  await esc();
}
const tag0 = await q(
  "return document.querySelector('[data-se-gridbar] .seg button[aria-pressed=\"true\"], [data-se-gridbar] .seg .on')?.innerText",
);
await tb("tagcycle");
await sleep(150);
const tag1 = await q(
  "return document.querySelector('[data-se-gridbar] .seg button[aria-pressed=\"true\"], [data-se-gridbar] .seg .on')?.innerText",
);
await tb("tagcycle");
await sleep(150);
await tb("tagcycle");
await sleep(150);
const tag3 = await q(
  "return document.querySelector('[data-se-gridbar] .seg button[aria-pressed=\"true\"], [data-se-gridbar] .seg .on')?.innerText",
);
check("สลับการแสดงแท็ก วนสามแบบแล้วกลับที่เดิม ปุ่มแท็กในตารางตาม", tag0 !== tag1 && tag3 === tag0, `${tag0} ${tag1} ${tag3}`);

// หน้าต่างคุณสมบัติสคริปต์
await tb("props");
check("คุณสมบัติสคริปต์ เปิดหน้าต่าง", await waitFor("return !!document.querySelector('[data-props]')", 3000));
await sleep(450); // รอหน้าต่างค่อย ๆ ขึ้นจนทึบ ไม่งั้นภาพเห็นของข้างหลังทะลุ
// ป้ายช่องทุกป้ายอยู่บรรทัดเดียว (เดิม รายละเอียดการอัปเดต ยาวเกินช่อง 104 จุด ตกบรรทัดแล้วโดนกระจายแบบไทยจนตัวอักษรถ่าง)
const lbl = await q(
  "return [...document.querySelectorAll('[data-props] .se-prf .se-dlbl')].map((l) => { const s = document.createElement('span'); s.style.whiteSpace = 'nowrap'; s.textContent = l.innerText.trim(); l.appendChild(s); const w = s.getBoundingClientRect().width; s.remove(); return [l.innerText.trim(), Math.round(l.getBoundingClientRect().height), Math.ceil(w), Math.floor(l.clientWidth)]; })",
);
check(
  "ป้ายช่องในหน้าต่างคุณสมบัติอยู่บรรทัดเดียวทุกป้าย ข้อความไม่ยาวเกินช่อง",
  lbl.length >= 8 && lbl.every((x) => x[1] <= 24 && x[2] <= x[3]),
  JSON.stringify(lbl.filter((x) => x[1] > 24 || x[2] > x[3])),
);
await c.shot(`${SHOT}/05-คุณสมบัติสคริปต์.png`, ".dlg", 8);
const pv = await q(
  "const g = (k) => document.querySelector(`[data-pr=\"${k}\"]`)?.value; return { title: g('Title'), px: g('PlayResX'), py: g('PlayResY'), ycc: document.querySelector('[data-props] .dd')?.innerText };",
);
check("ช่องอ่านค่าจากไฟล์ PlayRes 1280 × 720", pv.px === "1280" && pv.py === "720", JSON.stringify(pv));
const d0 = await doc();
await c.click("[data-pr-ok]");
await sleep(250);
check("กดตกลงโดยไม่แก้ เอกสารเหมือนเดิมทุกไบต์ (ไม่เขียนค่าตั้งต้นลงไฟล์แบบ Aegisub)", (await doc()) === d0);
await tb("props");
await waitFor("return !!document.querySelector('[data-props]')", 3000);
await q(
  "const i = document.querySelector('[data-pr=\"Title\"]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'ชื่อทดสอบชุด113'); i.dispatchEvent(new Event('input', { bubbles: true })); return 1;",
);
await c.click('[data-pr-video="ycc"]');
await waitFor("return /TV\\.|PC\\.|None/.test(document.querySelector('[data-props] .dd')?.innerText ?? '')", 8000);
const ycc = await q("return document.querySelector('[data-props] .dd')?.innerText");
await c.click("[data-pr-ok]");
await sleep(300);
const info = await q(
  `const d = ${S}.get().doc; const L = window.__subStyleLib; return [L.infoGet(d, 'Title'), L.infoGet(d, 'YCbCr Matrix')];`,
);
check(
  "แก้หัวเรื่องกับ YCbCr จากวิดีโอ เขียนลงหัวไฟล์",
  info[0] === "ชื่อทดสอบชุด113" && info[1] === ycc && /^(TV|PC)\.(601|709)|None$/.test(ycc ?? ""),
  `${info.join(" ")} ปุ่ม ${ycc}`,
);
await q(`${S}.undo(); return 1;`);
check("เลิกทำครั้งเดียว คืนทั้งหน้าต่าง", (await doc()) === d0);
// ช่องที่ไฟล์ไม่มี ใส่แล้วลบต้องได้หัวไฟล์เดิม · ช่องที่มีอยู่ (หัวเรื่อง) ใส่ค่าว่างแล้วบรรทัดหายไป
const put = await q(
  "const L = window.__subStyleLib; const d = window.__subEdit.get().doc; const k = 'Update Details'; const a = L.infoPut(d, k, 'x'); const b = L.infoPut(a, k, ''); const t = L.infoPut(d, 'Title', ''); return [L.infoGet(d, k), L.infoGet(a, k), L.infoGet(b, k), JSON.stringify(b.skeleton) === JSON.stringify(d.skeleton), L.infoGet(d, 'Title') !== null, L.infoGet(t, 'Title'), d.skeleton.length - t.skeleton.length];",
);
check(
  "infoPut ค่าว่างลบบรรทัดแบบ SetScriptInfo ช่องใหม่ใส่แล้วลบได้หัวไฟล์เดิม ช่องเดิมลบได้",
  put[0] === null && put[1] === "x" && put[2] === null && put[3] === true && put[4] && put[5] === null && put[6] === 1,
  JSON.stringify(put),
);

// ปุ่มตั้งค่า พาไปหน้าตั้งค่า แล้วกลับมาหน้าแก้ซับ เอกสารยังเปิดอยู่
await tb("options");
check(
  "ปุ่มตั้งค่า พาไปหน้าตั้งค่า",
  await waitFor("return getComputedStyle(document.querySelector('[data-pageslot=settings]')).display !== 'none'", 5000),
);
await nav("ซับไตเติล");
await c.ready("__subClear");
await sleep(500);
check(
  "กลับหน้าแก้ซับ เอกสารเดิมยังเปิดอยู่",
  await q("return !!document.querySelector('[data-se-gridbar]') && !!window.__subEdit.get().doc"),
);

// แถบเลื่อนเวลา
const sl = await q(
  "const s = document.querySelector('[data-vslider]'), b = document.querySelector('[data-vbar]'); const r = s.getBoundingClientRect(), rb = b.getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width, bw: rb.width, max: Number(s.getAttribute('aria-valuemax')), keys: s.querySelectorAll('.se-vskey').length, kl: window.__vidLib.keys().list.length };",
);
check(
  "แถบเลื่อนกว้างเท่าแถบใต้ภาพ ขีด keyframe ครบ",
  Math.abs(sl.w - sl.bw) <= 1 && sl.keys === sl.kl && sl.max > 0,
  JSON.stringify(sl),
);
const at = (f) => sl.x + 5 + (f * (sl.w - 10)) / sl.max + 0.5;
await c.send("Input.dispatchMouseEvent", { type: "mousePressed", x: at(40), y: sl.y, button: "left", clickCount: 1 });
await c.send("Input.dispatchMouseEvent", {
  type: "mouseReleased",
  x: at(40),
  y: sl.y,
  button: "left",
  clickCount: 1,
});
await sleep(300);

export {
  wasMini,
  sb,
  words,
  miniH,
  wide,
  gear,
  hEnc,
  ev0,
  z0,
  z1,
  z2,
  fr,
  pe,
  before,
  snapped,
  vis,
  sc,
  tf,
  tag0,
  tag1,
  tag3,
  lbl,
  pv,
  d0,
  ycc,
  info,
  put,
  sl,
  at,
};
