// part-1 · ส่วนหนึ่งของ check-av.mjs บรรทัด 1 ถึง 240 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี เมนูซ้าย · หน้าว่าง · ลากหนังกับเสียงซับมาพร้อมกัน · ภาษา · ตั้งหลัก ดีเลย์ · เอาออก เลื่อนลำดับ · ปก
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  mkdirSync,
  writeFileSync,
  copyFileSync,
  rmSync,
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  utimesSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { connect, sleep } from "../lib/cdp-client.mjs";

const ROOT = process.cwd();
const AV = join(ROOT, "test-media", "สร้าง", "เสียงซับ");
const IMG = join(ROOT, "test-media", "สร้าง", "รูป");
const T = join(ROOT, "src-tauri", "tools");
const DIR = "D:\\dev\\tmp\\ชั้นหน้าเสียงซับ";
const OUT = "docs/report-2026-11-07/เสียงซับ-ขั้น2";
mkdirSync(OUT, { recursive: true });
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const ident = (p) =>
  JSON.parse(spawnSync(join(T, "mkvmerge.exe"), ["-J", p], { encoding: "utf8", maxBuffer: 64 << 20 }).stdout || "{}");

const c = await connect();
const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass: !!pass, detail: String(detail) });
  console.log(`${pass ? "✅" : "❌"} ${name}${detail ? " · " + detail : ""}`);
};
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const q = (js) => c.evaluate(`(() => { ${js} })()`);
const shot = async (f, sel, pad = 0) => {
  await c.move(5, 700);
  await sleep(250);
  return c.shot(`${OUT}/${f}`, sel, pad);
};
const waitFor = async (js, ms = 20000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await q(js)) return true;
    await sleep(150);
  }
  return false;
};
const drop = (paths) => c.evaluate(`window.__avDrop(${JSON.stringify(paths)}, 400, 300)`);
// ตัวตรวจนี้ตรวจการ์ดตั้งค่าแทร็กแบบกางใต้แถว (ค่าตั้งต้นที่พี่กันเลือก) ตั้งชั่วคราวไม่จำค่า แล้วคืนค่าเดิมตอนจบ
// (เดิมใช้แบบที่จำไว้ในเครื่อง ค้างเป็นแบบหน้าต่างซ้อนจากรอบก่อน หัวการ์ดไปอยู่หัวหน้าต่าง ข้อการ์ดตั้งค่าแทร็กไม่ผ่าน เจอตอนตรวจชุด BUGS ข้อ 113 ถึง 121)
const tpBefore = await q("return localStorage.getItem('ms.trackPanel');");
await c.ready("__setTrackPanel");
await q("window.__setTrackPanel('under', false); return 1;");
const row = (i) => `document.querySelectorAll('.trk:not(.head)')[${i}]`;

rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
copyFileSync(join(AV, "ดาวตก (2024).mkv"), join(DIR, "ดาวตก (2024).mkv"));
const MOVIE = join(DIR, "ดาวตก (2024).mkv");
const h0 = sha(MOVIE);
await inv("dev_fake_free", { bytes: 0 });
await inv("set_settings", {
  patch: {
    folders: [DIR],
    originalAfter: "keep",
    outputFormat: "mkv",
    checkSourceBefore: true,
    checkOutputAfter: true,
  },
});
await c.evaluate("localStorage.removeItem('ms.codecLast'); location.hash = ''; location.reload()");
await sleep(1500);
await q("window.__setTrackPanel?.('under', false); return 1;"); // หลังโหลดหน้าใหม่ ค่าที่ตั้งก่อนโหลดหาย ตั้งซ้ำ
await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

// ---------- เมนูซ้าย · หน้าว่าง ----------
// รอเมนูขึ้นก่อนกด รอบแรกหลังเปิดโปรแกรม หน้าโหลดนานกว่า 1.5 วินาที ตัวตรวจพังตรงนี้ (24 พ.ย. 2569)
await waitFor(
  "return [...document.querySelectorAll('.side .nav')].some(b => b.innerText.includes('เสียงและซับ'))",
  30000,
);
await c.evaluate(`[...document.querySelectorAll('.side .nav')].find(b => b.innerText.includes('เสียงและซับ')).click()`);
await waitFor("return !!document.querySelector('[data-av-page]')");
const empty = await q("return document.querySelector('[data-av-page]').innerText");
const navs = await q(
  "return [...document.querySelectorAll('.side .nav .navtxt')].map(b => b.textContent.trim()).join('|')",
);
check(
  "เมนูซ้ายเรียง ใส่โปสเตอร์ จับคู่ปก เสียงและซับ · หน้าว่างบอกให้ลากไฟล์หนัง",
  empty.includes("ลากไฟล์หนังมาวางตรงนี้") &&
    empty.includes("แล้วลากไฟล์เสียงหรือซับตามมาวางได้เลย") &&
    /ใส่โปสเตอร์\|จับคู่ปก[^|]*\|เสียงและซับ/.test(navs),
  navs,
);
await shot("01-หน้าว่าง.png", ".main");

