// part-2 · ส่วนหนึ่งของ check-subvtools.mjs เนื้อในบล็อก try บรรทัด 283 ถึง 608 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ④ เมนูคลิกขวา
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { at, b, orig, sign, textOf } from "./part-1.mjs";
import {
  FF,
  SHOT,
  TMP,
  c,
  check,
  execFileSync,
  linesOf,
  mouse,
  probe,
  px,
  q,
  readdirSync,
  sleep,
  waitFor,
} from "./head.mjs";

// ④ เมนูคลิกขวา
const rclick = async (sx, sy) => {
  const p = at(sx, sy);
  await mouse("mouseMoved", p.x, p.y);
  await mouse("mousePressed", p.x, p.y, { button: "right", buttons: 2, clickCount: 1 });
  await mouse("mouseReleased", p.x, p.y, { button: "right", buttons: 0, clickCount: 1 });
  await sleep(200);
};
await rclick(150, 100);
const items = await q(
  "return [...document.querySelectorAll('[data-vctx]')].map((x) => x.dataset.vctx + (x.getAttribute('aria-disabled') ? '-' : '')).join(' ');",
);
check(
  "คลิกขวาเปิดเมนู 8 คำสั่งเรียงแบบ Aegisub รีเซ็ตการเลื่อนภาพกดไม่ได้ตอนภาพยังไม่ถูกเลื่อน",
  items === "save copy save-raw copy-raw save-only copy-only coords pan-",
  items,
);
const mr = await q(
  "const r = document.querySelector('[data-vctxmenu]').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, W: innerWidth, H: innerHeight };",
);
check("เมนูอยู่ในจอ", mr.l >= 0 && mr.t >= 0 && mr.r <= mr.W && mr.b <= mr.H, JSON.stringify(mr));
await c.shot(`${SHOT}/6-เมนูคลิกขวา.png`, "[data-vctxmenu]", 10);
await q("window.__subClipOut = []; return 1;");
await c.click("[data-vctx=coords]");
await sleep(150);
check(
  "คัดลอกพิกัด 600,400",
  JSON.stringify(await q("return window.__subClipOut;")) === '["600,400"]' &&
    /คัดลอกพิกัด 600,400 แล้ว/.test(await q("return document.querySelector('[data-vnote]')?.innerText ?? ''")),
);
const shots = [];
for (const [mode, label] of [
  ["save", "มีซับ"],
  ["save-raw", "ไม่มีซับ"],
  ["save-only", "เฉพาะซับ"],
]) {
  await rclick(150, 100);
  await c.click(`[data-vctx=${mode}]`);
  const ok = await waitFor(
    "return document.querySelector('[data-vnote]')?.dataset.vnote === 'ok' && /บันทึกภาพแล้ว/.test(document.querySelector('[data-vnote]').innerText)",
    20000,
  );
  shots.push([label, ok, await q("return document.querySelector('[data-vnote]')?.innerText")]);
  await sleep(100);
}
const files = readdirSync(TMP)
  .filter((f) => f.endsWith(".png"))
  .sort();
