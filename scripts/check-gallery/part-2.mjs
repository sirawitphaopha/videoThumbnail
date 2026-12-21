// part-2 · ส่วนหนึ่งของ check-gallery.mjs บรรทัด 328 ถึง 657 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี แบบตามวันที่เก็บ · กลับแบบรายชื่อ เลือกเรื่อง A ไม่มีหัวกลุ่มซ้ำ · กดภาพดูเต็มจอ · คลิกขวา · ข้อบันทึกภาพกางเมนูย่อยชนิดไฟล์ (203.36) กดแล้วเลือก บันทึกเป็น PNG · ไฟล์หนังหาย
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { A, B, cells, check, clearLog, goNav, log, navOn, p, segClick, shot, sleep, txt, until } from "./part-1.mjs";

// ---------- แบบตามวันที่เก็บ ----------
await segClick("แบบหน้า", "ตามวันที่เก็บ");
await sleep(300);
const dgrp = await p.$$eval("[data-gal-group]", (xs) =>
  xs.map((x) => ({
    k: x.getAttribute("data-gal-group"),
    info: !!x.querySelector(".galgh button:not([data-gal-grabpage])"),
    n: x.querySelectorAll("[data-gal-cell]").length,
    names: [...x.querySelectorAll(".gcap .galname")].map((e) => e.textContent.trim()),
  })),
);
check(
  "แบบตามวันที่เก็บ ภาพที่ยังไม่มีวันที่รวมกลุ่มเดียว มีปุ่ม ⓘ อธิบาย",
  dgrp.length === 1 && dgrp[0].k === "ภาพที่เก็บก่อนโปรแกรมจดวันที่" && dgrp[0].info && dgrp[0].n === 6,
  JSON.stringify(dgrp.map((g) => [g.k, g.n])),
);
check(
  "ใต้ภาพในแบบตามวันที่บอกชื่อเรื่อง ตัดปีท้ายชื่อ",
  dgrp[0]?.names.length === 6 && dgrp[0].names.every((s) => s && !/[(]\d{4}[)]$/.test(s)),
  dgrp[0]?.names.slice(0, 2).join(" | "),
);
await shot("3-แบบตามวันที่เก็บ");
// BUGS ข้อ 202.5 กดหัวใจตอนนี้ โปรแกรมจดเวลา ภาพขึ้นกลุ่มวันนี้ · ภาพที่บันทึกเมื่อวาน (วันที่จาก grab_saved) อยู่กลุ่มเมื่อวาน · ปุ่มเรียงกดได้
await p.evaluate(
  async ({ A, B }) => {
    const now = Date.now();
    window.__savedExtra = {
      [A.path]: [{ n: 960, path: "D:/หาย/960.png", tag: "", exists: false, recorded: true, at: now - 86_400_000 }],
    };
    await window.__TAURI_INTERNALS__.invoke("set_frame_like", { id: B.id, n: 1200, ms: 50000, on: true });
  },
  { A, B },
);
const likeAt = await p.evaluate(
  async ({ B }) =>
    (await window.__TAURI_INTERNALS__.invoke("get_library")).movies
      .find((m) => m.id === B.id)
      ?.likes?.find((l) => l.n === 1200)?.at ?? null,
  { B },
);
check(
  "202.5 กดหัวใจแล้วจดเวลาที่กด (ใกล้ตอนนี้)",
  typeof likeAt === "number" && Math.abs(Date.now() - likeAt) < 60_000,
  String(likeAt),
);
// ล้างรายการที่หน้าจำไว้ แล้วสลับตัวกรองให้หน้าอ่านรายการใหม่
await p.evaluate(() => window.__galForget());
await segClick("กรองภาพ", "หัวใจ");
await sleep(100);
await segClick("กรองภาพ", "ทั้งหมด");
await until(() => p.$('[data-gal-group="เมื่อวาน"]'), 5000);
await until(() => p.$('[data-gal-group="วันนี้"]'), 5000);
const dg2 = await p.$$eval("[data-gal-group]", (xs) =>
  xs.map((x) => [x.getAttribute("data-gal-group"), x.querySelectorAll("[data-gal-cell]").length]),
);
check(
  "ภาพที่มีวันที่เก็บ แบ่งกลุ่มตามวัน วันนี้ เมื่อวาน แล้วกลุ่มที่ไม่มีวันที่",
  dg2.length === 3 &&
    dg2[0][0] === "วันนี้" &&
    dg2[0][1] === 1 &&
    dg2[1][0] === "เมื่อวาน" &&
    dg2[1][1] === 1 &&
    dg2[2][0] === "ภาพที่เก็บก่อนโปรแกรมจดวันที่" &&
    dg2[2][1] === 5,
  JSON.stringify(dg2),
);
const ddOn = await p
  .$eval("[data-gal-head] .dd", (e) => ({ dis: e.getAttribute("aria-disabled"), t: e.textContent.trim() }))
  .catch(() => null);