// ---------- ลากหนังกับเสียงซับมาพร้อมกัน ----------
await drop([
  join(AV, "ดาวตก (2024) พากย์ไทย DELAY -120ms.ac3"),
  MOVIE,
  join(AV, "ดาวตก (2024).th.srt"),
  join(AV, "ดาวตก (2024).tis620.th.srt"),
  join(AV, "ดาวตก (2024).en.vtt"),
]);
await waitFor("return document.querySelectorAll('.trk:not(.head)').length >= 6", 30000);
await sleep(600);
const rows = await q(
  "return [...document.querySelectorAll('.trk:not(.head)')].map(r => r.innerText.replace(/\\s+/g, ' '))",
);
check(
  "ไม่มีแถบแจ้งค้างบนจอหลังเพิ่มไฟล์ (ข้อความแจ้งอยู่ที่ป้ายในแถว)",
  (await q("return document.querySelectorAll('.toast').length")) === 0,
);
check(
  "ลากหนังกับเสียงซับมาพร้อมกัน โปรแกรมแยกเองว่าไฟล์ไหนเป็นหนัง · ได้ 6 แถว",
  rows.length === 6 &&
    rows[0].includes("H.264") &&
    rows[1].includes("AAC") &&
    rows[2].includes("AC-3") &&
    rows[2].includes("เพิ่มใหม่"),
  rows.map((r) => r.slice(0, 40)).join(" | "),
);
const d2 = await q(`return ${row(2)}.querySelector('.avnum').value`);
check(
  "พากย์ไทย ดีเลย์ −120 จากชื่อไฟล์ ขึ้นป้าย · ภาษาไทยจากชื่อ · 5.1",
  rows[2]?.includes("ดีเลย์จากชื่อไฟล์") && rows[2].includes("ไทย") && rows[2].includes("5.1") && d2 === "-120",
  d2,
);
check(
  "ซับ TIS-620 ขึ้นป้าย · ซับ VTT ขึ้นป้าย แปลงเป็น SRT",
  rows[4]?.includes("TIS-620") && rows[5]?.includes("แปลงเป็น SRT"),
  `${rows[4]?.slice(0, 60)} | ${rows[5]?.slice(0, 60)}`,
);
const chips = await q(
  "return [...document.querySelectorAll('.trk:not(.head) .ft')].map(f => f.innerText + ':' + getComputedStyle(f).backgroundColor)",
);
check(
  "คอลัมน์ชนิด H.264 AAC AC-3 SRT SRT VTT สีต่างกันตามชนิด",
  new Set(chips.map((x) => x.split(":")[1])).size >= 4 &&
    chips.map((x) => x.split(":")[0]).join(" ") === "H.264 AAC AC-3 SRT SRT VTT",
  chips.join(" | "),
);
await shot("02-ตารางแทร็ก.png", ".main");

// ---------- ภาษา ----------
await c.evaluate(`${row(3)}.querySelector('[data-lang-btn]').click()`);
await waitFor("return !!document.querySelector('[data-lang-pop]')");
const pop = await q(
  "const r = document.querySelector('[data-lang-pop]').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: innerHeight, first: [...document.querySelectorAll('[data-lang-pop] .lrow')].slice(0, 2).map(x => x.innerText.split('\\n')[0]).join(','), n: document.querySelectorAll('[data-lang-pop] .lrow').length }",
);
check(
  "รายการภาษา ไทย อังกฤษ บนสุด ครบราวพันภาษา ไม่ล้นขอบจอ",
  pop.first === "ไทย,อังกฤษ" && pop.n > 900 && pop.bottom <= pop.h && pop.top >= 34,
  JSON.stringify(pop),
);
await shot("03-รายการภาษา.png", ".main");
await c.type("jpn");
await sleep(250);
const jp = await q(
  "return [...document.querySelectorAll('[data-lang-pop] .lrow')].map(x => x.innerText.split('\\n')[0])",
);
check("พิมพ์ค้นรหัส jpn เจอญี่ปุ่น", jp[0] === "ญี่ปุ่น", jp.slice(0, 3).join(","));
await c.key("Escape");
await sleep(200);
await c.evaluate(`${row(3)}.querySelector('[data-lang-btn]').click()`);
await waitFor("return !!document.querySelector('[data-lang-pop]')");
await c.type("ำืเ");
await sleep(250);
const sw = await q(
  "return [...document.querySelectorAll('[data-lang-pop] .lrow')].map(x => x.innerText.split('\\n')[0])",
);
check("ลืมสลับแป้นพิมพ์ ำืเ (คือ eng) ก็หาเจออังกฤษ", sw[0] === "อังกฤษ", sw.slice(0, 3).join(","));
await c.key("Escape");
await sleep(200);