check(
  "บันทึกสามแบบ ได้สามไฟล์ข้างหนัง ชื่อนับลำดับไม่ทับกัน",
  shots.every((s) => s[1]) &&
    files.join(" ") === "ฉากตัด (2025)_001_108.png ฉากตัด (2025)_002_108.png ฉากตัด (2025)_003_108.png",
  files.join(" "),
);
if (files.length === 3) {
  const [f1, f2, f3] = files.map((f) => `${TMP}/${f}`);
  const p1 = probe(f1),
    p2 = probe(f2),
    p3 = probe(f3);
  check(
    "ทุกไฟล์ขนาดเต็มของหนัง 640 × 360 แบบเฉพาะซับมีช่องโปร่งใส",
    p1.startsWith("640,360") && p2.startsWith("640,360") && p3 === "640,360,rgba",
    [p1, p2, p3].join(" | "),
  );
  // ป้ายสีเหลืองสไตล์จัดกลางบน (alignment 8) \pos(640,90) ของสคริปต์ 1280 × 720 คือขอบบนของตัวอักษรที่ 320,45 ของภาพ 640 × 360 ตัวอักษรอยู่ใต้จุดนั้น
  const scan = (f) => {
    const raw = [
      ...execFileSync(FF, [
        "-v",
        "error",
        "-i",
        f,
        "-vf",
        "crop=140:12:250:48",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "-",
      ]),
    ];
    let n = 0;
    for (let i = 0; i < raw.length; i += 4)
      if (raw[i] > 200 && raw[i + 1] > 170 && raw[i + 2] < 90 && raw[i + 3] > 200) n++;
    return n;
  };
  const y1 = scan(f1),
    y2 = scan(f2),
    y3 = scan(f3);
  const corner = px(f3, 5, 5),
    corner1 = px(f1, 5, 5);
  check(
    "มีซับเห็นป้ายเหลือง ไม่มีซับไม่เห็น เฉพาะซับเห็นป้ายบนพื้นโปร่งใส มุมภาพของแบบมีซับทึบ",
    y1 > 2 && y2 === 0 && y3 > 2 && corner[3] === 0 && corner1[3] === 255,
    `เหลือง ${y1} ${y2} ${y3} มุม ${corner} ${corner1}`,
  );
  // BUGS ข้อ 124 · สีป้าย (สไตล์ ป้ายในฉาก &H0000E0FF คือ 255,224,0) ต้องตรงสไตล์ เดิมตัวกรองของ ffmpeg บีบสีเหลือ 235,208,16 แบบที่เจอตอนทำ PGS
  const topYellow = (f) => {
    const raw = [
      ...execFileSync(FF, [
        "-v",
        "error",
        "-i",
        f,
        "-vf",
        "crop=140:20:250:44",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "-",
      ]),
    ];
    const m = new Map();
    for (let i = 0; i < raw.length; i += 4)
      if (raw[i + 3] === 255 && raw[i] > 200 && raw[i + 2] < 90) {
        const k = `${raw[i]},${raw[i + 1]},${raw[i + 2]}`;
        m.set(k, (m.get(k) ?? 0) + 1);
      }
    return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  };
  const near2 = (s) => {
    const v = s.split(",").map(Number);
    return v.length === 3 && Math.abs(v[0] - 255) <= 2 && Math.abs(v[1] - 224) <= 2 && v[2] <= 2;
  };
  const c1 = topYellow(f1),
    c3 = topYellow(f3);
  check(
    "ป้ายเหลืองในภาพที่บันทึกแบบมีซับและเฉพาะซับได้สีตรงสไตล์ 255,224,0 ต่างไม่เกินสองหน่วย (เดิม 235,208,16)",
    near2(c1) && near2(c3),
    `มีซับ ${c1} เฉพาะซับ ${c3}`,
  );
}
await q("window.__snapDry = true; return 1;");
for (const mode of ["copy", "copy-raw", "copy-only"]) {
  await rclick(150, 100);
  await c.click(`[data-vctx=${mode}]`);
  await waitFor(
    "return document.querySelector('[data-vnote]')?.dataset.vnote === 'ok' && /คัดลอกภาพแล้ว/.test(document.querySelector('[data-vnote]').innerText)",
    20000,
  );
}
const ls = await q("return window.__lastSnap;");
check(
  "คัดลอกภาพ (ทางลัดไม่แตะคลิปบอร์ด) วาดภาพ 640 × 360 สำเร็จ",
  ls && ls.w === 640 && ls.h === 360 && ls.path === null,
  JSON.stringify(ls),
);
await q("delete window.__snapDry; return 1;");
await c.shot(`${SHOT}/7-แจ้งผล.png`, "[data-vbox]", 8);
check("แจ้งผลสำเร็จหายเองใน 4 วินาที", await waitFor("return !document.querySelector('[data-vnote]')", 6000));