check(
  "มีภาพที่จดวันที่แล้ว ปุ่มเรียงกดได้ ค่าตั้งต้นล่าสุดก่อน",
  !!ddOn && ddOn.dis !== "true" && /ล่าสุดก่อน/.test(ddOn.t),
  JSON.stringify(ddOn),
);
await p.evaluate(
  async ({ A, B }) => {
    window.__savedExtra = { [A.path]: [{ n: 960, path: "D:/หาย/960.png", tag: "", exists: false, recorded: true }] };
    await window.__TAURI_INTERNALS__.invoke("set_frame_like", { id: B.id, n: 1200, ms: 50000, on: false });
    window.__galForget();
  },
  { A, B },
);
await segClick("กรองภาพ", "หัวใจ");
await sleep(100);
await segClick("กรองภาพ", "ทั้งหมด");
await sleep(600);

// ---------- กลับแบบรายชื่อ เลือกเรื่อง A ไม่มีหัวกลุ่มซ้ำ ----------
const esc = (s) => s.replace(/\\/g, "\\\\");
await segClick("แบบหน้า", "รายชื่อเรื่อง");
await sleep(200);
await p.click(`[data-gal-list] [data-gal-item="${esc(A.path)}"]`);
await sleep(300);
check(
  "เลือกเรื่องเดียวในแบบรายชื่อ ทางขวาไม่มีหัวกลุ่มซ้ำชื่อเรื่อง",
  (await p.$$("[data-gal-scroll] [data-gal-group]")).length === 0 && (await cells()).length === 4,
);
const cellOf = (n, m = A) => `[data-gal-cell="${esc(m.path)}|${n}"]`;

// ---------- กดภาพดูเต็มจอ ----------
await clearLog();
await p.click(cellOf(480));
const viewer = await until(() => p.$('button.ivw-btn[title="ปิด (Esc)"]'), 5000);
check("กดภาพที่กดหัวใจแต่ยังไม่บันทึก เปิดตัวดูรูปเต็มจอ", !!viewer);
const full = await until(async () => (await log("grab_full")).find((x) => x.n0 === 480), 4000);
check(
  "ภาพเต็มถอดขนาดจริงลงแคชรอบ gallery ที่เวลา 20 วินาที",
  full?.run === "gallery" && Math.abs(full.ss - 20) < 0.01 && full.count === 1,
  JSON.stringify(full),
);
await sleep(300);
const imgSrc = await p.evaluate(
  () =>
    [...document.querySelectorAll("img")].map((i) => i.getAttribute("src")).find((s) => s && s.includes("__simgrab")) ??
    null,
);
check("ตัวดูรูปสลับไปใช้ภาพเต็มที่ถอดแล้ว", /__simgrab.480\.png$/.test(imgSrc ?? ""), imgSrc ?? "ไม่เจอ");
await shot("4-ดูเต็มจอ");
await p.keyboard.press("Escape");
await sleep(500);
check("กด Esc ปิดตัวดูรูป", !(await p.$('button.ivw-btn[title="ปิด (Esc)"]')));
await clearLog();
await p.click(cellOf(120));
await sleep(500);
const savedSrc = await p.evaluate(
  () =>
    [...document.querySelectorAll("img")]
      .map((i) => i.getAttribute("src"))
      .find((s) => s && s.endsWith("frame 120.png")) ?? null,
);
check("ภาพที่บันทึกแล้วเปิดไฟล์ที่บันทึก ไม่ถอดใหม่", !!savedSrc && !(await log("grab_full")).length, savedSrc ?? "ไม่เจอ");
await p.keyboard.press("Escape");
await sleep(500);

