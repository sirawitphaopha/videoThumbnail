// part-1 · ส่วนหนึ่งของ check-stage5.mjs บรรทัด 1 ถึง 330 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { mkdirSync, writeFileSync, copyFileSync, rmSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { connect, sleep } from "../lib/cdp-client.mjs";

const SRC = join("test-media", "สร้าง", "หนัง");
const DIR = "D:\\dev\\tmp\\ชั้นข้อมูลไฟล์";
const OUT = "docs/report-2026-11-06/ขั้น5";
mkdirSync(OUT, { recursive: true });
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
copyFileSync(join(SRC, "ดาวเหนือ (2023).mkv"), join(DIR, "ดาวเหนือ (2023).mkv"));
const movie = join(DIR, "ดาวเหนือ (2023).mkv");
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const h0 = sha(movie);

const c = await connect();
const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass: !!pass, detail: String(detail) });
  console.log(`${pass ? "✅" : "❌"} ${name}${detail ? " · " + detail : ""}`);
};
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const q = (js) => c.evaluate(`(() => { ${js} })()`);
const shot = async (f, sel) => {
  await c.move(100, 600);
  await sleep(250);
  return c.shot(`${OUT}/${f}`, sel, 0);
};

const askBefore = (await inv("get_settings")).settings.hashSaveAsk;
await inv("set_settings", { patch: { folders: [DIR], hashSaveAsk: false } });
await c.evaluate("location.hash = ''; location.reload()");
await sleep(2500);
await c.book("ดาวเหนือ (2023)");
await sleep(300);
await c.evaluate("[...document.querySelectorAll('.detail .btn')].find(b => b.innerText.includes('MediaInfo')).click()");
for (let i = 0; i < 40 && !(await q("return !!document.querySelector('[data-mi]')")); i++) await sleep(150);
const heads = await q(
  "return [...document.querySelectorAll('[data-mi] .mih')].map(h => h.innerText.replace(/\\n/g, ' '))",
);
await shot("01-ข้อมูลไฟล์.png", ".main");
// ตรงกับรัน MediaInfo เองทุกบรรทัด
const mine = await q(
  "return [...document.querySelectorAll('[data-mi] .mir')].map(r => r.children[0].innerText + ' : ' + r.children[2].innerText)",
);
const theirs = spawnSync(join("src-tauri", "tools", "MediaInfo.exe"), [movie], { encoding: "utf8" })
  .stdout.split(/\r?\n/)
  .filter((l) => l.includes(" : "))
  .map((l) => {
    const i = l.indexOf(" : ");
    return l.slice(0, i).trim() + " : " + l.slice(i + 3).trim();
  });
check(
  "ข้อความ MediaInfo ตรงกับรัน MediaInfo เองทุกบรรทัด · หัวหมวดเป็นชื่อหมวดอย่างเดียว",
  JSON.stringify(mine) === JSON.stringify(theirs) && heads.includes("Audio #2"),
  `${mine.length} บรรทัด · ${heads.join(" | ")}`,
);
const noX = await q(
  "return { cbx: document.querySelectorAll('[data-mi] .cbx').length, ext: document.querySelectorAll('[data-mi] .miext').length, bar: !!document.querySelector('[data-info-page] [data-extract]') }",
);
check(
  "หน้า MediaInfo ดูข้อมูลอย่างเดียว ไม่มีช่องติ๊กหัวหมวด ป้ายแยกเป็น และแถบแยกไฟล์ (BUGS ข้อ 35)",
  noX.cbx === 0 && noX.ext === 0 && !noX.bar,
  JSON.stringify(noX),
);

