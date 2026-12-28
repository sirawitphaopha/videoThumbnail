// part-1 · ส่วนหนึ่งของ check-subvtools.mjs เนื้อในบล็อก try บรรทัด 69 ถึง 282 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ① ตรรกะ · ② เปิดสำเนาหนัง ภาพนิ่งมีซับจริง · ③ กากบาท
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { L, MOVIE, S, SHOT, c, check, mouse, q, sleep, waitFor } from "./head.mjs";

await q("location.reload(); return 1;").catch(() => {});
await sleep(2500);
await q(
  "[...document.querySelectorAll('.side .nav')].find((b) => b.innerText.trim().startsWith('ซับไตเติล'))?.click(); return 1;",
);
await c.ready("__subClear");
await sleep(300);

// ① ตรรกะ
const lib = await q(`const l = ${L};
  const d = { kind: 'ass', styleFormat: ['Name','Fontname','Fontsize','PrimaryColour','SecondaryColour','OutlineColour','BackColour','Bold','Italic','Underline','StrikeOut','ScaleX','ScaleY','Spacing','Angle','BorderStyle','Outline','Shadow','Alignment','MarginL','MarginR','MarginV','Encoding'],
    styles: [{ id: 1, fields: ['Default','Arial','48','&H00FFFFFF','&H000000FF','&H00000000','&H00000000','0','0','0','0','100','100','0','0','1','2','2','2','40','30','36','1'], pre: [], raw: [] }],
    skeleton: [{ k: 'line', t: '[Script Info]', e: '\\n' }, { k: 'line', t: 'PlayResX: 1280', e: '\\n' }, { k: 'line', t: 'PlayResY: 720', e: '\\n' }], events: [] };
  const ev = (text, o = {}) => ({ id: 1, comment: false, layer: 0, start: 0, end: 1000, style: 'Default', actor: '', marginL: 0, marginR: 0, marginV: 0, effect: '', text, ident: null, suffix: '', pre: [], raw: [], ...o });
  const P = (v) => v.x + ',' + v.y;
  return {
    fts: [l.fts(640), l.fts(640.5), l.fts(1/3), l.fts(-0.0001), l.fts(12.3456)].join(' '),
    dstr: l.dStr({ x: 725.9, y: -3.7 }),
    def: P(l.linePosition(d, ev('สวัสดี'))),
    margin: P(l.linePosition(d, ev('ก', { marginL: 100, marginR: 20, marginV: 50 }))),
    an7: P(l.linePosition(d, ev('{\\\\an7}ก'))), an5: P(l.linePosition(d, ev('{\\\\an5}ก'))), an9: P(l.linePosition(d, ev('{\\\\an9}ก'))),
    a6: P(l.linePosition(d, ev('{\\\\a6}ก'))),
    pos: P(l.linePosition(d, ev('{\\\\b1\\\\pos(640.5,90)}ก'))), move: P(l.linePosition(d, ev('{\\\\move(10,20,30,40,100,200)}ก'))),
    mv: JSON.stringify(l.lineMove(ev('{\\\\move(10,20,30,40,100,200)}ก'))), mv4: JSON.stringify(l.lineMove(ev('{\\\\move(10,20,30,40)}ก'))),
    org: P(l.lineOrigin(ev('{\\\\org(5,6)}ก')) ?? { x: 'x', y: 'x' }),
    s1: l.setOverride('สวัสดี', 'pos', '(1,2)'),
    s2: l.setOverride('{\\\\b1\\\\pos(3,4)\\\\i1}ก', 'pos', '(1,2)'),
    s3: l.setOverride('{\\\\move(1,2,3,4)\\\\b1}ก', 'pos', '(9,9)'),
    s4: l.setOverride('{note}ก', 'pos', '(1,2)'),
    s5: l.setOverride('{\\\\t(0,100,\\\\pos(5,5))\\\\fs20}ก{\\\\pos(7,7)}', 'pos', '(1,2)'),
    s6: l.setOverride('{\\\\pos(1,2)}ก', 'move', '(1,2,3,4,0,0)'),
    sh: l.shiftText(d, ev('{\\\\move(10,20,30,40,100,200)\\\\org(5,5)}ก'), { x: 1.5, y: -2 }, l.vStr),
    sh2: l.shiftText(d, ev('{\\\\move(10,20,30,40)}ก'), { x: 1, y: 1 }, l.vStr),
  };`);
