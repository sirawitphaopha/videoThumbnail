// part-1 · ส่วนหนึ่งของ check-rangepeek.mjs บรรทัด 1 ถึง 324 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี 175.14 ภาพตอนชี้เรียลไทม์ขึ้น ภาพใกล้ที่สุดแทนไปก่อน ถอดเฉพาะจุดล่าสุด · 175.3 175.4 175.9 สองเส้น เวลากำกับ เส้นคีย์เฟรม ปุ่มจับ · 175.10 ขีดตรงจุดที่ชี้ · 175.11 กดค้างที่แถบสีแล้วลาก ช่วงเลื่อนตาม ความยาวเท่าเดิม เส้นไม่เลื่อนหนีระหว่างลาก · 175.12 ลากบนเส้นทั้งเรื่อง เส้นล่างเลื่อนตามต่อเนื่อง ช่วงอยู่กลางเส้นล่างทุกจังหวะ ไม่กระโดดทีละก้อน
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { createRequire } from "module";
import { mkdirSync, readFileSync } from "fs";
const require = createRequire(new globalThis.URL("../check-rangepeek.mjs", import.meta.url).href);
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = require("playwright");
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
const OUT = process.argv[2] ?? "docs/report-2026-11-30/เส้นเวลาเลือกช่วง";
const SHOTS = !!process.env.SHOTS;
if (SHOTS) mkdirSync(OUT, { recursive: true });
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${info ? `  · ${info}` : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MOVIE = "D:\\หนัง\\ฉากตัด (2025).mkv";

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on("pageerror", (e) => errs.push(String(e)));
await p.goto(URL);
await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
await p.waitForTimeout(2200);
await p.evaluate(() =>
  [...document.querySelectorAll("[data-navbar] button")]
    .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ดูหนัง")
    ?.click(),
);
await sleep(500);
await p.evaluate((m) => window.__watchOpen(m, null, 30_000), MOVIE);
await sleep(1500);
// ภาพตอนชี้ช้าลง 1.5 วินาทีตั้งแต่ก่อนเปิดหน้าต่าง (ภาพที่ถอดล่วงหน้าก็ช้าด้วย) จะได้เห็นกล่องรอกับภาพใกล้ที่สุดแทนไปก่อน (สลับคำตอบของ grab_peek ผ่าน __fxOver ของระบบจำลอง เป็นภาพสีทึบตามเวลา)
await p.evaluate(() => {
  window.__fxOver = {
    ...window.__fxOver,
    grab_peek: (a) =>
      new Promise((ok) =>
        setTimeout(() => {
          const c = document.createElement("canvas");
          c.width = 192;
          c.height = 108;
          const g = c.getContext("2d");
          g.fillStyle = `hsl(${Math.round(a.t * 7) % 360} 45% 40%)`;
          g.fillRect(0, 0, 192, 108);
          g.fillStyle = "#fff";
          g.font = "20px sans-serif";
          g.fillText(`${a.t.toFixed(1)} s`, 12, 60);
          ok(c.toDataURL("image/png"));
        }, 1500),
      ),
  };
});
await p.click("[data-wgrab]");
await sleep(400);
check("กดแตกเฟรมแล้วขึ้นหน้าต่างเลือกช่วง", !!(await p.$("[data-rangedlg]")));
const box = async (sel) =>
  p
    .$eval(sel, (e) => {
      const r = e.getBoundingClientRect();
      return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height };
    })
    .catch(() => null);
