// part-3 · ส่วนหนึ่งของ check-stage4.mjs บรรทัด 444 ถึง 719 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ⑥ หน้าจอ ทุกสถานะในสเปกข้อ 7
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { DIR, IMG, c, check, existsSync, inv, join, q, shot, sleep, waitScan } from "./part-1.mjs";
import "./part-2.mjs";

// =====================================================================  ⑥ หน้าจอ ทุกสถานะในสเปกข้อ 7
await inv("set_settings", { patch: { outputFormat: "mkv", originalAfter: "keep" } });
await inv("poster_clear");
await c.evaluate("location.reload()");
await sleep(1500);
await waitScan();
// เมนูซ้ายยังวาดไม่เสร็จตอนเครื่องโหลดหน้าใหม่ช้า รอปุ่มขึ้นก่อน · ชื่อปุ่มอ่านจาก textContent เมนูพับอยู่ก็หาเจอ
const posterNav =
  "[...document.querySelectorAll('[data-navbar] button')].find((b) => b.querySelector('.navtxt')?.textContent.trim() === 'ใส่โปสเตอร์')";
for (let i = 0; i < 100 && !(await c.evaluate(`!!${posterNav}`)); i++) await sleep(100);
await c.evaluate(`${posterNav}.click()`);
await sleep(500);
const page = () =>
  q(`return { blocked: document.querySelector('[data-start]')?.title ?? '', start: document.querySelector('[data-start]')?.innerText, startWait: document.querySelector('[data-start]')?.classList.contains('btn-wait'),
  movie: document.querySelector('[data-card=movie]')?.innerText ?? '', poster: document.querySelector('[data-card=poster]')?.innerText ?? '', result: document.querySelector('[data-card=result]')?.innerText ?? '', newName: (document.querySelector('[data-newname] input')?.value ?? '') + (document.querySelector('[data-newname] .ext')?.textContent ?? ''),
  run: ((document.querySelector('[data-run]')?.innerText ?? '') + ' ' + (document.querySelector('[data-run] .runtxt')?.title ?? '')).trim(), crop: !!document.querySelector('[data-crop]') }`);
let s = await page();
await shot("01-ยังไม่มีอะไร.png", ".main");
check("ยังไม่ได้ใส่อะไร ปุ่มกดไม่ได้ บอกว่าขาดไฟล์หนัง", s.startWait && s.blocked === "ยังกดไม่ได้ ใส่ไฟล์หนังก่อน", s.blocked);

const drop = (path, zone) =>
  c.evaluate(
    `(() => { const r = document.querySelector('[data-drop=${zone}]').getBoundingClientRect(); window.__posterDrop([${JSON.stringify(path)}], (r.left + 20) * devicePixelRatio, (r.top + 20) * devicePixelRatio); })()`,
  );
await drop(join(DIR, "หนังเก่า.wmv"), "movie");
await sleep(400);
s = await page();
await shot("02-วางผิดชนิด.png", "[data-card=movie]", 8);
await sleep(1500);
// คำเปลี่ยน 15 พ.ย. 2569 ให้บอกทางไปต่อ (usePosterFiles.ts) ข้อนี้เคยรอคำเดิม "ใช้ไม่ได้" ตกมาตั้งแต่นั้น (BUGS ข้อ 157 แก้ 24 พ.ย. 2569)
const WMV_MSG = "ไฟล์ .wmv ต้องแปลงเป็น MKV หรือ MP4 ก่อน";
const still = (await page()).movie.includes(WMV_MSG);
check(
  "วางไฟล์ผิดชนิด ช่องแดง ไฟล์ .wmv ต้องแปลงเป็น MKV หรือ MP4 ก่อน ค้างไว้จนกว่าจะวางใหม่",
  s.movie.includes(WMV_MSG) && still && (await q("return !!document.querySelector('[data-drop=movie].bad')")),
  s.movie,
);

await c.evaluate("window.__posterOver('poster')");
await sleep(200);
await shot("03-ลากค้างเหนือช่อง.png", "[data-card=poster]", 8);
check(
  "ลากไฟล์ค้างเหนือช่อง ช่องเป็นสีชมพู ปล่อยเมาส์เพื่อใส่รูปนี้",
  (await page()).poster.includes("ปล่อยเมาส์เพื่อใส่รูปนี้") &&
    (await q("return !!document.querySelector('[data-drop=poster].over')")),
);
await c.evaluate("window.__posterOver(null)");