// ---------- คลิกขวา ----------
const ITEMS = "[data-gal-menu] [role=menuitem], [data-gal-menu] button, [data-mmfly] [role=menuitem]"; // เมนูย่อยอยู่กล่องลอยแยก (203.36)
const readMenu = () =>
  p.$$eval(ITEMS, (xs) =>
    xs.map((x) => ({
      t: x.textContent.trim(),
      dis: x.getAttribute("aria-disabled") === "true" || x.disabled,
      why: x.getAttribute("title"),
    })),
  );
const menuOf = async (n, m = A) => {
  await p.click(cellOf(n, m), { button: "right" });
  await until(() => p.$("[data-gal-menu]"), 3000);
  return readMenu();
};
const pickMenu = (label) =>
  p.evaluate(
    ({ l, sel }) => [...document.querySelectorAll(sel)].find((x) => x.textContent.trim().startsWith(l))?.click(),
    { l: label, sel: ITEMS },
  );
let mi = await menuOf(480);
const want = ["ดูภาพเต็มจอ", "บันทึกภาพ", "คัดลอกภาพ", "ส่งไปเป็นปก", "ไปดูหนังตรงเฟรมนี้", "แตกเฟรมรอบภาพนี้", "เปิดโฟลเดอร์ที่เก็บภาพ"];
check(
  "คลิกขวามีเจ็ดข้อ ดูเต็มจอ บันทึก คัดลอก ส่งไปเป็นปก ไปดูหนัง แตกเฟรม เปิดโฟลเดอร์",
  want.every((w) => mi.some((x) => x.t.startsWith(w))),
  mi.map((x) => x.t).join(" | "),
);
const rv = mi.find((x) => x.t.startsWith("เปิดโฟลเดอร์"));
check("ภาพที่ยังไม่บันทึก เปิดโฟลเดอร์กดไม่ได้พร้อมเหตุผล", !!rv?.dis && /ยังไม่ได้บันทึก/.test(rv.why ?? ""), JSON.stringify(rv));
await sleep(400);
await shot("5-คลิกขวา");
await clearLog();
// ข้อบันทึกภาพกางเมนูย่อยชนิดไฟล์ (203.36) กดแล้วเลือก บันทึกเป็น PNG
await pickMenu("บันทึกภาพ");
await sleep(200);
const subList = await readMenu();
check(
  "203.36 ข้อบันทึกภาพกางเมนูย่อยทุกชนิดไฟล์ PNG JPG WebP HEIC TIFF",
  ["PNG", "JPG", "WebP", "HEIC", "TIFF"].every((k) => subList.some((x) => x.t.startsWith(`บันทึกเป็น ${k}`))),
  subList.map((x) => x.t).join(" | "),
);
await pickMenu("บันทึกเป็น PNG");
const sv = await until(async () => (await log("grab_save")).find((x) => x.req?.dest === "save"), 5000);
check(
  "บันทึกจากคลังภาพ ส่งเฟรม 480 ไปบันทึกด้วยตัวบันทึกของหน้าเฟรม",
  sv?.req.items?.[0]?.n === 480 && sv.req.ow === 1280,
  JSON.stringify(sv?.req?.items?.[0]),
);
check(
  "บันทึกใช้ภาพเต็มที่ถอดไว้แล้ว ไม่ถอดซ้ำ",
  /__simgrab.480\.png$/.test(sv?.req.items?.[0]?.cache ?? ""),
  sv?.req.items?.[0]?.cache,
);
const savedMark = await until(() => p.$(`${cellOf(480)} [data-gal-saved]`), 4000);
check("บันทึกเสร็จ ภาพนั้นขึ้นป้ายบันทึกแล้วเอง", !!savedMark);
const toastTxt = await until(() => p.evaluate(() => document.body.innerText.includes("บันทึกเฟรมแล้ว")), 3000);
check("บันทึกเสร็จขึ้นแถบแจ้งผลบันทึกเฟรมแล้ว", !!toastTxt);
mi = await menuOf(480);
await pickMenu("บันทึกภาพ");
await sleep(200);
const sub2 = await readMenu();
const png2 = sub2.find((x) => x.t.startsWith("บันทึกเป็น PNG")),
  jpg2 = sub2.find((x) => x.t.startsWith("บันทึกเป็น JPG"));