await sleep(300);
const hint = await box("[data-rangedlg] [data-wtlband]");
const rest0 = await p.evaluate(() => {
  const e = document.querySelector("[data-rangedlg] [data-wtlrest]:not([aria-hidden])");
  return e
    ? {
        t: e.querySelector("b")?.textContent ?? "",
        wait: !!e.querySelector("[data-wtlwait] .spinner"),
        img: !!e.querySelector("img"),
      }
    : null;
});
check(
  "175.15 175.45 ตอนไม่ชี้ ที่ว่างขึ้นภาพตรงเส้นหลักค้างไว้ (ระหว่างรอภาพมีตัวหมุน) บอกเวลากับคำว่าจุดที่เลือก",
  !!rest0 && /จุดที่เลือก/.test(rest0.t) && (rest0.img || rest0.wait),
  JSON.stringify(rest0),
);
const help = await box("[data-range-help]");
const bar = await box("[data-rangedlg] [data-wtlbar]");
check(
  "④ มีที่ว่างเหนือเส้นเวลา สูงพอใส่ภาพ 135 จุด อยู่ใต้ข้อความวิธีใช้ ไม่ทับกัน",
  !!hint && !!help && !!bar && hint.h >= 134 && hint.t >= help.b - 0.5 && hint.b <= bar.t,
  JSON.stringify({ hint, helpBottom: help?.b, barTop: bar?.t }),
);
if (SHOTS)
  await p.screenshot({
    path: `${OUT}/1-ยังไม่ชี้.png`,
    clip: { x: help.l - 20, y: help.t - 12, width: help.w + 40, height: bar.b - help.t + 120 },
  });
// กรอบเนื้อหาของหน้าต่าง ภาพต้องอยู่ข้างในทั้งภาพ
const body = await p.$eval("[data-rangedlg]", (e) => {
  let x = e;
  while (x && getComputedStyle(x).overflowY === "visible") x = x.parentElement;
  const r = (x ?? e).getBoundingClientRect();
  return { l: r.left, t: r.top, r: r.right, b: r.bottom };
});
for (const [name, fx] of [
  ["ปลายซ้ายสุด", 0.002],
  ["กลาง", 0.5],
  ["ปลายขวาสุด", 0.998],
]) {
  await p.mouse.move(bar.l + bar.w * fx, bar.t + bar.h / 2);
  await sleep(250);
  const wait = await p
    .$eval("[data-rangedlg] [data-wtlpeek]", (e) => {
      const w = e.querySelector("[data-wtlwait]");
      return w
        ? {
            spinner: !!w.querySelector(".spinner"),
            w: Math.round(w.getBoundingClientRect().width),
            h: Math.round(w.getBoundingClientRect().height),
          }
        : null;
    })
    .catch(() => null);
  if (name === "ปลายซ้ายสุด") {
    var wait0 = wait;
    if (SHOTS)
      await p.screenshot({
        path: `${OUT}/2-รอภาพ.png`,
        clip: { x: help.l - 20, y: help.t - 12, width: help.w + 40, height: bar.b - help.t + 120 },
      });
  }
  await sleep(3400);
  const pk = await box("[data-rangedlg] [data-wtlpeek]");
  const img = await p
    .$eval("[data-rangedlg] [data-wtlpeek] img", (e) => e.complete && e.naturalWidth > 0)
    .catch(() => false);
  // ③ กล่องรอต้องเท่าภาพที่ขึ้นจริง ภาพในหน้าเลือกช่วงสูงเท่าภาพค้าง (--peek-h ข้อ 179.4) ไม่ใช่ 108 ตายตัว · ข้อ 201.2.2 กล่องเคยกว้าง 192 สูง 198
  if (name === "ปลายซ้ายสุด") {
    const ib = await p
      .$eval("[data-rangedlg] [data-wtlpeek] img", (e) => {
        const r = e.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height) };
      })
      .catch(() => null);
    check(
      "③ ระหว่างรอภาพ ขึ้นกล่องขนาดเท่าภาพพร้อมตัวหมุน",
      !!wait0?.spinner && !!ib && Math.abs(wait0.w - ib.w) <= 2 && Math.abs(wait0.h - ib.h) <= 2,
      JSON.stringify({ wait: wait0, img: ib }),
    );
  }
  check(
    `② ชี้${name} ภาพขึ้นครบ อยู่ในกรอบเนื้อหาของหน้าต่างทั้งภาพ ไม่โดนตัด`,
    img && !!pk && pk.l >= body.l - 0.5 && pk.r <= body.r + 0.5 && pk.t >= body.t - 0.5 && pk.b <= body.b + 0.5,
    JSON.stringify({ pk, body }),
  );
  check(
    `① ชี้${name} ภาพไม่ทับข้อความวิธีใช้ และไม่ทับเส้นเวลา`,
    !!pk && pk.t >= help.b - 0.5 && pk.b <= bar.t,
    JSON.stringify({ peekTop: pk?.t, peekBottom: pk?.b, helpBottom: help.b, barTop: bar.t }),
  );
  if (SHOTS)
    await p.screenshot({
      path: `${OUT}/3-ชี้${name}.png`,
      clip: { x: help.l - 20, y: help.t - 12, width: help.w + 40, height: bar.b - help.t + 120 },
    });
}
await p.mouse.move(bar.l + bar.w / 2, bar.b + 200);
await sleep(200);
check(
  "175.15 เอาเมาส์ออกแล้วภาพตอนชี้หาย ภาพจุดเริ่มของช่วงที่เลือกกลับมาค้างไว้ ไม่เป็นที่ว่าง",
  !(await p.$("[data-rangedlg] [data-wtlpeek]")) && !!(await p.$("[data-rangedlg] [data-wtlrest]:not([aria-hidden])")),
);
// ---------- 175.14 ภาพตอนชี้เรียลไทม์ขึ้น ภาพใกล้ที่สุดแทนไปก่อน ถอดเฉพาะจุดล่าสุด ----------
const state = () =>
  p.evaluate(() => {
    const i = document.querySelector("[data-rangedlg] [data-wtlpeek] img");
    return {
      img: !!i,
      exact: i?.dataset.wtlexact ?? null,
      spin: !!document.querySelector("[data-rangedlg] [data-wtlpeek] .wtl-peekimg .spinner"),
      wait: !!document.querySelector("[data-rangedlg] [data-wtlwait]"),
    };
  });