const orchard = join(DIR, "ไฟล์เดิม", "The Last Orchard (2022).mp4");
await drop(orchard, "movie");
await sleep(1200);
s = await page();
await shot("04-ใส่ไฟล์หนังแล้ว ยังไม่มีรูป.png", ".main");
check(
  "ใส่ไฟล์หนังแล้ว การ์ด 1 บอกชื่อ ขนาด ความยาว ความละเอียด · ยังไม่มีรูป ปุ่มบอก ใส่รูปโปสเตอร์ก่อน",
  s.movie.includes("The Last Orchard (2022).mp4") &&
    s.movie.includes("1280 × 720") &&
    s.blocked === "ยังกดไม่ได้ ใส่รูปโปสเตอร์ก่อน",
  s.blocked,
);

// วางรูปแนวนอน · หน้าต่างครอปขึ้นเอง
await drop(join(IMG, "wide.jpg"), "poster");
await sleep(1500);
const dlg = () =>
  q(`const d = document.querySelector('[data-crop]'); if (!d) return null; const b = d.querySelector('.cropbox');
  return { head: d.closest('.dlg').querySelector('h4').innerText, size: d.querySelector('[data-size]')?.innerText ?? '', box: b ? [b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight] : null,
    small: d.querySelector('[data-small]')?.innerText ?? '', table: [...d.querySelectorAll('[data-qtable] tbody tr')].map((r) => r.innerText.split('\\t')[1]), previews: [...d.querySelectorAll('[data-previews] .pv')].map((v) => getComputedStyle(v).backgroundColor) }`);
await sleep(600);
let d = await dlg();
await shot("05-หน้าต่างครอป.png", ".dlg");
check(
  "วางรูปแล้วหน้าต่างครอปขึ้นเอง บอกชื่อรูป ขนาด รูปแนวนอน 16 : 9 · กรอบ 2 : 3 อยู่กลางภาพ",
  s &&
    d &&
    d.head.includes("wide.jpg") &&
    d.head.includes("1920 × 1080") &&
    d.head.includes("รูปแนวนอน 16 : 9") &&
    Math.abs(d.box[2] / d.box[3] - 2 / 3) < 0.02 &&
    Math.abs(d.box[0] + d.box[2] / 2 - 260) < 3,
  JSON.stringify(d?.box),
);
check(
  "บอกขนาดรูปที่ได้ 720 × 1080 px กับขนาดไฟล์จริง · ตารางคุณภาพ 100 90 75 50 ยิ่งต่ำยิ่งเล็ก",
  d.size.includes("720 × 1080 px") && d.table.length === 4,
  d.size.split("\n")[0] + " · " + d.table.join(" "),
);

// ลากกรอบ ลากมุม ล้อเมาส์ แถบซูม
const bx = await c.box("[data-crop] .cropbox");
await c.send("Input.dispatchMouseEvent", { type: "mousePressed", x: bx.x, y: bx.y, button: "left", clickCount: 1 });
await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: bx.x + 80, y: bx.y, button: "left", buttons: 1 });
await c.send("Input.dispatchMouseEvent", {
  type: "mouseReleased",
  x: bx.x + 80,
  y: bx.y,
  button: "left",
  clickCount: 1,
});
await sleep(200);
const afterMove = (await dlg()).box;
const hd = await c.box("[data-crop] .hd.se");
await c.send("Input.dispatchMouseEvent", { type: "mousePressed", x: hd.x, y: hd.y, button: "left", clickCount: 1 });
await c.send("Input.dispatchMouseEvent", {
  type: "mouseMoved",
  x: hd.x - 40,
  y: hd.y - 60,
  button: "left",
  buttons: 1,
});
await c.send("Input.dispatchMouseEvent", {
  type: "mouseReleased",
  x: hd.x - 40,
  y: hd.y - 60,
  button: "left",
  clickCount: 1,
});
await sleep(200);
const afterCorner = (await dlg()).box;
await c.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: bx.x, y: bx.y, deltaX: 0, deltaY: -120 });
await sleep(200);
const afterWheel = (await dlg()).box;
const zoomTxt = await q(
  "return [...document.querySelectorAll('[data-crop] .small')].map(e => e.innerText).find(t => /^\\d+%$/.test(t))",
);
check(
  "ลากกรอบแล้วกรอบเลื่อน ลากมุมแล้วกรอบย่อ ยังล็อก 2 : 3 · หมุนล้อเมาส์แล้วซูม",
  afterMove[0] > d.box[0] + 60 &&
    afterCorner[2] < afterMove[2] &&
    Math.abs(afterCorner[2] / afterCorner[3] - 2 / 3) < 0.02 &&
    afterWheel[2] < afterCorner[2],
  `${d.box} → ${afterMove} → ${afterCorner} → ${afterWheel} · ซูม ${zoomTxt}`,
);