// ---------- ตั้งหลัก ดีเลย์ ----------
await c.evaluate(`${row(2)}.querySelector('[data-main]').click()`);
await c.evaluate(`${row(3)}.querySelector('[data-main]').click()`);
await c.evaluate(`${row(3)}.click()`);
for (let i = 0; i < 5; i++) await c.evaluate(`[...${row(3)}.querySelectorAll('.delay button')][1].click()`);
await sleep(200);
const d3 = await q(`return ${row(3)}.querySelector('.avnum').value`);
check("ปุ่ม + ดีเลย์ทีละ 100 ms กด 5 ครั้งได้ +500", d3 === "+500", d3);
const mains = await q(
  "return [...document.querySelectorAll('.trk:not(.head) [data-main]')].map(r => r.getAttribute('aria-checked'))",
);
check(
  "ตั้งพากย์ไทยเป็นเสียงหลัก ซับไทยเป็นซับหลัก · หลักมีแทร็กเดียวต่อชนิด",
  JSON.stringify(mains) === JSON.stringify(["false", "true", "true", "false", "false"]),
  mains.join(","),
);
const detail = await q("return document.querySelector('[data-track-detail]')?.innerText ?? ''");
check(
  "การ์ดตั้งค่าแทร็กของแถวที่กด ภาษา ชื่อ ซับหลัก ดีเลย์",
  detail.includes("ตั้งค่าแทร็ก") && detail.includes("ตั้งเป็นซับหลัก") && detail.includes("ติดลบแปลว่าซับมาเร็วขึ้น"),
  detail.replace(/\s+/g, " ").slice(0, 80),
);
await shot("04-ตั้งค่าแทร็ก.png", "[data-track-detail]", 6);

// ---------- เอาออก เลื่อนลำดับ ----------
await c.evaluate(`${row(1)}.querySelector('[data-remove]').click()`);
await sleep(150);
const out1 = await q(`return ${row(1)}.className + ' · ' + document.querySelector('[data-counts]').innerText`);
check("เอาเสียงเดิมออก แถวจาง ขีดฆ่า นับว่าเอาออก 1", out1.includes("out") && out1.includes("เอาออก 1"), out1);
await c.evaluate(`${row(1)}.querySelector('[data-undo]').click()`);
await c.evaluate(`${row(2)}.querySelectorAll('.mv button')[0].click()`);
await sleep(150);
const ord = await q("return [...document.querySelectorAll('.trk:not(.head) .ft')].map(f => f.innerText).join(' ')");
check("เอากลับได้ · เลื่อนพากย์ไทยขึ้นเหนือเสียงเดิม", ord === "H.264 AC-3 AAC SRT SRT VTT", ord);

// ---------- ปก ----------
await c.evaluate(`window.__avDrop(${JSON.stringify([join(IMG, "poster.jpg")])}, 0, 0)`);
await waitFor("return !!document.querySelector('[data-use]')", 20000);
await sleep(900);
await c.evaluate("document.querySelector('[data-use]').click()");
await waitFor("return document.querySelector('[data-slot=cover]').innerText.includes('เพิ่มใหม่')", 20000);
await sleep(300);
const slot = await q("return document.querySelector('[data-slot=cover]').innerText.replace(/\\s+/g, ' ')");
check(
  "ลากรูปแนวตั้งมาวาง หน้าครอปขึ้น กดใช้รูปนี้ ช่องปกตั้งเป็นรูปใหม่",
  slot.includes("cover.jpg") && slot.includes("เพิ่มใหม่") && slot.includes("ครอป/แปลงรูป") && slot.includes("เอารูปออก"),
  slot,
);
await shot("05-ปก.png", "[data-slot=cover]", 6);

// ---------- ไปหน้าอื่นแล้วกลับมา งานยังอยู่ ----------
await c.evaluate("[...document.querySelectorAll('.side .nav')].find(b => b.innerText.includes('ตั้งค่า')).click()");
await sleep(500);
await c.evaluate("[...document.querySelectorAll('.side .nav')].find(b => b.innerText.includes('เสียงและซับ')).click()");
await waitFor("return document.querySelectorAll('.trk:not(.head)').length > 0");
const back = await q(
  "return [...document.querySelectorAll('.trk:not(.head) .ft')].map(f => f.innerText).join(' ') + ' · ' + document.querySelector('[data-slot=cover]').innerText.includes('เพิ่มใหม่') + ' · ' + document.querySelectorAll('.trk:not(.head)')[3].querySelector('.avnum').value",
);
check("ไปหน้าตั้งค่าแล้วกลับมา แทร็ก ลำดับ ดีเลย์ ปกใหม่ ยังอยู่ครบ", back === "H.264 AC-3 AAC SRT SRT VTT · true · +500", back);

export {
  mkdirSync,
  writeFileSync,
  copyFileSync,
  rmSync,
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  utimesSync,
  createHash,
  spawnSync,
  join,
  connect,
  sleep,
  ROOT,
  AV,
  IMG,
  T,
  DIR,
  OUT,
  sha,
  ident,
  c,
  results,
  check,
  inv,
  q,
  shot,
  waitFor,
  drop,
  tpBefore,
  row,
  MOVIE,
  h0,
  empty,
  navs,
  rows,
  d2,
  chips,
  pop,
  jp,
  sw,
  d3,
  mains,
  detail,
  out1,
  ord,
  slot,
  back,
};
