// part-1 · ส่วนหนึ่งของ part-1.mjs เนื้อในบล็อก if บรรทัด 16 ถึง 249 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ข้อ 24 ยังไม่แก้ หน้าครอปละเอียดเปิดได้เฉพาะรูปในโฟลเดอร์ของโปรแกรม ข้ออื่นจึงใช้สำเนาในนั้น แก้แล้วใช้รูปข้างนอกตรง ๆ
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  A,
  B,
  C,
  D,
  G,
  IMG,
  INAPP,
  btn,
  change,
  check,
  clearToasts,
  copyFileSync,
  detail,
  esc,
  id,
  inv,
  item,
  join,
  js,
  linked,
  measure,
  mkdirSync,
  nav,
  nudge,
  pxSave,
  recrop,
  reset,
  rmSync,
  round,
  row,
  say,
  sleep,
  toasts,
  wait,
  want,
} from "./head.mjs";

// ข้อ 24 ยังไม่แก้ หน้าครอปละเอียดเปิดได้เฉพาะรูปในโฟลเดอร์ของโปรแกรม ข้ออื่นจึงใช้สำเนาในนั้น แก้แล้วใช้รูปข้างนอกตรง ๆ
mkdirSync(INAPP, { recursive: true });
let outside = false;
try {
  await reset({ p: A });
  await recrop();
  outside = await detail();
} catch (e) {
  console.log("เปิดหน้าครอปไม่ได้", String(e).slice(0, 160));
}
if (want(24)) check(24, "ครอปละเอียดเปิดรูปที่อยู่นอกโฟลเดอร์ของโปรแกรมได้", outside, outside ? "" : "ขึ้นกำลังเปิดรูปค้าง");
await esc();
const use = (f) => {
  if (outside) return f;
  const t = join(INAPP, f.split(/[\\/]/).pop());
  copyFileSync(f, t);
  return t;
};
const a = use(A),
  b = use(B),
  k = use(C),
  d = use(D);
const cropBox = () =>
  js(
    "(()=>{const b=document.querySelector('[data-crop] .cropbox').getBoundingClientRect(),i=document.querySelector('[data-crop] .stage img').getBoundingClientRect();return {y:+((b.y-i.y)/i.height).toFixed(3),r:+(b.width/b.height).toFixed(3)}})()",
  );
const temp = (n) => {
  const t = join(outside ? IMG : INAPP, n);
  copyFileSync(C, t);
  return t;
};