// หมุน พลิก กลับเป็นแบบเดิม
await c.evaluate("[...document.querySelectorAll('[data-crop] button')].find(b => b.innerText === 'หมุนขวา').click()");
await sleep(300);
const rot = await q("return document.querySelector('[data-crop] .stage img').style.transform");
await c.evaluate("[...document.querySelectorAll('[data-crop] button')].find(b => b.innerText === 'พลิกซ้ายขวา').click()");
await sleep(300);
const flip = await q("return document.querySelector('[data-crop] .stage img').style.transform");
await shot("06-หมุนขวาและพลิก.png", ".dlg");
await c.evaluate(
  "[...document.querySelectorAll('[data-crop] button')].find(b => b.innerText === 'กลับเป็นแบบเดิม').click()",
);
await sleep(400);
const reset = await dlg();
check(
  "หมุนขวา พลิกซ้ายขวา แล้วกดกลับเป็นแบบเดิม กรอบกลับมาอยู่กลางซูม 100%",
  rot.includes("rotate(90deg)") && flip.includes("scaleX(-1)") && JSON.stringify(reset.box) === JSON.stringify(d.box),
  `${rot} → ${flip}`,
);

// เติมขอบ สีดำ
await c.evaluate(
  "[...document.querySelectorAll('[data-crop] .seg button')].find(b => b.innerText === 'เติมขอบ').click()",
);
await sleep(250);
await c.evaluate("document.querySelector('[data-pads] [aria-label=\"สีขอบ ดำ\"]').click()");
await sleep(700);
const padv = await dlg();
await shot("07-เติมขอบสีดำ.png", ".dlg");
check(
  "เลือกเติมขอบ มีปุ่มสีขอบ 3 สี เลือกดำแล้วตัวอย่างเป็นขอบดำ",
  padv.previews.every((b) => b === "rgb(0, 0, 0)") && !padv.box,
  padv.previews.join(" "),
);
await c.evaluate(
  "[...document.querySelectorAll('[data-crop] .seg button')].find(b => b.innerText === 'ตัดให้พอดี 2 : 3').click()",
);
await sleep(250);

// PNG แล้วกลับเป็น JPG คุณภาพ 50
await c.evaluate("[...document.querySelectorAll('[data-crop] .seg button')].find(b => b.innerText === 'PNG').click()");
await sleep(900);
const pngv = await q("return document.querySelector('[data-crop]').innerText");
await shot("08-PNG.png", ".dlg");
check(
  "เลือก PNG บอกว่าไม่ลดคุณภาพ ไฟล์ใหญ่กว่า JPG ไม่มีแถบปรับคุณภาพ",
  pngv.includes("PNG ไม่ลดคุณภาพ") && /ใหญ่กว่า JPG/.test(pngv) && !pngv.includes("คุณภาพ JPG"),
);
await c.evaluate("[...document.querySelectorAll('[data-crop] .seg button')].find(b => b.innerText === 'JPG').click()");
await sleep(900);
const kb90 = (await dlg()).size;
await c.evaluate("document.querySelector('[data-crop] [aria-label=\"คุณภาพ JPG\"]').focus()");
await c.key("Home");
await sleep(900);
const kb50 = (await dlg()).size;
const num = (t) => {
  const m = t.match(/ราว ([\d.]+) (KB|MB)/);
  return m ? Number(m[1]) * (m[2] === "MB" ? 1024 : 1) : NaN;
};
await shot("09-คุณภาพ50.png", ".dlg");
check(
  "เลื่อนคุณภาพ JPG ลงเหลือ 50% ขนาดไฟล์ที่บอกเล็กลงทันที",
  num(kb50) < num(kb90),
  `${kb90.split("\n")[0]} → ${kb50.split("\n")[0]}`,
);
await c.key("End");
await c.key("ArrowLeft");
await c.key("ArrowLeft");
await sleep(600);

// ใช้รูปนี้
await c.evaluate("document.querySelector('[data-use]').click()");
await sleep(1200);
s = await page();
await shot("10-ใส่รูปแล้ว.png", ".main");
check(
  "กดใช้รูปนี้ การ์ด 2 ขึ้นรูปที่จะแนบ 720 × 1080 · บอกว่ารูปไม่ใช่ 2 : 3 · การ์ด 3 ขึ้นชื่อไฟล์ใหม่ · ปุ่มกดได้",
  !s.crop &&
    s.poster.includes("720 × 1080 px") &&
    s.poster.includes("ครอป") &&
    !s.poster.includes("รูปนี้เป็นแนวนอน") &&
    s.newName === "The Last Orchard (2022).mkv" &&
    !s.startWait &&
    s.start === "ห่อเป็น MKV พร้อมโปสเตอร์",
  s.start,
);