// แยกไฟล์ย้ายไปหน้าเสียงและซับแล้ว (BUGS ข้อ 35) · กดปุ่มเสียงและซับในหน้า MediaInfo แล้วเลือกวิธีแยกออกจากหนัง รอช่องติ๊กพร้อม
const toAvExtract = async (name) => {
  await c.evaluate("document.querySelector('[data-info-av]').click()");
  for (
    let i = 0;
    i < 80 &&
    !(await q(
      `return (document.querySelector('[data-movie-chip]')?.innerText ?? '').includes(${JSON.stringify(name)})`,
    ));
    i++
  )
    await sleep(150);
  await c.evaluate(
    "[...document.querySelectorAll('[data-method] .avm-card')].find(b => b.innerText.includes('แยกออกจากหนัง')).click()",
  );
  for (
    let i = 0;
    i < 80 &&
    !(await q(
      "return document.querySelectorAll('.mv.xpick [data-xpick]').length > 0 && !document.querySelector('.mv.xpick .chk.off')",
    ));
    i++
  )
    await sleep(150);
};
const tick = (keys) =>
  c.evaluate(`${JSON.stringify(keys)}.forEach(k => document.querySelector('[data-xpick="' + k + '"]').click())`);
/** กลับวิธีรวม (วิธีจำไว้ในโปรแกรม) แล้วเปิดหน้า MediaInfo ของเรื่องนั้นจากชั้นวาง */
const backToInfo = async (name) => {
  await c.evaluate(
    "[...document.querySelectorAll('[data-method] .avm-card')].find(b => b.innerText.includes('รวมเข้าไฟล์หนัง'))?.click()",
  );
  await sleep(200);
  await c.evaluate(
    "[...document.querySelectorAll('.side .nav')].find(b => b.innerText.trim().split(/\\s*\\n/)[0] === 'ชั้นวางหนัง').click()",
  );
  await sleep(500);
  await c.evaluate(
    "[...document.querySelectorAll('[data-info-page] button')].find(b => b.innerText === 'กลับไปชั้นวาง')?.click()",
  );
  await sleep(400);
  await c.book(name);
  await sleep(300);
  await c.evaluate(
    "[...document.querySelectorAll('.detail .btn')].find(b => b.innerText.includes('MediaInfo')).click()",
  );
  for (let i = 0; i < 60 && !(await q("return !!document.querySelector('[data-mi]')")); i++) await sleep(150);
};

// ติ๊กเสียงที่ 2 ซับที่ 1 บทของหนัง ในหน้าเสียงและซับ แล้วแยก
await toAvExtract("ดาวเหนือ (2023)");
await tick(["audio:2", "text:1", "menu:1"]);
await sleep(200);
// แถบล่างบอกจำนวน รายชื่อชิ้นอยู่ในข้อความตอนชี้ (แถบล่างแถวเดียวตั้งแต่ BUGS ข้อ 92 · บทของหนังเปลี่ยนชื่อเป็น Chapter ของหนัง)
const bar = await q("return document.querySelector('[data-extract]').innerText");
const barTitle = await q("return document.querySelector('[data-extract] .xpicks')?.title ?? ''");
await shot("02-เลือกแยก.png", "[data-extract]");
await c.evaluate("document.querySelector('[data-extract-start]').click()");
for (
  let i = 0;
  i < 100 && !(await q("return document.querySelector('[data-extract]').innerText.includes('แยกครบ')"));
  i++
)
  await sleep(150);
const xdone = await q("return document.querySelector('[data-extract]').innerText");
await shot("03-แยกครบ.png", "[data-extract]");
const xdir = join(DIR, "แยกไฟล์");
const files = existsSync(xdir) ? readdirSync(xdir) : [];
check(
  "หน้าเสียงและซับ ติ๊ก 3 อย่างแล้วแยก ได้ครบ 3 ไฟล์ ชื่อแบบต้นแบบ · ไฟล์หนังเดิม hash เท่าเดิม",
  bar.includes("เลือกไว้ 3 อย่าง") &&
    barTitle === "เสียงที่ 2, ซับที่ 1, Chapter ของหนัง" &&
    xdone.includes("แยกครบ 3 ไฟล์") &&
    files.includes("ดาวเหนือ (2023).Audio2.en.ac3") &&
    files.includes("ดาวเหนือ (2023).Text1.th.srt") &&
    files.includes("ดาวเหนือ (2023).chapters.xml") &&
    sha(movie) === h0,
  files.join(", "),
);