await p.mouse.move(bar.l + bar.w * 0.77, bar.t + bar.h / 2);
await sleep(250);
const s1 = await state();
// 175.43 พี่กันสั่งเลิกเอาภาพของจุดอื่นมาแทน ภาพยังไม่มาขึ้นกล่องรอพร้อมตัวหมุน
check("175.14 175.43 ชี้จุดที่ยังไม่มีภาพ ขึ้นกล่องรอพร้อมตัวหมุน ไม่มีภาพของจุดอื่นมาแทน", !s1.img && s1.wait, JSON.stringify(s1));
let t0 = Date.now();
while (Date.now() - t0 < 5000 && (await state()).exact !== "1") await sleep(100);
check(
  "175.14 ภาพตรงจุดมาแล้วสลับเอง ตัวหมุนหาย",
  (await state()).exact === "1" && !(await state()).spin,
  `${Date.now() - t0} ms`,
);
// ลากผ่านเร็ว ๆ 10 จุด แล้วหยุด ภาพตรงจุดสุดท้ายต้องมาภายในราวสองรอบถอด (ไม่ถอดทุกจุดที่ผ่าน)
for (let i = 0; i < 10; i++) {
  await p.mouse.move(bar.l + bar.w * (0.12 + i * 0.05), bar.t + bar.h / 2);
  await sleep(40);
}
t0 = Date.now();
while (Date.now() - t0 < 8000 && (await state()).exact !== "1") await sleep(100);
const took = Date.now() - t0;
check(
  "175.14 ลากผ่านเร็ว ๆ 10 จุด ภาพตรงจุดสุดท้ายมาภายใน 3.6 วินาที (ถอดภาพละ 1.5 วินาทีในตัวตรวจ ถอดแค่จุดล่าสุด ไม่ไล่ทุกจุดที่ผ่าน)",
  (await state()).exact === "1" && took < 3600,
  `${took} ms`,
);
await p.mouse.move(bar.l + bar.w / 2, bar.b + 200);
await sleep(200);
// ---------- 175.3 175.4 175.9 สองเส้น เวลากำกับ เส้นคีย์เฟรม ปุ่มจับ ----------
const tl = await p.evaluate(() => {
  const bars = [...document.querySelectorAll("[data-rangedlg] [data-wtl]")];
  const one = (w) => {
    const spans = [...w.querySelectorAll("[data-wtlscale] span")].map((s) => {
      const r = s.getBoundingClientRect();
      return { t: s.textContent, l: r.left, r: r.right };
    });
    let overlap = 0;
    for (let i = 1; i < spans.length; i++) if (spans[i].l < spans[i - 1].r + 4) overlap++;
    const wr = w.getBoundingClientRect();
    const out = spans.filter((s) => s.l < wr.left - 0.5 || s.r > wr.right + 0.5).length;
    return {
      labels: spans.map((s) => s.t),
      overlap,
      out,
      keys: w.querySelectorAll("[data-wtlkey]").length,
      hands: w.querySelectorAll("[data-wtlhand]").length,
      head: !!w.querySelector(".wtl-head"),
      done: !!w.querySelector(".wtl-done"),
    };
  };
  return bars.map(one);
});
check(
  "175.9 สองเส้นมีเวลากำกับ อย่างน้อย 4 ตัวต่อเส้น ไม่ชิดกันจนอ่านไม่ออก (ห่างกันอย่างน้อย 4 จุด) ไม่ล้นขอบเส้น",
  tl.length === 2 && tl.every((x) => x.labels.length >= 4 && x.overlap === 0 && x.out === 0),
  JSON.stringify(tl.map((x) => x.labels.join(" "))),
);
check("175.3 เส้นใกล้ช่วงที่เลือกขีดเส้นคีย์เฟรม", tl[1]?.keys > 0, `${tl[1]?.keys} เส้น`);
check(
  "175.4 เส้นในหน้าต่างไม่มีวงกลมตำแหน่งกับแถบที่ดูแล้ว (ไม่ซ้อนกับปุ่มจับเป็นก้อน) เส้นใกล้ช่วงที่เลือกมีปุ่มจับสองข้าง",
  tl.every((x) => !x.head && !x.done) && tl[1]?.hands === 2,
  JSON.stringify(tl.map((x) => ({ head: x.head, done: x.done, hands: x.hands }))),
);
// ---------- 175.10 ขีดตรงจุดที่ชี้ ----------
const bars = await p.$$("[data-rangedlg] [data-wtlbar]");
const nb = await bars[1].boundingBox();
await p.mouse.move(nb.x + nb.width * 0.25, nb.y + nb.height / 2);
await sleep(200);
const hov = await p.evaluate(() => {
  const h = document.querySelectorAll("[data-rangedlg] [data-wtlhover]");
  const r = h[0]?.getBoundingClientRect();
  return { n: h.length, x: r ? r.left + r.width / 2 : null };
});
check(
  "175.10 ชี้บนเส้นแล้วมีขีดตรงจุดที่เมาส์ชี้ (ห่างจากเมาส์ไม่เกิน 2 จุด)",
  hov.n === 1 && Math.abs(hov.x - (nb.x + nb.width * 0.25)) <= 2,
  JSON.stringify(hov),
);
await p.mouse.move(nb.x + nb.width / 2, nb.y + 120);
await sleep(150);
check("175.10 เอาเมาส์ออกแล้วขีดหาย", (await p.$$("[data-rangedlg] [data-wtlhover]")).length === 0);
// ---------- 175.11 กดค้างที่แถบสีแล้วลาก ช่วงเลื่อนตาม ความยาวเท่าเดิม เส้นไม่เลื่อนหนีระหว่างลาก ----------
const rr = async () =>
  p.evaluate(() => {
    const e = document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[1];
    const r = e.getBoundingClientRect();
    const [a, b] = e.dataset.wtlrange.split("-").map(Number);
    return { a, b, l: r.left, w: r.width, cap: document.querySelector("[data-grd-cap=near]")?.textContent ?? "" };
  });