// เลื่อนภาพ ขยาย 200% ลากด้วยล้อเมาส์ แล้วรีเซ็ต
await q("window.__vidLib.setZoom(200); return 1;");
await sleep(600);
const v0 = await q(
  "const v = document.querySelector('[data-vframe]'); return { l: v.scrollLeft, t: v.scrollTop, cw: v.clientWidth, sw: v.scrollWidth, ch: v.clientHeight, sh: v.scrollHeight };",
);
const vb = await c.box("[data-vframe]");
await c.drag(vb.x, vb.y, vb.x - 60, vb.y - 30, { button: "middle", steps: 4 });
await sleep(100);
const v1 = await q("const v = document.querySelector('[data-vframe]'); return { l: v.scrollLeft, t: v.scrollTop };");
check("กดล้อเมาส์ค้างลาก ภาพเลื่อนตาม", v1.l - v0.l === 60 && v1.t - v0.t === 30, JSON.stringify([v0, v1]));
await mouse("mousePressed", vb.x, vb.y, { button: "right", buttons: 2, clickCount: 1 });
await mouse("mouseReleased", vb.x, vb.y, { button: "right", buttons: 0, clickCount: 1 });
await sleep(200);
const panOn = await q("return !document.querySelector('[data-vctx=pan]').getAttribute('aria-disabled');");
await c.click("[data-vctx=pan]");
await sleep(100);
const v2 = await q(
  "const v = document.querySelector('[data-vframe]'); return { l: v.scrollLeft, t: v.scrollTop, cl: (v.scrollWidth - v.clientWidth) / 2, ct: (v.scrollHeight - v.clientHeight) / 2 };",
);
check(
  "รีเซ็ตการเลื่อนภาพ ภาพกลับมากลางกรอบ",
  panOn && Math.abs(v2.l - v2.cl) <= 1 && Math.abs(v2.t - v2.ct) <= 1,
  JSON.stringify(v2),
);
await q("window.__vidLib.setZoom(50); return 1;");
await sleep(300);

// ล้อเมาส์แบบ Aegisub · หมุนเปล่าปรับขนาดภาพ · Ctrl ขยายเนื้อภาพตรงจุดที่ชี้ในกรอบเดิม · Shift เลื่อนภาพ 5 จุดต่อรอบ
const imgSz = () =>
  q(
    "const i = document.querySelector('[data-vframe] .se-vimg > img'); const v = document.querySelector('[data-vframe]').getBoundingClientRect(); return { w: parseFloat(i.style.width), h: parseFloat(i.style.height), bw: Math.round(v.width), bh: Math.round(v.height) };",
  );
const wheel = async (sx, sy, dy, modifiers = 0) => {
  const p = at(sx, sy);
  await mouse("mouseMoved", p.x, p.y);
  await mouse("mouseWheel", p.x, p.y, { deltaX: 0, deltaY: dy, modifiers });
  await sleep(250);
};
await wheel(160, 90, -100);
const w1 = await imgSz();
await wheel(160, 90, 100);
const w2 = await imgSz();
check(
  "หมุนล้อขึ้นไม่กดอะไร ภาพ 50% เป็น 62.5% (400 × 225) หมุนลงกลับ 320 × 180",
  w1.w === 400 && w1.h === 225 && w2.w === 320 && w2.h === 180,
  JSON.stringify([w1, w2]),
);
// ชี้ที่ 240,45 ของภาพ (สามในสี่ของความกว้าง หนึ่งในสี่ของความสูง) แล้วขยายเนื้อภาพ จุดนั้นต้องอยู่ใต้เมาส์ที่เดิม
const frac = (sx, sy) =>
  q(
    `const v = document.querySelector('[data-vframe]'); const i = v.querySelector('.se-vimg > img'); const r = i.getBoundingClientRect(); const vr = v.getBoundingClientRect(); return [(${b.left + sx} - r.left) / r.width, (${b.top + sy} - r.top) / r.height];`,
  );
const f0 = await frac(240, 45);
await wheel(240, 45, -100, 2);
await wheel(240, 45, -100, 2);
const c1 = await imgSz(),
  f1 = await frac(240, 45);