// แยกซ้ำ ชื่อชน · ไม่เขียนทับ
await c.evaluate(
  "[...document.querySelectorAll('[data-extract] button')].find(b => b.innerText === 'แยกอย่างอื่นต่อ').click()",
);
await sleep(200);
const before = Object.fromEntries(files.map((f) => [f, sha(join(xdir, f))]));
await c.evaluate("document.querySelector('[data-extract-start]').click()");
for (
  let i = 0;
  i < 60 && !(await q("return document.querySelector('[data-extract]').innerText.includes('มีไฟล์ชื่อเดียวกันอยู่แล้ว')"));
  i++
)
  await sleep(150);
const conflict = await q("return document.querySelector('[data-extract]').innerText");
await shot("04-ชื่อชน.png", "[data-extract]");
const same = files.every((f) => sha(join(xdir, f)) === before[f]);
await c.evaluate(
  "[...document.querySelectorAll('[data-extract] button')].find(b => b.innerText === 'ตั้งชื่อใหม่ต่อท้ายเลข 2').click()",
);
for (
  let i = 0;
  i < 100 && !(await q("return document.querySelector('[data-extract]').innerText.includes('แยกครบ')"));
  i++
)
  await sleep(150);
const files2 = readdirSync(xdir);
check(
  "แยกซ้ำ ชื่อชน บอกมีไฟล์ชื่อเดียวกันอยู่แล้ว ไม่เขียนทับ · กดตั้งชื่อใหม่ต่อท้ายเลข 2 ได้ไฟล์ใหม่",
  conflict.includes("โปรแกรมไม่เขียนทับไฟล์เดิม") && same && files2.includes("ดาวเหนือ (2023).Audio2.en 2.ac3"),
  files2.join(", "),
);
// การ์ดบอกชื่อไฟล์ที่มีอยู่แล้วทุกไฟล์ · ชน 3 ไฟล์ ปุ่มข้ามบอกจำนวน (ผู้ช่วยตรวจสเปกข้อ 10)
check(
  "การ์ดชื่อชนบอกชื่อไฟล์ที่มีอยู่แล้วทุกไฟล์ · ชนหลายไฟล์ปุ่มข้ามบอกจำนวน",
  conflict.includes("ในที่เก็บมีไฟล์ ดาวเหนือ (2023).Audio2.en.ac3 อยู่แล้ว") &&
    conflict.includes("ในที่เก็บมีไฟล์ ดาวเหนือ (2023).Text1.th.srt อยู่แล้ว") &&
    conflict.includes("ข้ามทั้ง 3 ไฟล์"),
  conflict.split("\n").join(" / "),
);

// แยกภาพเป็นสตรีมล้วน .h264 แบบ mkvextract (BUGS ข้อ 35 ต่อ พี่กัน "มันสามารถเเยกเป้น h264 เดี่ยวๆได้นี่นา")
await c.evaluate(
  "[...document.querySelectorAll('[data-extract] button')].find(b => b.innerText === 'แยกอย่างอื่นต่อ')?.click()",
);
await sleep(200);
await tick(["audio:2", "text:1", "menu:1"]); // เอาติ๊กเดิมออก
await tick(["video:1"]);
await c.evaluate(
  "[...document.querySelectorAll('[data-xraw=\"video:1\"] .seg button')].find(b => b.innerText === '.h264').click()",
);
await sleep(300);
const rawBar = await q("return document.querySelector('[data-extract]').innerText");
const rawTitle = await q("return document.querySelector('[data-extract] .xpicks')?.title ?? ''");
await c.evaluate("document.querySelector('[data-extract-start]').click()");
for (
  let i = 0;
  i < 100 && !(await q("return document.querySelector('[data-extract]').innerText.includes('แยกครบ')"));
  i++
)
  await sleep(150);
const rawFile = join(xdir, "ดาวเหนือ (2023).Video1.h264");
const rawProbe = existsSync(rawFile)
  ? JSON.parse(
      spawnSync(
        join("src-tauri", "tools", "ffprobe.exe"),
        ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", rawFile],
        { encoding: "utf8" },
      ).stdout || "{}",
    )
  : {};
check(
  "แถวภาพเลือก .h264 แล้วแยก ได้สตรีม H.264 ล้วนแบบที่ mkvextract ทำ เปิดอ่านได้ ไฟล์หนังเดิม hash เท่าเดิม",
  rawBar.includes("เลือกไว้ 1 อย่าง") &&
    rawTitle === "ภาพ" &&
    existsSync(rawFile) &&
    rawProbe.streams?.[0]?.codec_name === "h264" &&
    rawProbe.format?.format_name === "h264" &&
    sha(movie) === h0,
  `${rawProbe.format?.format_name ?? "ไม่มีไฟล์"} · ${rawProbe.streams?.[0]?.codec_name ?? ""}`,
);