check("float_to_string ตัดศูนย์ท้ายแบบ Aegisub", lib.fts === "640 640.5 0.333 -0 12.346", lib.fts);
check("DStr ตัดทศนิยมทิ้งแบบ int ของ C++", lib.dstr === "725,-3", lib.dstr);
check("ตำแหน่งตั้งต้น จัดกลางล่าง ระยะขอบจากสไตล์ (1280 + 40 - 30) / 2 กับ 720 - 36", lib.def === "645,684", lib.def);
check("ระยะขอบของบรรทัดแทนของสไตล์", lib.margin === "680,670", lib.margin);
check(
  "\\an7 \\an5 \\an9 \\a6 (SSA เป็น ASS 8)",
  lib.an7 === "40,36" && lib.an5 === "645,360" && lib.an9 === "1250,36" && lib.a6 === "645,36",
  [lib.an7, lib.an5, lib.an9, lib.a6].join(" "),
);
check("\\pos มาก่อน \\move มาเป็นจุดเริ่ม", lib.pos === "640.5,90" && lib.move === "10,20", lib.pos + " " + lib.move);
check(
  "อ่าน \\move ครบหกค่า ไม่ใส่เวลาเป็น 0",
  lib.mv === '{"p1":{"x":10,"y":20},"p2":{"x":30,"y":40},"t1":100,"t2":200}' && lib.mv4.endsWith('"t1":0,"t2":0}'),
  lib.mv + " " + lib.mv4,
);
check("อ่าน \\org", lib.org === "5,6", lib.org);
check("ใส่ \\pos บรรทัดที่ไม่มีกลุ่มแท็ก ได้กลุ่มใหม่หน้าบรรทัด", lib.s1 === "{\\pos(1,2)}สวัสดี", lib.s1);
check("แทน \\pos เดิมในกลุ่มแรก ต่อท้ายกลุ่ม แท็กอื่นอยู่ครบ", lib.s2 === "{\\b1\\i1\\pos(1,2)}ก", lib.s2);
check("ใส่ \\pos ลบ \\move ทิ้ง", lib.s3 === "{\\b1\\pos(9,9)}ก", lib.s3);
check("กลุ่ม {} ที่ไม่มีแท็กเป็นความเห็น ใส่กลุ่มใหม่หน้า", lib.s4 === "{\\pos(1,2)}{note}ก", lib.s4);
check("แท็กใน \\t กับกลุ่มอื่นไม่ถูกแตะ", lib.s5 === "{\\t(0,100,\\pos(5,5))\\fs20\\pos(1,2)}ก{\\pos(7,7)}", lib.s5);
check("ใส่ \\move ลบ \\pos ทิ้ง", lib.s6 === "{\\move(1,2,3,4,0,0)}ก", lib.s6);
check("ย้ายบรรทัด \\move คงเวลา \\org ย้ายด้วย", lib.sh === "{\\move(11.5,18,31.5,38,100,200)\\org(6.5,3)}ก", lib.sh);
check("ย้ายบรรทัด \\move ที่ไม่มีเวลา ไม่เติมเวลา", lib.sh2 === "{\\move(11,21,31,41)}ก", lib.sh2);

// ② เปิดสำเนาหนัง ภาพนิ่งมีซับจริง
await q(
  "try { localStorage.setItem('se-vauto', '0'); } catch {} window.__subClear(); window.__subOpen(" +
    JSON.stringify(MOVIE) +
    "); return 1;",
);
check(
  "เปิดสำเนาหนังทดสอบ อ่านเวลาเฟรมเสร็จ",
  await waitFor("return / - \\d+$/.test(document.querySelector('[data-vpos]')?.innerText ?? '')", 25000),
);
if (await q("return document.querySelector('[data-vauto]')?.getAttribute('aria-pressed') === 'true'"))
  await c.click("[data-vauto]");
await q("window.__vidLib.setZoom(50); window.__vidLib.seek(108); return 1;");
check(
  "ภาพนิ่งมีซับที่วาดด้วย libass วางทับ",
  await waitFor(
    "return !!document.querySelector('[data-vsubimg][data-vsubnow]') && !document.querySelector('[data-vframe] .vsub')",
    15000,
  ),
);
const res = await q(`return window.__subStyleLib.playRes(${S}.get().doc);`);
// ภาพบนจอ 320 × 180 (50% ของ 640 × 360) · ป้าย \pos(640,90) อยู่กลางบน · บทพูดอยู่กลางล่าง ขอบล่าง 36 ของ 720
const alpha =
  await q(`const im = document.querySelector('[data-vsubimg]'); await im.decode(); const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; const g = cv.getContext('2d'); g.drawImage(im, 0, 0);
  const sx = im.naturalWidth / 320, sy = im.naturalHeight / 180;
  const band = (y0, y1) => { const d = g.getImageData(Math.round(100 * sx), Math.round(y0 * sy), Math.round(120 * sx), Math.max(1, Math.round((y1 - y0) * sy))).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 128) n++; return n; };
  return { top: band(14, 30), mid: band(70, 110), bottom: band(140, 176), w: im.naturalWidth, h: im.naturalHeight };`);