check(
  "Ctrl กับล้อขึ้นสองรอบ เนื้อภาพขยาย 1.125 ยกกำลังสอง กรอบเท่าเดิม 320 × 180",
  c1.w === 405 && c1.h === 228 && c1.bw === 320 && c1.bh === 180,
  JSON.stringify(c1),
);
check(
  "จุดที่ชี้อยู่ใต้เมาส์ที่เดิมหลังขยายเนื้อภาพ",
  Math.abs(f1[0] - f0[0]) < 0.01 && Math.abs(f1[1] - f0[1]) < 0.01,
  JSON.stringify([f0, f1]),
);
const st0 = await q("return document.querySelector('[data-vframe]').scrollTop;");
await wheel(160, 90, 100, 8);
const st1 = await q("return document.querySelector('[data-vframe]').scrollTop;");
check("Shift กับล้อลงหนึ่งรอบ ภาพเลื่อนลง 5 จุด", st1 - st0 === 5, `${st0} → ${st1}`);
await rclick(150, 100);
const panCz = await q("return !document.querySelector('[data-vctx=pan]').getAttribute('aria-disabled');");
await c.click("[data-vctx=pan]");
await sleep(200);
const c2 = await imgSz();
check(
  "เนื้อภาพขยายอยู่ รีเซ็ตการเลื่อนภาพกดได้ กดแล้วเนื้อภาพกลับ 320 × 180",
  panCz && c2.w === 320 && c2.h === 180,
  JSON.stringify(c2),
);

// กล่อง ⓘ ทั้งสามตัดบรรทัดตรงรอยต่อของความหมายที่หน้าต่าง 1280 × 800 (กฎตัดบรรทัดตามความหมาย · พี่กันตีตกกล่องที่แตกบรรทัดละวลี 14 พ.ย. 2569)
// ค่าที่คาดคือจุดตัดที่อ่านแล้วว่าตรงความหมาย ฟอนต์ ความกว้างกล่อง หรือข้อความเปลี่ยน ตัวตรวจแดงให้อ่านจุดตัดใหม่
const esc = async () => {
  await c.send("Input.dispatchKeyEvent", {
    type: "rawKeyDown",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
  });
  await c.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(200);
};
const TIP_VIDEO = [
  "แถบใต้ภาพมีปุ่มถอยหรือเดินทีละเฟรม ⏎ ส่วนช่องกลางบอกเวลากับเลขเฟรม และเป็นสีเข้มเมื่อเป็น keyframe",
  "ตัวเลขมุมขวาบน คือระยะห่างจากเวลาเริ่มและเวลาจบของบรรทัดนี้ ⏎ ถ้าเป็น +0ms แปลว่าภาพอยู่ตรงเวลาเริ่มพอดี",
  "เดินทีละเฟรม คลิกภาพแล้วกดลูกศรซ้ายขวา ⏎ กด Shift ด้วยจะไป keyframe กด Ctrl ด้วยจะไปขอบบรรทัด ⏎ และกด Alt ด้วยจะเดินทีละ 10 เฟรม",
  "คีย์ลัด กด Ctrl+1 เพื่อไปเวลาเริ่ม กด Ctrl+2 เพื่อไปเวลาจบ ⏎ และกด Ctrl+G เพื่อข้ามไปเฟรมหรือเวลาที่พิมพ์",
  "ล้อเมาส์ หมุนบนภาพเพื่อปรับขนาด กด Ctrl ด้วยจะขยายเนื้อภาพ ⏎ ส่วนกด Shift ด้วยหรือกดล้อค้างแล้วลากจะเลื่อนภาพ",
  "AUTO เลือกบรรทัดแล้วภาพไปเวลาเริ่มของบรรทัดนั้นเอง ⏎ ข้อดีไล่ดูบรรทัดได้เร็ว ⏎ ข้อเสียภาพที่ดูค้างไว้จะกระโดดไปเมื่อเลือกบรรทัดใหม่",
  "แนะนำเปิด AUTO ไว้ ตอนจะดูภาพนานค่อยปิด",
];
const TIP_TOOLS = [
  "ใช้ได้ตอนภาพหยุดอยู่ พิกัดนับจากมุมซ้ายบนของภาพ ⏎ ตามความละเอียดของสคริปต์ จึงเป็นตัวเลขชุดเดียวกับใน \\pos",
  "กากบาท (A) ชี้ภาพแล้วเห็นพิกัด ⏎ ดับเบิลคลิกเพื่อย้ายบรรทัดที่เลือกมาตรงนั้น ⏎ ข้อดีดูพิกัดได้ทันที ⏎ ข้อเสียไม่เห็นจุดจับของซับ",
  "ลากจัดตำแหน่ง (S) ลากจุดบนภาพแล้วซับย้ายตาม สี่เหลี่ยมคือ \\pos ⏎ ส่วนวงกลมคือปลายของ \\move และสามเหลี่ยมคือ \\org ⏎ ข้อดีลากหลายบรรทัดพร้อมกันได้ ⏎ ข้อเสียเวลาของจุดใน \\move เปลี่ยนตามภาพที่เห็นตอนลาก",
  "คลิกขวา บันทึกภาพ คัดลอกภาพ หรือคัดลอกพิกัด",
  "แนะนำจัดตำแหน่งด้วยเครื่องมือลาก ส่วนดูพิกัดใช้กากบาท",
];
const TIP_COORD = ["เป็นตัวเลขชุดเดียวกับที่ใส่ใน \\pos ของซับ คัดลอกแล้ววางได้เลย"];
const tipCheck = async (name, sel, want) => {
  const got = await linesOf(q, sel);
  const bad = (got ?? []).filter((l, i) => l !== want[i]);
  check(
    `กล่อง ⓘ ${name} ตัดบรรทัดตรงที่คาดทุกย่อหน้า`,
    !!got && got.length === want.length && !bad.length,
    bad.join(" | ") || `${got?.length} ย่อหน้า`,
  );
};
await esc();
await c.click("[data-vmenu]");
await sleep(300);
await c.click('[data-vmenupanel] [data-info="กรอบวิดีโอ"]');
await sleep(400);
await tipCheck("กรอบวิดีโอ", '.infotip[data-tip="กรอบวิดีโอ"]', TIP_VIDEO);
await esc();
await esc();
await c.click(".se-vtinfo button");
await sleep(400);
await tipCheck("เครื่องมือบนภาพ", '.infotip[data-tip="เครื่องมือบนภาพ"]', TIP_TOOLS);
await esc();
await rclick(150, 100);
await c.click('[data-vctxmenu] [data-info="พิกัด"]');
await sleep(400);
await tipCheck("พิกัด", '.infotip[data-tip="พิกัด"]', TIP_COORD);
await esc();
await esc();