// ค่า hash (ยังอยู่หน้า MediaInfo)
await backToInfo("ดาวเหนือ (2023)");
await c.evaluate("document.querySelector('[data-hash-start]').click()");
for (let i = 0; i < 100 && !(await q("return !!document.querySelector('[data-hash] .hrow')")); i++) await sleep(150);
await sleep(300);
const vals = await q(
  "return Object.fromEntries([...document.querySelectorAll('[data-hash] .hrow')].map(r => [r.querySelector('.halg').innerText, r.querySelector('.hval').innerText]))",
);
const win = (alg) =>
  spawnSync("powershell", ["-NoProfile", "-Command", `(Get-FileHash -Algorithm ${alg} -LiteralPath $env:F).Hash`], {
    env: { ...process.env, F: movie },
    encoding: "utf8",
  })
    .stdout.trim()
    .toLowerCase();
check(
  "ค่า hash ตรงกับตัวคำนวณของ Windows · CRC32 ตัวพิมพ์ใหญ่",
  vals["MD5"] === win("MD5") && vals["SHA-256"] === win("SHA256") && /^[0-9A-F]{8}$/.test(vals["CRC32"] ?? ""),
  JSON.stringify(vals),
);
const lib = (await inv("get_library")).movies.find((m) => m.path === movie);
check("ค่า SHA-256 จดไว้ในคลังใช้ตอนตรวจแบบเร็ว", lib?.sha256 === vals["SHA-256"]);
await c.evaluate("document.querySelector('[data-hash] input').focus()");
// สองตัวท้ายต้องต่างจากของจริงทั้งคู่ เดิมใส่ ff ตายตัว ค่าจริงลงท้ายด้วย f ก็ต่างแค่ตัวเดียว
await c.type(vals["SHA-256"].slice(0, 62) + vals["SHA-256"].slice(62).replace(/./g, (x) => (x === "0" ? "1" : "0")));
await sleep(500);
const bad = await q("return document.querySelector('[data-hash]').innerText");
await shot("05-ค่าhashไม่ตรง.png", "[data-hash]");
check(
  "วางค่าที่ต่างตัวท้าย บอกไม่ตรงกับ SHA-256 ต่างกันที่ 2 ตัวท้าย",
  bad.includes("ไม่ตรงกับ SHA-256 ของไฟล์นี้") && bad.includes("ต่างกันที่ 2 ตัวท้าย"),
);

// บันทึกไฟล์ .sha256 (BUGS ข้อ 30) · ปุ่มบอกสถานะ บรรทัดบอกที่อยู่กับปุ่มเปิดโฟลเดอร์ · ค่าเดิมไม่สร้างซ้ำ · ค่าไม่ตรงถามก่อน · ไม่เขียนทับ
const s1 = join(DIR, "ดาวเหนือ (2023).mkv.sha256"),
  s2 = join(DIR, "ดาวเหนือ (2023).mkv (2).sha256");
const body = `${vals["SHA-256"]} *ดาวเหนือ (2023).mkv\n`;
const shaFiles = () =>
  readdirSync(DIR)
    .filter((f) => f.endsWith(".sha256"))
    .sort()
    .join(", ");
const saveSt = () =>
  q(
    "const b = document.querySelector('[data-hash-save]'); const l = document.querySelector('[data-hash-saved]'); const k = document.querySelector('[data-hash-conflict]'); return { btn: b?.innerText ?? '', line: l?.innerText ?? '', st: l?.dataset.hashSaved ?? '', conflict: k?.innerText ?? '', reveal: !!document.querySelector('[data-hash-reveal]') }",
  );
