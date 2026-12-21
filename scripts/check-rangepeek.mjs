// ตัวตรวจภาพตอนชี้เส้นเวลาในหน้าต่างเลือกช่วงแตกเฟรม (BUGS ข้อ 175.1 175.2) รันกับระบบจำลองหน้าโปรแกรมบนเว็บ
// ① มีที่เว้นเหนือเส้นเวลาไว้ให้ภาพ ภาพไม่ทับข้อความวิธีใช้ ② ชี้ปลายซ้ายปลายขวาสุด ภาพไม่ล้นกรอบเนื้อหาของหน้าต่าง ไม่โดนตัด
// ③ ระหว่างรอภาพขึ้นกล่องขนาดเท่าภาพพร้อมตัวหมุน ④ ตอนไม่ชี้มีกรอบเส้นประบอกว่าภาพจะขึ้นตรงนี้
// ใช้: npx vite --port 1420 (หรือโหมดพัฒนาที่เปิดอยู่) แล้ว node scripts/check-rangepeek.mjs [โฟลเดอร์ภาพ] · SHOTS=1 ถ่ายภาพ
// แบ่งเป็นส่วนในโฟลเดอร์ check-rangepeek/ (BUGS ข้อ 936) part-1 · part-2
import { b, check, errs, fail, p, pass, readFileSync, sleep } from "./check-rangepeek/part-1.mjs";
import "./check-rangepeek/part-2.mjs";