check(
  "ซับป้ายบนอยู่ตรง \\pos(640,90) บทพูดอยู่ล่าง กลางภาพว่าง",
  alpha.top > 20 && alpha.bottom > 20 && alpha.mid === 0,
  JSON.stringify(alpha) + ` PlayRes ${res}`,
);
await c.shot(`${SHOT}/1-ซับจริงบนภาพนิ่ง.png`, "[data-vbox]", 8);

// ③ กากบาท
const b = await c.box("[data-vtools]");
const at = (sx, sy) => ({ x: b.left + sx, y: b.top + sy });
check(
  "ชั้นเครื่องมือเท่าภาพ 320 × 180 เริ่มที่เครื่องมือกากบาท",
  Math.round(b.w) === 320 &&
    Math.round(b.h) === 180 &&
    (await q("return document.querySelector('[data-vtools]').dataset.vtools")) === "cross",
  `${b.w} × ${b.h}`,
);
let p0 = at(80, 45);
await mouse("mouseMoved", p0.x, p0.y);
await sleep(120);
check(
  "พิกัดตรงเมาส์ 80,45 บนจอเป็น 320,180 ของสคริปต์",
  (await q("return document.querySelector('[data-vxtext]')?.textContent")) === "320,180",
);
await mouse("mouseMoved", p0.x, p0.y, { modifiers: 8 });
await sleep(120);
check(
  "กด Shift พิกัดนับจากมุมขวาล่าง 960,540",
  (await q("return document.querySelector('[data-vxtext]')?.textContent")) === "960,540",
);
await c.shot(`${SHOT}/2-กากบาท.png`, "[data-vbox]", 8);
// บรรทัดป้าย \pos(640,90) เป็นบรรทัดที่กำลังแก้ ดับเบิลคลิกที่ 200,60 บนจอ ย้ายไป 800,240
const sign = await q(`return ${S}.get().doc.events.find((e) => e.text.includes('\\\\pos(640,90)'))?.id ?? null;`);
const textOf = (id) => q(`return ${S}.get().doc.events.find((e) => e.id === ${id})?.text;`);
const orig = await textOf(sign);
await q(`${S}.select([${sign}], ${sign}); return 1;`);
const undo0 = await q(`return ${S}.get().undo.length;`);
p0 = at(200, 60);
await mouse("mouseMoved", p0.x, p0.y);
await mouse("mousePressed", p0.x, p0.y, { button: "left", buttons: 1, clickCount: 1 });
await mouse("mouseReleased", p0.x, p0.y, { button: "left", buttons: 0, clickCount: 1 });
await mouse("mousePressed", p0.x, p0.y, { button: "left", buttons: 1, clickCount: 2 });
await mouse("mouseReleased", p0.x, p0.y, { button: "left", buttons: 0, clickCount: 2 });
await sleep(150);
const dbl = await textOf(sign);
check(
  "ดับเบิลคลิกด้วยกากบาท ย้ายบรรทัดไป \\pos(800,240) เป็นการแก้ขั้นเดียว",
  dbl === orig.replace("\\pos(640,90)", "\\pos(800,240)") && (await q(`return ${S}.get().undo.length;`)) === undo0 + 1,
  dbl,
);
await q(`${S}.undo(); return 1;`);
check("เลิกทำ ข้อความกลับเหมือนเดิม", (await textOf(sign)) === orig);