await c.evaluate("document.querySelector('[data-hash-save]').click()");
await sleep(700);
const sv1 = await saveSt();
await shot("05ข-บันทึก-sha256-แล้ว.png", "[data-hash]");
check(
  "ตั้งบันทึกข้างไฟล์หนัง กดบันทึก ได้ไฟล์ .sha256 แบบที่ sha256sum อ่านได้ · ปุ่มขึ้นบันทึกแล้ว บรรทัดใต้ปุ่มบอกที่อยู่เต็ม มีปุ่มเปิดโฟลเดอร์",
  existsSync(s1) &&
    readFileSync(s1, "utf8").replace(/\r\n/g, "\n") === body &&
    sv1.btn === "บันทึกแล้ว" &&
    sv1.st === "saved" &&
    sv1.line.includes(s1) &&
    sv1.reveal,
  `${sv1.btn} · ${sv1.line.replace(/\n/g, " ")}`,
);
await c.evaluate("document.querySelector('[data-hash-save]').click()");
await sleep(700);
const sv2 = await saveSt();
check(
  "กดซ้ำ ค่าเดียวกันมีอยู่แล้ว ไม่สร้างไฟล์ (2) บอกว่ามีอยู่แล้ว",
  !existsSync(s2) &&
    sv2.st === "exists" &&
    sv2.line.includes("ค่าตรงกันอยู่แล้ว") &&
    shaFiles() === "ดาวเหนือ (2023).mkv.sha256",
  `${shaFiles()} · ${sv2.line.replace(/\n/g, " ")}`,
);
// ไฟล์ชื่อนี้มีอยู่แต่ค่าไม่ตรง · ถามก่อน ไม่เขียนทับ · กดบันทึกเป็นชื่อใหม่ได้ (2)
const other = "0".repeat(64) + " *ดาวเหนือ (2023).mkv\n";
writeFileSync(s1, other);
await c.evaluate("document.querySelector('[data-hash-save]').click()");
await sleep(700);
const sv3 = await saveSt();
await shot("05ค-sha256-ค่าไม่ตรง.png", "[data-hash]");
check(
  "มีไฟล์ชื่อนี้แต่ค่าไม่ตรง ขึ้นการ์ดถามก่อน ไฟล์เดิมไม่ถูกเขียนทับ",
  sv3.conflict.includes("ค่าในไฟล์ไม่ตรง") && readFileSync(s1, "utf8").replace(/\r\n/g, "\n") === other && !existsSync(s2),
  sv3.conflict.replace(/\n/g, " / "),
);
await c.evaluate("document.querySelector('[data-hash-newname]').click()");
await sleep(700);
const sv4 = await saveSt();
check(
  "กดบันทึกเป็นชื่อใหม่ ได้ไฟล์ (2) ค่าถูก ไฟล์เดิมยังเหมือนเดิม",
  existsSync(s2) &&
    readFileSync(s2, "utf8").replace(/\r\n/g, "\n") === body &&
    readFileSync(s1, "utf8").replace(/\r\n/g, "\n") === other &&
    sv4.st === "saved" &&
    sv4.line.includes(s2),
  `${shaFiles()} · ${sv4.line.replace(/\n/g, " ")}`,
);
// แบบถามที่บันทึก · ตัวตรวจส่งที่อยู่แทนหน้าต่างเลือกที่บันทึก (หน้าต่างจะเด้งขึ้นจอ)
const pick = join(DIR, "เลือกเอง", "ค่า hash.sha256");
mkdirSync(join(DIR, "เลือกเอง"), { recursive: true });

export {
  mkdirSync,
  writeFileSync,
  copyFileSync,
  rmSync,
  existsSync,
  readFileSync,
  readdirSync,
  createHash,
  spawnSync,
  join,
  connect,
  sleep,
  SRC,
  DIR,
  OUT,
  movie,
  sha,
  h0,
  c,
  results,
  check,
  inv,
  q,
  shot,
  askBefore,
  heads,
  mine,
  theirs,
  noX,
  toAvExtract,
  tick,
  backToInfo,
  bar,
  barTitle,
  xdone,
  xdir,
  files,
  before,
  conflict,
  same,
  files2,
  rawBar,
  rawTitle,
  rawFile,
  rawProbe,
  vals,
  win,
  lib,
  bad,
  s1,
  s2,
  body,
  shaFiles,
  saveSt,
  sv1,
  sv2,
  other,
  sv3,
  sv4,
  pick,
};