const r0 = await rr();
await p.mouse.move(r0.l + r0.w / 2, nb.y + nb.height / 2);
await p.mouse.down();
await p.mouse.move(r0.l + r0.w / 2 - 60, nb.y + nb.height / 2, { steps: 6 });
await sleep(150);
const mid = await rr();
await p.mouse.move(r0.l + r0.w / 2 - 120, nb.y + nb.height / 2, { steps: 6 });
await sleep(150);
const r1 = await rr();
await p.mouse.up();
await sleep(300);
const pxPerFrame = r0.w / (r0.b - r0.a + 1);
check(
  "175.11 กดค้างที่แถบสีแล้วลากไปซ้าย 120 จุด ช่วงเลื่อนตามเมาส์ ความยาวเท่าเดิม",
  r1.a < r0.a && r1.b - r1.a === r0.b - r0.a && Math.abs((r0.a - r1.a) * pxPerFrame - 120) < pxPerFrame * 3,
  JSON.stringify({ r0: [r0.a, r0.b], r1: [r1.a, r1.b], movedPx: Math.round((r0.a - r1.a) * pxPerFrame) }),
);
check("175.11 ระหว่างลากเส้นใกล้ช่วงที่เลือกไม่เลื่อนหนีมือ", mid.cap === r0.cap && r1.cap === r0.cap, `${r0.cap} → ${r1.cap}`);
// ---------- 175.12 ลากบนเส้นทั้งเรื่อง เส้นล่างเลื่อนตามต่อเนื่อง ช่วงอยู่กลางเส้นล่างทุกจังหวะ ไม่กระโดดทีละก้อน ----------
const winOf = () =>
  p.evaluate(() => {
    const bars = document.querySelectorAll("[data-rangedlg] [data-wtl]");
    const near = bars[1],
      rg = near.querySelector("[data-wtlrange]"),
      br = near.querySelector("[data-wtlbar]").getBoundingClientRect(),
      rr = rg?.getBoundingClientRect();
    return {
      mid: rr ? (rr.left + rr.width / 2 - br.left) / br.width : null,
      cap: document.querySelector("[data-grd-cap=near]")?.textContent ?? "",
    };
  });