// ปุ่ม S เปลี่ยนเป็นเครื่องมือลาก (คลิกภาพไว้แล้ว)
await c.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "s", code: "KeyS", windowsVirtualKeyCode: 83 });
await c.send("Input.dispatchKeyEvent", { type: "keyUp", key: "s", code: "KeyS", windowsVirtualKeyCode: 83 });
check(
  "กด S ตอนคลิกภาพไว้ ได้เครื่องมือลาก",
  await waitFor("return document.querySelector('[data-vtools]')?.dataset.vtools === 'drag'", 2000),
);
const feats = await q(
  "return [...document.querySelectorAll('[data-vfeat]')].map((g) => g.dataset.vfeat + ':' + g.dataset.vline + (g.dataset.vsel ? '*' : '')).join(' ');",
);
check(
  "จุดจับของสองบรรทัดที่ขึ้นบนภาพ บรรทัดที่เลือกเป็นสีที่เลือก",
  feats.split(" ").length === 2 && feats.includes(`start:${sign}*`),
  feats,
);
await c.shot(`${SHOT}/3-เครื่องมือลาก.png`, "[data-vbox]", 8);
// ลากจุดของป้ายจาก 160,22.5 ไป +30,+10 ได้ \pos(760,130)
const undo1 = await q(`return ${S}.get().undo.length;`);
let s0 = at(160, 22.5);
await c.drag(s0.x, s0.y, s0.x + 30, s0.y + 10, { steps: 6 });
await sleep(150);
const dragged = await textOf(sign);
check(
  "ลากจุด \\pos ด้วยเมาส์ ได้ \\pos(760,130) ทั้งการลากเป็นการแก้ขั้นเดียว",
  dragged === orig.replace("\\pos(640,90)", "\\pos(760,130)") &&
    (await q(`return ${S}.get().undo.length;`)) === undo1 + 1,
  dragged,
);
await sleep(500);
await c.shot(`${SHOT}/4-ลากแล้ว.png`, "[data-vbox]", 8);
await q(`${S}.undo(); return 1;`);
await sleep(150);
s0 = at(160, 22.5);
await c.drag(s0.x, s0.y, s0.x + 30, s0.y + 5, { steps: 6, modifiers: 8 });
await sleep(150);
check(
  "ลากโดยกด Shift เลื่อนแนวนอนอย่างเดียว \\pos(760,90)",
  (await textOf(sign)) === orig.replace("\\pos(640,90)", "\\pos(760,90)"),
  await textOf(sign),
);
await q(`${S}.undo(); return 1;`);
check("เลิกทำ ข้อความกลับเหมือนเดิม", (await textOf(sign)) === orig);

// สลับเป็น \move แล้วลากจุดปลาย เวลาของจุดปลายเป็นเวลาของภาพที่เห็นลบเวลาเริ่มของบรรทัด
await q(`${S}.select([${sign}], ${sign}); return 1;`);
await sleep(100);
await c.click("[data-vtool=movepos]");
await sleep(150);
const exp = await q(
  `const fr = window.__vidLib.rate(); const e = ${S}.get().doc.events.find((x) => x.id === ${sign}); const s = e.start; const t1 = Math.round(fr.timeAt(fr.frameAt(s, 'start')) - s), t2 = Math.round(fr.timeAt(fr.frameAt(s, 'end')) - s), now = Math.round(fr.timeAt(108) - s); return { t1, t2, now };`,
);
const mv = await textOf(sign);
check(
  "ปุ่มสลับ ได้ \\move อยู่กับที่ เวลาปัดเข้าขอบเฟรมตามเวลาเริ่ม",
  mv === orig.replace("\\pos(640,90)", `\\move(640,90,640,90,${exp.t1},${exp.t2})`),
  mv,
);
await sleep(150);
s0 = at(160, 22.5);
await c.drag(s0.x, s0.y, s0.x + 20, s0.y, { steps: 5 });
await sleep(150);
const end = await textOf(sign);
check(
  "จุดปลายวงกลมอยู่บนสุด ลากแล้วได้จุดปลาย 720,90 เวลาปลายเป็นเวลาของภาพ",
  end === orig.replace("\\pos(640,90)", `\\move(640,90,720,90,${exp.t1},${exp.now})`),
  end + ` คาด t2 ${exp.now}`,
);
await sleep(500);
await c.shot(`${SHOT}/5-move-ลูกศร.png`, "[data-vbox]", 8);
await c.click("[data-vtool=movepos]");
await sleep(150);
check("กดสลับอีกครั้ง \\move เป็น \\pos ที่จุดเริ่ม", (await textOf(sign)) === orig);
await q(`${S}.undo(); ${S}.undo(); ${S}.undo(); return 1;`);
check("เลิกทำสามครั้ง กลับเหมือนเดิม", (await textOf(sign)) === orig);

export { lib, res, alpha, b, at, p0, sign, textOf, orig, undo0, dbl, feats, undo1, s0, dragged, exp, mv, end };
