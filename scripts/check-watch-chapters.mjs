// ตัวตรวจเส้นเวลาหน้าดูหนังแบบ MPC-HC กับภาพเล็กตอนชี้ที่ตรงฉาก (BUGS ข้อ 177.2 177.3) รันกับระบบจำลองหน้าโปรแกรมบนเว็บ
// ① ขีดบทของหนังเต็มความสูงแถบตรงเวลาเริ่มของแต่ละบท ไม่ขีดบทที่เริ่มที่ศูนย์ ② ชี้แล้วภาพตอนชี้บอกชื่อบทของจุดนั้น
// ③ ส่วนที่ดูแล้วเป็นสี ④ nearestTime เลือกภาพที่เวลาใกล้ที่สุดทั้งก่อนและหลัง ภาพท้ายของงานที่ยังวิ่งไม่ใช้
// ใช้: npx vite --port 1420 (หรือ npm run dev) แล้ว node scripts/check-watch-chapters.mjs
import { createRequire } from "module";
const require = createRequire(import.meta.url);
if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const { chromium } = require("playwright");
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${info ? `  · ${info}` : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MOVIE = "D:\\หนัง\\ฉากตัด (2025).mkv";
const DUR = 150;
const CH = [
  { start: 0, title: "เปิดเรื่อง" },
  { start: 40, title: "ท่าเรือ" },
  { start: 95.5, title: "ตอนจบ" },
];

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on("pageerror", (e) => errs.push(String(e)));
await p.goto(URL);
await p.waitForSelector("[data-navbar] .navtxt", { state: "attached", timeout: 60000 });
await p.waitForTimeout(2200);
await p.evaluate((ch) => {
  window.__fxOver = { ...window.__fxOver, chapters_read: () => ch };
}, CH);
await p.evaluate(() =>
  [...document.querySelectorAll("[data-navbar] button")]
    .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ดูหนัง")
    ?.click(),
);
await sleep(500);
await p.evaluate((m) => window.__watchOpen(m, null, 30_000), MOVIE);
await sleep(1500);

const bar = await p.$eval("[data-wbar] [data-wtlbar]", (e) => {
  const r = e.getBoundingClientRect();
  return { l: r.left, t: r.top, w: r.width, h: r.height };
});
const chaps = await p.$$eval("[data-wbar] [data-wtlchap]", (es) =>
  es.map((e) => {
    const r = e.getBoundingClientRect();
    return { ms: +e.dataset.wtlchap, x: r.left + r.width / 2, top: r.top, h: r.height };
  }),
);
check("① ขีดบทสองขีด ไม่ขีดบทที่เริ่มวินาทีศูนย์", chaps.length === 2, JSON.stringify(chaps.map((c) => c.ms)));
check(
  "① ขีดบทอยู่ตรงเวลาเริ่มของบท (40 กับ 95.5 วินาที) คลาดไม่เกิน 1.5 จุด",
  chaps.length === 2 && [40, 95.5].every((s, i) => Math.abs(chaps[i].x - (bar.l + (bar.w * s) / DUR)) <= 1.5),
  JSON.stringify(
    chaps.map((c, i) => ({ x: Math.round(c.x), want: Math.round(bar.l + (bar.w * [40, 95.5][i]) / DUR) })),
  ),
);
// แถบแบบ MPC-HC (BUGS ข้อ 177.6) กรอบสี่เหลี่ยมสูง 18 จุด ขีดบทเต็มความสูงด้านในกรอบ ตำแหน่งเป็นเส้นตั้งบาง ส่วนที่ดูแล้วถมเต็มความสูง
const trk = await p.$eval("[data-wbar] .wtl-track", (e) => {
  const r = e.getBoundingClientRect();
  return { t: r.top, h: r.height, radius: getComputedStyle(e).borderTopLeftRadius };
});
check(
  "① ขีดบทเต็มความสูงด้านในกรอบแถบ",
  chaps.length > 0 && chaps.every((c) => Math.abs(c.h - (trk.h - 2)) < 0.5 && Math.abs(c.top - (trk.t + 1)) < 0.5),
  JSON.stringify({ track: trk.h, chap: chaps.map((c) => c.h) }),
);
check("⑤ แถบเป็นกรอบสี่เหลี่ยมสูง 18 จุด มุมเหลี่ยม", trk.h === 18 && trk.radius === "0px", JSON.stringify(trk));
const head = await p.$eval("[data-wbar] .wtl-head", (e) => {
  const r = e.getBoundingClientRect();
  return { w: r.width, h: r.height, radius: getComputedStyle(e).borderTopLeftRadius };
});
check(
  "⑤ ตำแหน่งเป็นเส้นตั้งบางเต็มความสูง ไม่ใช่วงกลม",
  head.w <= 2 && head.h === 18 && head.radius === "0px",
  JSON.stringify(head),
);
const tickH = await p.$eval("[data-wbar] [data-wtltick]", (e) => e.getBoundingClientRect().height).catch(() => null);
check("① ขีดบทสูงกว่าขีดจุดเปลี่ยนฉาก แยกกันออก", tickH == null || (chaps[0] && chaps[0].h > tickH), JSON.stringify({ tickH }));

for (const [sec, want] of [
  [10, "เปิดเรื่อง"],
  [60, "ท่าเรือ"],
  [120, "ตอนจบ"],
]) {
  await p.mouse.move(bar.l + (bar.w * sec) / DUR, bar.t + bar.h / 2);
  await sleep(250);
  const nm = await p.$eval("[data-wbar] [data-wtlpeek] [data-wtlchapname]", (e) => e.textContent).catch(() => null);
  check(`② ชี้วินาทีที่ ${sec} ภาพตอนชี้บอกชื่อบท ${want}`, nm === want, String(nm));
}
await p.mouse.move(bar.l + bar.w * 0.5, bar.t + 200);
await sleep(200);
const done = await p
  .$eval("[data-wbar] .wtl-done", (e) => {
    const c = getComputedStyle(e);
    return { w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height, bg: c.backgroundColor };
  })
  .catch(() => null);
check(
  "③ ส่วนที่ดูแล้ว (ถึงวินาทีที่ 30) ถมสีเต็มความสูงด้านในกรอบ",
  !!done && Math.abs(done.w - (bar.w * 30) / DUR) < 3 && done.bg !== "rgba(0, 0, 0, 0)" && done.h === 16,
  JSON.stringify(done),
);

const nt = await p.evaluate(async () => {
  const m = await import("/src/pages/watch/peekCache.ts");
  const f = m.nearestTime;
  return [
    f([0, 2000, 4000], 2900, true),
    f([0, 2000, 4000], 3100, true),
    f([0, 2000, 4000], 9000, true),
    f([0, 2000, 4000], 2500, false),
    f([0, 2000, 4000], 3500, false),
    f([], 100, true),
    f([5], 0, false),
  ];
});
check(
  "④ nearestTime เลือกเวลาที่ใกล้ที่สุดทั้งก่อนและหลัง ภาพท้ายของงานที่ยังวิ่งไม่ใช้",
  JSON.stringify(nt) === JSON.stringify([1, 2, 2, 1, null, null, null]),
  JSON.stringify(nt),
);

// ⑥ เมนูคลิกขวาค้างอยู่ คลิกซ้ายบนภาพหนังแค่ปิดเมนู หนังเล่นต่อ ไม่มีเมนูแล้วคลิกซ้ายถึงหยุด (BUGS ข้อ 177.7)
const fb = await p.$eval("[data-vframe]", (e) => {
  const r = e.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
const playSt = () => p.$eval("[data-wplay]", (e) => e.dataset.wplay);
if ((await playSt()) === "play") {
  await p.click("[data-wplay]");
  await sleep(400);
}
const st0 = await playSt();
await p.mouse.click(fb.x, fb.y, { button: "right" });
await sleep(400);
const menuOn = await p.evaluate(() => !!document.querySelector(".mm, [role=menu]"));
await p.mouse.click(fb.x - 220, fb.y);
await sleep(400);
const st1 = await playSt();
const menuOff = await p.evaluate(() => !document.querySelector(".mm, [role=menu]"));
check("⑥ หนังเล่นอยู่ คลิกขวาแล้วเมนูขึ้น หนังยังเล่น", st0 === "pause" && menuOn, JSON.stringify({ st0, menuOn }));
check("⑥ คลิกซ้ายบนภาพตอนเมนูค้าง เมนูปิด หนังเล่นต่อ", menuOff && st1 === "pause", JSON.stringify({ menuOff, st1 }));
await p.mouse.click(fb.x - 220, fb.y);
await sleep(400);
const st2 = await playSt();
check("⑥ ไม่มีเมนูแล้วคลิกซ้ายบนภาพ หนังหยุด", st2 === "play", JSON.stringify({ st2 }));
// ⑦ เมนูคลิกขวาใหม่ ไปบท ความเร็ว เปิดในหน้าอื่น (BUGS ข้อ 177.8)
// เริ่มส่วนนี้ให้หนังกำลังเล่น ปุ่มขึ้นหยุดชั่วคราว
if ((await playSt()) === "play") {
  await p.click("[data-wplay]");
  await sleep(300);
}
const openMenu = async () => {
  await p.mouse.click(fb.x, fb.y, { button: "right" });
  await sleep(350);
};
const hoverSub = async (id) => {
  await p.hover(`[data-mm="${id}"]`);
  await sleep(300);
};
await openMenu();
const ids = await p.$$eval("[data-watchmenu] [data-mm]", (es) => es.map((e) => e.dataset.mm));
check(
  "⑦ เมนูมีข้อไปบท ความเร็ว เปิดในหน้าอื่น",
  ["chapter", "speed", "goto"].every((x) => ids.includes(x)),
  JSON.stringify(ids),
);
const saveOff = await p
  .$eval('[data-watchmenu] [data-mm="save"]', (e) => e.getAttribute("aria-disabled"))
  .catch(() => "none");
check("⑧ หนังเล่นอยู่ ข้อบันทึกเฟรมนี้กดไม่ได้ (BUGS ข้อ 177.11)", saveOff === "true", String(saveOff));
await hoverSub("chapter");
const chItems = await p.$$eval("[data-mmfly] [data-mm]", (es) =>
  es.map((e) => ({ id: e.dataset.mm, t: e.textContent.trim(), on: !!e.querySelector(".mm-on:not(.mm-onslot)") })),
);
check(
  "⑦ ไปบทมีครบ 3 บท บอกเวลา บทที่ดูอยู่มีเครื่องหมายถูก",
  chItems.length === 3 &&
    chItems[1].t.includes("ท่าเรือ") &&
    chItems[1].t.includes("0:40") &&
    chItems.filter((x) => x.on).length === 1,
  JSON.stringify(chItems),
);
await p.click('[data-mm="chapter:2"]');
await sleep(500);
const pos = await p.$eval("[data-wbar] [data-wtlbar]", (e) => +e.getAttribute("aria-valuenow"));
check("⑦ กดบทตอนจบแล้วไปวินาทีที่ 95.5", Math.abs(pos - 95_500) < 1500, String(pos));
await openMenu();
await hoverSub("speed");
const spItems = await p.$$eval("[data-mmfly] [data-mm]", (es) =>
  es.map((e) => ({ t: e.textContent.trim(), on: !!e.querySelector(".mm-on:not(.mm-onslot)") })),
);
check(
  "⑦ ความเร็วมี 0.25 0.5 ปกติ 1.5 2 เท่า ปกติมีเครื่องหมายถูก",
  spItems.map((x) => x.t).join("|") === "0.25 เท่า|0.5 เท่า|ปกติ|1.5 เท่า|2 เท่า" && spItems[2].on,
  JSON.stringify(spItems),
);
await p.click('[data-mm="speed:1.5"]');
await sleep(300);
await openMenu();
await hoverSub("speed");
const sp2 = await p.$$eval("[data-mmfly] [data-mm]", (es) =>
  es.map((e) => !!e.querySelector(".mm-on:not(.mm-onslot)")),
);
check(
  "⑦ เลือก 1.5 เท่าแล้ว เปิดเมนูใหม่เครื่องหมายถูกย้ายไปที่ 1.5 เท่า",
  sp2[3] === true && sp2.filter(Boolean).length === 1,
  JSON.stringify(sp2),
);
await p.click('[data-mm="speed:1"]');
await sleep(300);
await p.click("[data-wplay]");
await sleep(300);
await openMenu();
const saveOn = await p
  .$eval('[data-watchmenu] [data-mm="save"]', (e) => e.getAttribute("aria-disabled"))
  .catch(() => "none");
check("⑧ หยุดหนังแล้ว ข้อบันทึกเฟรมนี้กดได้", saveOn === null, String(saveOn));
// ข้อบันทึกภาพตัวกลาง (BUGS ข้อ 203.49) ชี้แล้วกางห้าชนิด JPG กางห้าระดับคุณภาพ ป้ายบอกชนิดที่ตั้งไว้
await hoverSub("save");
const svItems = await p.$$eval("[data-mmfly] [data-mm]", (es) => es.map((e) => e.dataset.mm));
const svTag = await p.$eval('[data-watchmenu] [data-mm="save"] .mm-tag', (e) => e.textContent.trim()).catch(() => "");
check(
  "203.49 ข้อบันทึกเฟรมนี้ใช้ตัวกลาง ป้ายชนิด และกาง PNG JPG WebP HEIC TIFF",
  ["save:png", "save:jpg", "save:webp", "save:heic", "save:tiff"].every((x) => svItems.includes(x)) &&
    /^(PNG|JPG|WEBP|HEIC|TIFF)$/.test(svTag),
  JSON.stringify({ svItems, svTag }),
);
await p.keyboard.press("Escape");
await sleep(250);
await openMenu();
await hoverSub("goto");
const goItems = await p.$$eval("[data-mmfly] [data-mm]", (es) => es.map((e) => e.textContent.trim()));
check(
  "⑦ เปิดในหน้าอื่นมีรายละเอียดไฟล์สองทาง เสียงและซับ ซับไตเติล",
  goItems.length === 4 && goItems.join("|") === "ไปหน้า MediaInfo|ดู MediaInfo บนหน้านี้|ไปหน้าเสียงและซับ|ไปหน้าซับไตเติล",
  JSON.stringify(goItems),
);
const st3a = await playSt();
await p.click('[data-mm="infoPop"]');
await sleep(900);
const pop = await p
  .$eval("[data-winfopop]", (e) => {
    const r = e.getBoundingClientRect();
    return { l: r.left, w: r.width, h: r.height, txt: e.innerText.slice(0, 40) };
  })
  .catch(() => null);
const st3 = await playSt();
// แผง MediaInfo ทับครึ่งขวาของกรอบภาพ หนังไม่ถูกสั่งหยุด (BUGS ข้อ 177.13)
const fr0 = await p.$eval("[data-vframe]", (e) => {
  const r = e.getBoundingClientRect();
  return { l: r.left, w: r.width, t: r.top, h: r.height };
});
const wantW = Math.min(fr0.w, Math.max(420, Math.round(fr0.w * 0.4)));
check(
  "⑦ MediaInfo ทับด้านขวาของกรอบภาพหนัง กว้าง 40% อย่างน้อย 420 จุด หนังไม่ถูกสั่งหยุด (BUGS ข้อ 177.17)",
  !!pop &&
    st3 === st3a &&
    Math.abs(pop.w - wantW) < 2 &&
    Math.abs(pop.h - fr0.h) < 2 &&
    Math.abs(pop.l - (fr0.l + fr0.w - wantW)) < 2,
  JSON.stringify({ pop, fr0, st3a, st3 }),
);
if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/infopop.png" });
const gap = await p.evaluate(() => {
  const rows = [...document.querySelectorAll("[data-winfopop] .mir")];
  let max = 0;
  for (const r of rows) {
    const [k, c] = r.children;
    const kw = (() => {
      const g = document.createRange();
      g.selectNodeContents(k);
      return g.getBoundingClientRect().width;
    })();
    max = Math.max(max, c.getBoundingClientRect().left - k.getBoundingClientRect().left - kw);
  }
  const minGap = Math.min(
    ...rows.map((r) => {
      const [k, c] = r.children;
      const g = document.createRange();
      g.selectNodeContents(k);
      return c.getBoundingClientRect().left - k.getBoundingClientRect().left - g.getBoundingClientRect().width;
    }),
  );
  return { max: Math.round(max), min: Math.round(minGap) };
});
check(
  "⑦ ชื่อหัวข้อที่ยาวที่สุดห่างจาก : ไม่เกิน 12 จุด ไม่มีช่องว่างกลางแผง (BUGS ข้อ 177.17)",
  gap.min >= -1 && gap.min <= 12,
  JSON.stringify(gap),
);
const closeBtn = await p.$eval("[data-mipop-close]", (e) => e.textContent.trim()).catch(() => null);
check("⑦ หน้าต่าง MediaInfo มีปุ่มปิด", closeBtn === "ปิด", String(closeBtn));
await p.keyboard.press("Escape");
await sleep(400);
check("⑦ กด Esc ปิดหน้าต่างรายละเอียดไฟล์", !(await p.$("[data-winfopop]")));
await openMenu();
await hoverSub("goto");
await p.click('[data-mm="subPage"]');
await sleep(900);
const onSub = await p.evaluate(() => {
  const e = document.querySelector("[data-pageslot=subtitle]");
  return !!e && getComputedStyle(e).display !== "none";
});
check("⑦ เปิดในหน้าซับไตเติลแล้วไปหน้าซับไตเติล", onSub);
check("ไม่มีข้อผิดพลาดของหน้า", errs.length === 0, errs.join(" | "));
await b.close();
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