// ---------- 175.28 175.32 เส้นบอกตำแหน่งเฟรม ----------
await p.mouse.move(10, 10);
await sleep(300);
const mk = await p.evaluate(() =>
  [...document.querySelectorAll("[data-rangedlg] [data-wtl]")].map((w) => {
    const m = w.querySelector("[data-wtlmark]"),
      r = w.querySelector("[data-wtlrange]");
    if (!m) return null;
    const mb = m.getBoundingClientRect(),
      rb = r ? r.getBoundingClientRect() : null,
      bb = w.querySelector("[data-wtlbar]").getBoundingClientRect();
    return {
      n: Number(m.dataset.wtlmark),
      a: Number((r?.dataset.wtlrange ?? "-1-").split("-")[0]),
      dx: rb ? Math.round(mb.left + mb.width / 2 - rb.left) : null,
      w: Math.round(mb.width),
      up: Math.round(bb.top - mb.top),
      down: Math.round(mb.bottom - bb.bottom),
    };
  }),
);
check(
  "175.28 175.45 ตอนไม่ได้ชี้ ทั้งสองเส้นมีเส้นหลักตรงจุดที่กด ห่างหัวช่วงราว 1 วินาที (20 ถึง 61 เฟรม) ไม่ใช่หัวช่วงซ้ายสุด",
  mk.length === 2 && mk.every((x) => x && x.n - x.a >= 20 && x.n - x.a <= 61) && mk[1].dx > 10,
  JSON.stringify(mk),
);
const restCap = await p.evaluate(() => document.querySelector("[data-rangedlg] [data-wtlrest] b")?.textContent ?? "");
check("175.45 ภาพที่ค้างเป็นเฟรมตรงเส้นหลัก บอกว่าเป็นจุดที่เลือก", restCap.includes("จุดที่เลือก"), restCap);
check(
  "175.32 เส้นบอกเฟรมกว้าง 4 จุด ยาวเลยเส้นขึ้นลงอย่างละ 6 จุด",
  mk.every((x) => x && x.w === 4 && x.up === 6 && x.down === 6),
  JSON.stringify(mk),
);
const nb28 = await (await p.$$("[data-rangedlg] [data-wtlbar]"))[1].boundingBox();
await p.mouse.move(nb28.x + nb28.width * 0.3, nb28.y + nb28.height / 2);
await sleep(250);
const hv = await p.evaluate(() => {
  const w = document.querySelectorAll("[data-rangedlg] [data-wtl]")[1];
  const h = w.querySelector("[data-wtlhover]")?.getBoundingClientRect();
  return {
    mark: !!w.querySelector("[data-wtlmark]"),
    hx: h ? Math.round(h.left + h.width / 2) : null,
    w: h ? Math.round(h.width) : null,
  };
});
check(
  "175.28 ตอนชี้ เส้นย้ายไปตรงจุดที่ชี้ เส้นบอกเฟรมเริ่มหายไป",
  !hv.mark && hv.hx != null && Math.abs(hv.hx - Math.round(nb28.x + nb28.width * 0.3)) <= 2 && hv.w === 4,
  JSON.stringify(hv),
);
await p.mouse.move(10, 10);
await sleep(200);
// ---------- 175.42 เมาส์อยู่ใต้เส้นตรงแถวตัวเลขเวลา ภาพตอนชี้ขึ้นเหมือนชี้บนเส้น ----------
await p.mouse.move(nb28.x + nb28.width * 0.6, nb28.y + nb28.height + 10);
await sleep(250);
const p42 = await p.evaluate(() => !!document.querySelector("[data-rangedlg] [data-wtlpeek]"));
check("175.42 เมาส์อยู่ใต้เส้น 10 จุดตรงแถวตัวเลขเวลา ภาพตอนชี้ขึ้น", p42);
await p.mouse.move(10, 10);
await sleep(200);
// ---------- 175.43 ชี้จุดใหม่บนเส้นทั้งเรื่องที่ภาพยังไม่มา ขึ้นกล่องรอ ไม่เอาภาพของจุดอื่นที่ใกล้ที่สุดมาแทน ----------
const ob43 = await (await p.$$("[data-rangedlg] [data-wtlbar]"))[0].boundingBox();
await p.mouse.move(ob43.x + ob43.width * 0.83, ob43.y + ob43.height / 2);
await sleep(120);
const w43 = await p.evaluate(() => {
  const k = document.querySelector("[data-rangedlg] [data-wtlpeek]");
  return k ? { wait: !!k.querySelector("[data-wtlwait]"), img: !!k.querySelector("img") } : null;
});
check(
  "175.43 ชี้จุดใหม่ที่ภาพยังไม่มา ขึ้นกล่องรอพร้อมตัวหมุน ไม่มีภาพของจุดอื่นมาแทน",
  !!w43 && w43.wait && !w43.img,
  JSON.stringify(w43),
);
await p.mouse.move(10, 10);
await sleep(200);
// ---------- 175.29 175.30 175.31 ----------
const misc = await p.evaluate(() => {
  const rest = document.querySelector("[data-rangedlg] [data-wtlrest]"),
    band = document.querySelector("[data-rangedlg] [data-wtlband]"),
    grd = document.querySelector("[data-rangedlg]");
  const bs = getComputedStyle(band);
  return {
    restTitle: rest?.getAttribute("title") ?? null,
    bandBorder: bs.borderTopWidth + " " + bs.borderTopStyle,
    bandRadius: bs.borderTopLeftRadius,
    grdPadTop: getComputedStyle(grd).paddingTop,
  };
});
check("175.29 ภาพที่ค้างไม่มีกล่องคำบอกของ Windows ที่ขึ้นทับภาพ", misc.restTitle == null, JSON.stringify(misc));
check(
  "175.30 ที่ว่างของภาพมีเส้นกรอบ 1 จุด มุมเหลี่ยม",
  misc.bandBorder === "1px solid" && misc.bandRadius === "0px",
  JSON.stringify(misc),
);
check("175.31 ไม่เว้นที่เพิ่มใต้หัวหน้าต่าง", misc.grdPadTop === "0px", JSON.stringify(misc));
// ---------- 175.41 กดกลางแถบสีแล้วปล่อยโดยไม่ลาก ช่วงย้ายไปรอบจุดที่กด ----------
const g41 = await p.evaluate(() => {
  const e = document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[1];
  const r = e.getBoundingClientRect();
  return { x: r.left + r.width * 0.75, y: r.top + r.height / 2, rng: e.dataset.wtlrange };
});
await p.mouse.move(g41.x, g41.y);
await p.mouse.down();
await sleep(60);
await p.mouse.up();
await sleep(400);
const r41 = await p.evaluate(() => document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[1].dataset.wtlrange);
check(
  "175.41 กดค่อนขวาของแถบสีแล้วปล่อยโดยไม่ลาก ช่วงย้ายไปรอบจุดที่กด",
  r41 !== g41.rng && Number(r41.split("-")[0]) > Number(g41.rng.split("-")[0]),
  g41.rng + " → " + r41,
);
// ---------- 175.33 175.37 175.38 เส้นแบ่งของหน้าดูหนัง ภาพหนังมุมเหลี่ยม เส้นใต้แถบชื่อโปรแกรมกับเส้นขอบขวาของเมนูซ้าย ----------
const lines = await p.evaluate(() => {
  const cs = (sel, prop) => {
    const e = document.querySelector(sel);
    return e ? getComputedStyle(e)[prop] : null;
  };
  return {
    titlebar: cs(".titlebar", "borderBottomWidth"),
    side: cs(".side", "borderRightWidth"),
    wtop: cs("[data-watch].wp > .wtop", "borderBottomWidth"),
    topInTitle: !!document.querySelector(".titlebar [data-wtopbar]"),
    wbar: cs("[data-watch].wp > .wbar", "borderTopWidth"),
    wframe: cs("[data-watch] .wframe", "borderTopLeftRadius"),
  };
});
check(
  "175.6 เส้นใต้แถบชื่อโปรแกรมกับเส้นขอบขวาของเมนูซ้ายกลับมาแล้ว",
  lines.titlebar === "1px" && lines.side === "1px",
  JSON.stringify(lines),
);
check(
  "175.33 175.37 หน้าดูหนังมีเส้นแบ่งใต้หัวและเหนือแถบปุ่มล่าง",
  (lines.wtop === "1px" || (lines.topInTitle && lines.titlebar === "1px")) && lines.wbar === "1px",
  JSON.stringify(lines),
);
// หัวหน้าดูหนังย้ายเข้าแถบชื่อโปรแกรมแล้ว เส้นใต้หัวคือเส้นใต้แถบชื่อโปรแกรม
check("175.38 กรอบภาพหนังของหน้าดูหนังมุมเหลี่ยม", lines.wframe === "0px", JSON.stringify(lines));
// ---------- 175.33 175.40 หน้าเฟรม เส้นแบ่งใต้หัว กดชื่อหนังเลือกเรื่องใหม่ได้ ----------
await p.click("[data-rangego]");
await sleep(1200);
const gt = await p.evaluate(() => {
  const t = document.querySelector("[data-grab].gp > .gtop");
  const n = document.querySelector("[data-gname]");
  return {
    line: t ? getComputedStyle(t).borderBottomWidth : null,
    dd: !!n?.querySelector("button"),
    scenesBtn: !!document.querySelector("[data-gempty-scenes]"),
  };
});
check("175.33 หน้าเฟรมมีเส้นแบ่งใต้หัว", gt.line === "1px", JSON.stringify(gt));
check("175.40 ชื่อหนังบนหัวหน้าเฟรมกดเลือกเรื่องใหม่ได้", gt.dd, JSON.stringify(gt));
if (gt.dd) {
  await p.click("[data-gname] button");
  await sleep(300);
  const opts = await p.evaluate(() =>
    [...document.querySelectorAll("[role=option]")].map((o) => o.textContent.trim()).slice(0, 4),
  );
  check(
    "175.40 กดชื่อหนังแล้วขึ้นรายการ เลือกไฟล์จากเครื่องกับหนังบนชั้นวาง",
    opts.length >= 2 && opts[0].includes("เลือกไฟล์จากเครื่อง"),
    JSON.stringify(opts),
  );
  await p.keyboard.press("Escape");
  await sleep(200);
}
check(
  "175.39 ไม่มีปุ่มดูฉากทั้งเรื่องที่แคลร์ใส่เอง",
  !gt.scenesBtn &&
    !readFileSync("src/pages/framegrab/GrabParts.tsx", "utf8").replace(/\r\n/g, "\n").includes("data-gempty-scenes"),
);
check("ไม่มีข้อผิดพลาดของหน้า", errs.length === 0, errs.join(" | ").slice(0, 200));
await b.close();
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