await item(3, async () => {
  await reset({ p: a });
  const base = measure((await linked("tall")).file);
  check(3, "ครอปแบบปกติ วงกลมยังกลม (ตัวคุม)", round(base), say(base));
  await recrop();
  await detail();
  await nudge("top", "10", 25);
  await nudge("bottom", "-10", 25);
  await pxSave();
  const m = measure((await linked("tall")).file);
  check(3, "ครอปละเอียดเป็นสี่เหลี่ยมจัตุรัส วงกลมยังกลม ปกไม่ถูกยืด", round(m), say(m));
  check(3, "ปกได้สัดส่วนตามกรอบที่ลาก", Math.abs(m.w / m.h - 1) < 0.01, say(m));
  // เปิดหน้าครอปปกติอีกครั้ง กรอบต้องอยู่ที่เดิม ตัวอย่างไม่ยืด · เลือกแบบปกแล้วกลับเป็น 2 : 3
  await recrop();
  const b1 = await cropBox(),
    pv = await js(
      "(()=>{const r=document.querySelector('[data-previews] .pv').getBoundingClientRect();return r.width/r.height})()",
    );
  check(
    3,
    "เปิดครอปใหม่ กรอบจัตุรัสเดิมยังอยู่ ตัวอย่างเป็นจัตุรัส",
    Math.abs(b1.r - 1) < 0.03 && Math.abs(b1.y - 0.1667) < 0.02 && Math.abs(pv - 1) < 0.03,
    { ...b1, ตัวอย่าง: +pv.toFixed(3) },
  );
  await btn("ตัดขอบ 2 : 3");
  await sleep(400);
  const b2 = await cropBox();
  check(3, "เลือกตัดให้พอดี กรอบกลับเป็น 2 : 3", Math.abs(b2.r - 2 / 3) < 0.02, b2);
  await esc();
  await reset(null, { p: k, g: { x: 0, y: 0.0833, w: 1, h: 0.8333 } });
  await recrop();
  await detail();
  await nudge("left", "10", 60);
  await pxSave();
  const w = measure((await linked("wide")).file);
  check(3, "ปกนอนครอปละเอียดไม่ใช่ 16 : 9 วงกลมยังกลม", round(w) && w.w > w.h, say(w));
});
await item(4, async () => {
  await reset({ p: b, g: { rotate: 90 } });
  await change(a);
  await detail();
  await pxSave();
  const l = await linked("tall"),
    m = measure(l.file);
  check(4, "เปลี่ยนรูปแล้วครอปละเอียด ไม่หมุนตามรูปเก่า", l.geo?.rotate === 0 && round(m), `หมุน ${l.geo?.rotate} ${say(m)}`);
  // หมุนขวาแล้วพลิกในหน้าครอปปกติ ต่อด้วยครอปละเอียดเต็มรูป จุดกลางวงกลมต้องอยู่ตรงที่เห็น
  for (const [name, press, x, y] of [
    ["หมุนขวา", ["หมุนขวา"], 0.6875, 0.25],
    ["หมุนขวาแล้วพลิก", ["หมุนขวา", "พลิกซ้ายขวา"], 0.3125, 0.25],
  ]) {
    await reset({ p: a });
    await change(d);
    for (const t of press) {
      await btn(t);
      await sleep(250);
    }
    await detail();
    const st = await js("document.querySelector('[data-pxc-stat]').textContent");
    await btn("เต็มสูง");
    await btn("ชิดขวา");
    await nudge("left", "-10", 60);
    await pxSave();
    const q = measure((await linked("tall")).file);
    check(
      4,
      `${name}แล้วครอปละเอียด ได้ตามที่หมุนไว้`,
      round(q) && Math.abs(q.x - x) < 0.02 && Math.abs(q.y - y) < 0.02,
      `${say(q)} กลาง ${q.x.toFixed(3)} ${q.y.toFixed(3)} · ${st.slice(0, 30)}`,
    );
  }
});
await item(5, async () => {
  await reset({ p: a });
  const t = temp("หาย5.png");
  await change(t);
  await detail();
  rmSync(t);
  await pxSave();
  check(
    5,
    "บันทึกครอปละเอียดไม่สำเร็จ หน้าครอปยังอยู่ให้ลองใหม่",
    await js("!!document.querySelector('[data-pxc]')"),
    (await toasts()).join(" / "),
  );
  // รูปกลับมาแล้วกดบันทึกอีกครั้ง ต้องสำเร็จโดยไม่ต้องลากใหม่
  copyFileSync(C, t);
  if (await js("!!document.querySelector('[data-pxc]')")) await pxSave();
  const l5 = await linked("tall");
  check(
    5,
    "กดบันทึกซ้ำหลังรูปกลับมา สำเร็จและหน้าครอปปิด",
    l5.source === t && !(await js("!!document.querySelector('[data-pxc]')")),
    l5.source.split("\\").pop(),
  );
  await esc();
});
await item(6, async () => {
  await reset({ p: a }, { p: b });
  const w0 = await linked("wide");
  await change(k);
  await detail();
  await pxSave();
  const w1 = await linked("wide"),
    t1 = await linked("tall");
  check(6, "เปลี่ยนปกตั้งแล้วปกตั้งเป็นรูปใหม่ (ตัวคุม)", t1.source === k, t1.source.split("\\").pop());
  check(
    6,
    "เปลี่ยนปกตั้งด้วยรูปแนวนอน ปกนอนยังเป็นรูปเดิม",
    w1?.source === w0.source,
    `${w0.source.split("\\").pop()} → ${w1?.source.split("\\").pop()}`,
  );
});
await item(7, async () => {
  await reset({ p: a });
  await inv("link_open_row", { id });
  await js("location.reload()").catch(() => {});
  await sleep(2500);
  const g0 = JSON.stringify((await row()).tall.geo);
  await nav("จับคู่ปก");
  await sleep(900);
  const sel = `document.querySelector('[data-link-row="${id}"]')`;
  if (!(await wait(sel))) throw new Error("ตารางไม่มีแถวของหนังทดสอบ");
  const t = temp("หาย7.png");
  await js(`window.__pickImage=${JSON.stringify(t)}`);
  await js(`${sel}.querySelector('[data-link-change]').click()`);
  await wait("document.querySelector('[data-crop] .cropbox')");
  await js("window.__pickImage=undefined");
  await sleep(1500);
  // หน้าครอปทำรูปเสร็จก่อน แล้วไฟล์หายตอนผูก
  await clearToasts();
  rmSync(t, { force: true });
  await js("document.querySelector('[data-use]').click()");
  await sleep(2500);
  const t7 = await toasts();
  check(
    7,
    "ผูกรูปไม่ผ่าน ขึ้นข้อความข้อเดียว ไม่สั่งครอปต่อ",
    t7.length === 1 && t7[0].includes("ใช้รูปนี้ไม่ได้"),
    t7.join(" / ") || "เงียบ",
  );
  const r = await row();
  check(
    7,
    "รูปใหม่ใช้ไม่ได้ ค่าครอปของรูปเดิมไม่เปลี่ยน",
    r.tall.path !== t && JSON.stringify(r.tall.geo) === g0,
    `กว้าง ${r.tall.geo?.w}`,
  );
  await esc();
});
await item(8, async () => {
  await reset({ p: a });
  await recrop();
  await sleep(800);
  await inv("link_row_update", { id, patch: { skip: true } });
  await clearToasts(); // แถวหายระหว่างเปิดหน้าครอป
  await js("document.querySelector('[data-use]').click()");
  await sleep(2200);
  const t = await toasts(),
    e = await js("document.querySelector('[data-use-err]')?.textContent ?? ''");
  check(8, "กดใช้ค่านี้แล้วพัง มีข้อความบอก", t.length > 0 || !!e, [...t, e].filter(Boolean).join(" / ") || "เงียบ");
  await esc();
});
await item(9, async () => {
  await reset({ p: k, g: { x: 0.05, y: 0.1, w: 0.3, h: 0.6667 } });
  await inv("link_open_row", { id });
  await inv("link_set_crop", {
    id,
    orient: "wide",
    geo: G({ x: 0.1, y: 0.3, w: 0.6, h: 0.5, aspect: "wide" }),
    format: null,
    quality: null,
  });
  const box = () =>
    js(
      "(()=>{const b=document.querySelector('[data-crop] .cropbox').getBoundingClientRect(),i=document.querySelector('[data-crop] .stage img').getBoundingClientRect();return {x:+((b.x-i.x)/i.width).toFixed(3),w:+(b.width/i.width).toFixed(3)}})()",
    );
  const near = (p, x, w) => Math.abs(p.x - x) < 0.02 && Math.abs(p.w - w) < 0.02;
  await recrop();
  const t = await box();
  check(9, "เปิดมาได้ค่าครอปปกตั้งที่เก็บไว้ (ตัวคุม)", near(t, 0.05, 0.3), t);
  await btn("ปกนอน 16");
  await sleep(1500);
  const w = await box();
  check(9, "สลับไปปกนอน ได้ค่าครอปปกนอนที่เก็บไว้ ซ้าย 0.1 กว้าง 0.6", near(w, 0.1, 0.6), w);
  await esc();
});
await item(10, async () => {
  const s = (await inv("get_settings")).settings,
    f = s.posterFormat === "png" ? "jpg" : "png";
  await reset({ p: a, f, q: 55 });
  await recrop();
  const on = await js(
    "[...document.querySelectorAll('.dlg .seg button')].filter((x)=>/^(JPG|PNG)$/.test(x.textContent.trim())&&(x.classList.contains('on')||x.getAttribute('aria-pressed')==='true')).map((x)=>x.textContent.trim())",
  );
  check(
    10,
    `ปกเก็บเป็น ${f.toUpperCase()} เปิดครอปใหม่ยังเลือก ${f.toUpperCase()}`,
    on.join() === f.toUpperCase(),
    on.join() || "ไม่มีปุ่มที่เลือก",
  );
  await esc();
});

export { outside, use, a, b, k, d, cropBox, temp };