check(
  "203.45 ภาพที่บันทึกเป็น PNG แล้ว ข้อ PNG กดไม่ได้พร้อมเหตุผล ชนิดอื่นยังบันทึกซ้ำได้",
  !!png2?.dis &&
    png2.why === "บันทึกเป็น PNG ไม่ได้ ภาพนี้มีไฟล์ PNG อยู่แล้ว" /* 203.45.1 เดิม "บันทึกเป็น PNGไม่ได้ บันทึกเป็น PNG ไว้แล้ว" */ &&
    !!jpg2 &&
    !jpg2.dis,
  JSON.stringify({ png2, jpg2 }),
);
await clearLog();
await pickMenu("บันทึกเป็น JPG");
await sleep(200);
await pickMenu("คุณภาพ 90%");
const sv3 = await until(async () => (await log("grab_save")).find((x) => x.req?.dest === "save"), 5000);
check(
  "203.45 บันทึกซ้ำเป็น JPG คุณภาพ 90 ส่งชนิด jpg ไปตัวบันทึก",
  sv3?.req.format === "jpg" && sv3.req.items?.[0]?.n === 480,
  JSON.stringify(sv3?.req && { format: sv3.req.format, n: sv3.req.items?.[0]?.n }),
);
await sleep(400);
// เลิกหัวใจ กดหัวใจ (203.36)
mi = await menuOf(480);
check(
  "203.36 ภาพที่มีหัวใจ เมนูมีข้อเลิกหัวใจ",
  mi.some((x) => x.t === "เลิกหัวใจ" && !x.dis),
  mi.map((x) => x.t).join(" | "),
);
await clearLog();
await pickMenu("เลิกหัวใจ");
const unl = await until(async () => (await log("set_frame_like")).find((x) => x.n === 480 && x.on === false), 4000);
check("203.36 กดเลิกหัวใจ ส่งเลิกหัวใจเฟรม 480", !!unl, JSON.stringify(unl));
await until(() => p.evaluate((sel) => !document.querySelector(sel + " [data-gal-liked]"), cellOf(480)), 4000);
mi = await menuOf(480);
check(
  "203.36 เลิกหัวใจแล้ว เมนูกลับเป็นกดหัวใจ",
  mi.some((x) => x.t === "กดหัวใจ"),
  mi.map((x) => x.t).join(" | "),
);
await pickMenu("กดหัวใจ");
await until(() => p.$(cellOf(480) + " [data-gal-liked]"), 4000);
await sleep(300);
mi = await menuOf(480);
await clearLog();
await pickMenu("คัดลอกภาพ");
const cp = await until(async () => (await log("grab_save")).find((x) => x.req?.dest === "copy"), 5000);
check("คัดลอกภาพส่งเฟรม 480 ไปคัดลอก", cp?.req.items?.[0]?.n === 480);
await sleep(300);
await menuOf(1500);
await clearLog();
await pickMenu("ส่งไปเป็นปก");
await until(async () => (await navOn()) === "ใส่โปสเตอร์", 5000);
check("ส่งไปเป็นปก ไปหน้าใส่โปสเตอร์", (await navOn()) === "ใส่โปสเตอร์", await navOn());
const fc = (await log("grab_full")).find((x) => x.n0 === 1500);
check("ภาพที่รู้แค่เลขเฟรม ถอดภาพเต็มที่เวลาจากตาราง 62.5 วินาที", !!fc && Math.abs(fc.ss - 62.5) < 0.01, JSON.stringify(fc));
await goNav("คลังภาพ");
await sleep(400);
await menuOf(480);
await pickMenu("ไปดูหนังตรงเฟรมนี้");
await until(async () => (await navOn()) === "ดูหนัง", 5000);
check("ไปดูหนังตรงเฟรมนี้ ไปหน้าดูหนัง", (await navOn()) === "ดูหนัง");
await goNav("คลังภาพ");
await sleep(400);
await menuOf(480);
await pickMenu("แตกเฟรมรอบภาพนี้");
await until(async () => (await navOn()) === "เฟรม", 5000);
check("แตกเฟรมรอบภาพนี้ ไปหน้าเฟรม", (await navOn()) === "เฟรม");
await goNav("คลังภาพ");
await sleep(400);