// Esc ปิดเมนู
await rclick(150, 100);
await c.send("Input.dispatchKeyEvent", {
  type: "rawKeyDown",
  key: "Escape",
  code: "Escape",
  windowsVirtualKeyCode: 27,
});
await c.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
check("Esc ปิดเมนูคลิกขวา", await waitFor("return !document.querySelector('[data-vctxmenu]')", 2000));

// ปุ่ม A กลับเป็นกากบาท
await c.click("[data-vframe]");
await c.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "a", code: "KeyA", windowsVirtualKeyCode: 65 });
await c.send("Input.dispatchKeyEvent", { type: "keyUp", key: "a", code: "KeyA", windowsVirtualKeyCode: 65 });
check(
  "กด A ได้เครื่องมือกากบาท",
  await waitFor("return document.querySelector('[data-vtools]')?.dataset.vtools === 'cross'", 2000),
);

// เล่นหนัง ชั้นเครื่องมือกับซับจาก libass หาย หยุดแล้วกลับมา
await c.click("[data-vplay]");
const gone = await waitFor(
  "return document.querySelector('[data-vplay]')?.getAttribute('aria-pressed') === 'true' && !document.querySelector('[data-vtools]') && !document.querySelector('[data-vsubimg]')",
  8000,
);
await sleep(600);
await c.click("[data-vplay]");
const back = await waitFor(
  "return document.querySelector('[data-vplay]')?.getAttribute('aria-pressed') === 'false' && !!document.querySelector('[data-vtools]')",
  8000,
);
check("ระหว่างเล่นชั้นเครื่องมือกับซับภาพนิ่งหาย หยุดแล้วกลับมา", gone && back);
check("หลังทุกขั้น เอกสารไม่ค้างแก้", (await textOf(sign)) === orig);

export {
  rclick,
  items,
  mr,
  shots,
  files,
  ls,
  v0,
  vb,
  v1,
  panOn,
  v2,
  imgSz,
  wheel,
  w1,
  w2,
  frac,
  f0,
  c1,
  f1,
  st0,
  st1,
  panCz,
  c2,
  esc,
  TIP_VIDEO,
  TIP_TOOLS,
  TIP_COORD,
  tipCheck,
  gone,
  back,
};