const ab = await p.evaluate(() => {
  const e = document.querySelectorAll("[data-rangedlg] [data-wtlrange]")[0];
  const r = e.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
await p.mouse.move(ab.x, ab.y);
await p.mouse.down();
const samples = [];
for (let i = 1; i <= 6; i++) {
  await p.mouse.move(ab.x + i * 25, ab.y, { steps: 3 });
  await sleep(80);
  samples.push(await winOf());
}
await p.mouse.up();
await sleep(200);
const caps = new Set(samples.map((s) => s.cap));
check(
  "175.12 ลากบนเส้นทั้งเรื่อง เส้นล่างเลื่อนตามทุกจังหวะ ช่วงอยู่กลางเส้นล่างตลอด (ห่างกลางไม่เกิน 3%)",
  caps.size >= 4 && samples.every((s) => s.mid != null && Math.abs(s.mid - 0.5) < 0.03),
  JSON.stringify(samples.map((s) => [Math.round(s.mid * 1000) / 1000, s.cap.replace(/ลากปลาย.*/, "")])),
);

export {
  createRequire,
  mkdirSync,
  readFileSync,
  require,
  chromium,
  URL,
  OUT,
  SHOTS,
  pass,
  fail,
  check,
  sleep,
  MOVIE,
  b,
  p,
  errs,
  box,
  hint,
  rest0,
  help,
  bar,
  body,
  state,
  s1,
  t0,
  took,
  tl,
  bars,
  nb,
  hov,
  rr,
  r0,
  mid,
  r1,
  pxPerFrame,
  winOf,
  ab,
  samples,
  caps,
};