// ---------- ไฟล์หนังหาย ----------
await p.evaluate(
  ({ B }) => {
    window.__galThumbForget();
    window.__emit("movie-updated", {
      ...B,
      likes: [
        { n: 240, ms: 10000 },
        { n: 720, ms: 30000 },
      ],
      missing: true,
    });
  },
  { B },
);
await sleep(300);
await p.click(`[data-gal-list] [data-gal-item="${esc(B.path)}"]`);
const failCell = await until(() => p.$("[data-gal-fail]"), 4000);
check("ไฟล์หนังหายและไม่มีภาพที่บันทึก ช่องภาพบอกว่าดึงภาพไม่ได้ ไม่หมุนรอค้าง", !!failCell);
const mm = await menuOf(240, B);
const cpM = mm.find((x) => x.t.startsWith("คัดลอก"));
check(
  "ไฟล์หนังหาย คัดลอกภาพกดไม่ได้พร้อมเหตุผลไดรฟ์อาจถอดออก",
  !!cpM?.dis && /ไดรฟ์อาจถอดออก/.test(cpM.why ?? ""),
  JSON.stringify(cpM),
);
await p.keyboard.press("Escape");
await sleep(200);

// ---------- โครงจาง ----------
await p.evaluate(() => {
  window.__delay.grab_saved = 1500;
  window.__galForget();
});
await segClick("กรองภาพ", "หัวใจ");
await sleep(250);
const sk = await p.$("[data-gal-skel]");
const skCells = await p.$$eval("[data-gal-skel] .gcell", (xs) => xs.length).catch(() => 0);
const loadingWord = await p.evaluate(() =>
  /กำลังโหลด/.test(document.querySelector("[data-gallery]")?.textContent ?? ""),
);
check(
  "ระหว่างอ่านรายการภาพที่บันทึก ขึ้นโครงจางรูปช่องภาพ ไม่ใช่คำว่ากำลังโหลด",
  !!sk && skCells >= 8 && !loadingWord,
  `${skCells} ช่อง`,
);
const headSk = {
  t: await txt("[data-gal-title]"),
  sk: !!(await p.$("[data-gal-subskel]")),
  sub: await txt("[data-gal-sub]"),
};
check(
  "ระหว่างอ่านรายการ หัวหน้าเป็นคลังภาพกับตัวนับเป็นโครงจาง ไม่ขึ้นเลขที่ยังไม่ครบ",
  headSk.t === "คลังภาพ" && headSk.sk && headSk.sub === null,
  JSON.stringify(headSk),
);
await shot("6-โครงจาง");
await until(() => p.$("[data-gal-cell]"), 6000);
check("อ่านเสร็จ โครงจางหายแล้วภาพขึ้น", !(await p.$("[data-gal-skel]")) && !!(await p.$("[data-gal-cell]")));
await p.evaluate(() => {
  window.__delay.grab_saved = 0;
});
await segClick("กรองภาพ", "ทั้งหมด");
await sleep(200);

export {
  dgrp,
  likeAt,
  dg2,
  ddOn,
  esc,
  cellOf,
  viewer,
  full,
  imgSrc,
  savedSrc,
  ITEMS,
  readMenu,
  menuOf,
  pickMenu,
  mi,
  want,
  rv,
  subList,
  sv,
  savedMark,
  toastTxt,
  sub2,
  png2,
  jpg2,
  sv3,
  unl,
  cp,
  fc,
  failCell,
  mm,
  cpM,
  sk,
  skCells,
  loadingWord,
  headSk,
};