// รูปเล็กเกิน
await drop(join(IMG, "small.jpg"), "poster");
await sleep(1800);
d = await dlg();
await shot("11-รูปเล็กเกิน.png", ".dlg");
check(
  "รูปเล็กเกิน บอกขนาดส่วนที่ครอปจริง ปกอาจเบลอ ปุ่มใช้ต่อ เปลี่ยนรูป",
  d.small.includes("ครอปเหลือ 300 × 450 px") &&
    d.small.includes("ปกอาจเบลอ") &&
    d.small.includes("ใช้ต่อ") &&
    d.small.includes("เปลี่ยนรูป"),
  d.small.split("\n")[0],
);
await c.evaluate("[...document.querySelectorAll('[data-small] button')].find(b => b.innerText === 'ใช้ต่อ').click()");
await sleep(200);
check("กดใช้ต่อ คำเตือนรูปเล็กหาย", !(await dlg()).small);
await c.evaluate("[...document.querySelectorAll('.dlg button')].find(b => b.innerText === 'ยกเลิก').click()");
await sleep(300);

// HEIC ของพี่กัน · ใช้รูปแรกที่มี IMG_4149 เครื่อง รพ. 5712 × 4284 · IMG_6960 เครื่องบ้าน รูปแนวตั้ง ถอดแล้วหมุนตามกล้องได้ 3024 × 4032 (13 ธ.ค. 2569 · BUGS ข้อ 500)
const [heicName, heicSize] = [
  ["IMG_4149.HEIC", "5712 × 4284"],
  ["IMG_6960.HEIC", "3024 × 4032"],
].find(([n]) => existsSync(join(IMG, n))) ?? ["IMG_4149.HEIC", "5712 × 4284"];
const heic = join(IMG, heicName);
if (existsSync(heic)) {
  await drop(heic, "poster");
  for (let i = 0; i < 60 && !(await dlg()); i++) await sleep(250);
  for (let i = 0; i < 60 && !(await dlg())?.size.startsWith("ได้รูปขนาด"); i++) await sleep(250);
  await sleep(300);
  d = await dlg();
  const txt = await q("return document.querySelector('[data-crop]')?.innerText ?? ''");
  await shot("12-HEIC.png", ".dlg");
  check(
    `รูป HEIC จากไอโฟน ${heicName} ได้ความละเอียดเต็ม ${heicSize} แปลงเป็น JPG ให้ก่อนแนบ`,
    d && d.head.includes(heicSize) && txt.includes(".heic→.jpg") && txt.includes("แปลงเป็น JPG ตามที่เลือกก่อนแนบ"),
    d?.head.split("\n").join(" "),
  );
  await c.evaluate("[...document.querySelectorAll('.dlg button')].find(b => b.innerText === 'ยกเลิก').click()");
  await sleep(300);
}

// ส่งออก MP4 มีซับที่ต้องเตือน (ดาวเหนือที่ย้ายไปไฟล์เดิมแล้ว)
await drop(join(DIR, "ไฟล์เดิม", "ดาวเหนือ (2023).mkv"), "movie");
await sleep(1200);
// คำเตือนอยู่ในหน้าต่างซ้อน หกกรอบขนาดเท่าเดิมทั้งก่อนกับหลังเลือก MP4 (BUGS ข้อ 57 พี่กัน "มัน 6 กรอบ ต้องขนาดเท่ากันตลอด")
const frames = () =>
  q(
    "return [...document.querySelectorAll('[data-poster-page] .three > .card')].map(c => { const r = c.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); }).join(' ')",
  );
const f0 = await frames();
await c.evaluate("[...document.querySelectorAll('.seg button')].find(b => b.innerText === 'MP4').click()");
await sleep(600);
const warn = await q("return document.querySelector('.dlg [data-mp4warn]')?.closest('.dlg')?.innerText ?? ''");
const f1 = await frames();
await shot("13-MP4มีซับที่ต้องเตือน.png", ".dlg");

export {
  posterNav,
  page,
  s,
  drop,
  WMV_MSG,
  still,
  orchard,
  dlg,
  d,
  bx,
  afterMove,
  hd,
  afterCorner,
  afterWheel,
  zoomTxt,
  rot,
  flip,
  reset,
  padv,
  pngv,
  kb90,
  kb50,
  num,
  heicName,
  heicSize,
  heic,
  frames,
  f0,
  warn,
  f1,
};
