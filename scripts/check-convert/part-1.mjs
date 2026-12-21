// part-1 · ส่วนหนึ่งของ check-convert.mjs บรรทัด 1 ถึง 330 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ข้อมูลเพลงกับรูปปกติดไป · ชื่อชนต่อท้าย (2) ไม่เขียนทับ · ไฟล์เดิม hash เท่าเดิม · หยุดทั้งคิวไม่ค้างไฟล์ · ที่ว่างไม่พอไม่เริ่ม
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { mkdirSync, writeFileSync, copyFileSync, rmSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { connect, sleep } from "../lib/cdp-client.mjs";

const AV = join("test-media", "สร้าง", "เสียงซับ");
const FF = resolve("src-tauri", "tools", "ffmpeg.exe");
const TMP = "D:\\dev\\tmp";
for (const d of readdirSync(TMP)) if (d.startsWith("แปลงเสียง-")) rmSync(join(TMP, d), { recursive: true, force: true });
const DIR = join(TMP, `แปลงเสียง-${Date.now()}`);
const BUILT = process.argv.includes("--built");
const OUT = BUILT ? "docs/report-2026-11-07/เสียงซับ-ตัวจริง" : "docs/report-2026-11-07/เสียงซับ-ขั้น2";
mkdirSync(OUT, { recursive: true });
mkdirSync(DIR, { recursive: true });
const F = (n) => join(DIR, n);
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const ff = (args) => execFileSync(FF, ["-hide_banner", "-loglevel", "error", "-y", ...args]);

// ไฟล์ทดสอบ · FLAC MP3 มีแท็กกับปก (make-test-media) · WAV ไม่มีแท็ก · AC-3 5.1 · ไฟล์ยาว 30 นาทีไว้เทสหยุด · วิดีโอไม่มีเสียง
console.log("เตรียมไฟล์ทดสอบ");
ff([
  "-f",
  "lavfi",
  "-i",
  "anoisesrc=color=pink:sample_rate=48000:amplitude=0.2:duration=1800",
  "-ac",
  "2",
  "-c:a",
  "pcm_s16le",
  F("ยาว 30 นาที.wav"),
]);
copyFileSync(join(AV, "เพลงทดสอบ 96k.flac"), F("เพลงทดสอบ 96k.flac"));
copyFileSync(join(AV, "เพลงทดสอบ.wav"), F("เพลงทดสอบ.wav"));
copyFileSync(join(AV, "เพลงทดสอบ.mp3"), F("เพลงทดสอบ.mp3"));
copyFileSync(join(AV, "ดาวตก (2024) พากย์ไทย DELAY -120ms.ac3"), F("พากย์ไทย 5.1.ac3"));
copyFileSync(join(AV, "เพลงทดสอบ 96k.flac"), F("เพลงทดสอบ 96k สำเนา.flac"));
copyFileSync(join(AV, "เพลงทดสอบ 96k.flac"), F("เพลงทดสอบ 96k TAK.flac"));
ff([
  "-f",
  "lavfi",
  "-i",
  "testsrc2=size=320x240:rate=25:duration=2",
  "-c:v",
  "libx264",
  "-pix_fmt",
  "yuv420p",
  "-an",
  F("ไม่มีเสียง.mp4"),
]);
// ไฟล์ชื่อชน · ไฟล์ปลายทางของ WAV มีอยู่แล้ว ต้องได้ (2) และไฟล์นี้ไม่ถูกแตะ
writeFileSync(F("เพลงทดสอบ.ape"), "ไฟล์เดิมห้ามทับ");
const ORDER = [
  "ยาว 30 นาที.wav",
  "เพลงทดสอบ 96k.flac",
  "เพลงทดสอบ.wav",
  "เพลงทดสอบ.mp3",
  "พากย์ไทย 5.1.ac3",
  "เพลงทดสอบ 96k สำเนา.flac",
  "เพลงทดสอบ 96k TAK.flac",
  "ไม่มีเสียง.mp4",
];
const h0 = Object.fromEntries(ORDER.map((n) => [n, sha(F(n))]));
const hBlock = sha(F("เพลงทดสอบ.ape"));

const c = await connect();
const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass: !!pass, detail: String(detail) });
  console.log(`${pass ? "✅" : "❌"} ${name}${detail ? " · " + detail : ""}`);
};
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const q = (js) => c.evaluate(`(() => { ${js} })()`);
/** ถ่ายภาพชิ้นที่สูงกว่าจอได้ครบ · ขยายความสูงหน้าจำลองชั่วคราวผ่าน CDP (หน้าต่างจริงไม่ขยับ ไม่ขึ้นจอ) แล้วคืนค่า
    รอบแรกถ่ายตามจอจริง ภาพคิวกับหน้าเทียบโดนตัดท้าย และแถบชื่อหน้าต่างทับหัวภาพ (เจอตอนตรวจภาพ) */
const shot = async (f, sel, pad = 6) => {
  await c.evaluate("document.querySelectorAll('.toast .x').forEach(b => b.click())");
  const m = await q(
    `const el = document.querySelector(${JSON.stringify(sel)}); return { w: innerWidth, h: innerHeight, need: el ? Math.ceil(el.getBoundingClientRect().height) + 160 : 0 }`,
  );
  const tall = m.need > m.h;
  if (tall) {
    await c.send("Emulation.setDeviceMetricsOverride", {
      width: m.w,
      height: Math.min(2600, m.need),
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(500);
  }
  await q(`document.querySelector(${JSON.stringify(sel)})?.scrollIntoView({ block: 'start' }); return 1`);
  await c.move(5, 5);
  await sleep(300);
  try {
    return await c.shot(`${OUT}/${f}`, sel, pad);
  } finally {
    if (tall) {
      await c.send("Emulation.clearDeviceMetricsOverride");
      await sleep(300);
    }
  }
};
const waitFor = async (js, ms = 30000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await q(js)) return true;
    await sleep(150);
  }
  return false;
};
const clickText = (sel, t) =>
  c.evaluate(
    `(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find(b => b.innerText.includes(${JSON.stringify(t)})); if (!b) throw new Error('ไม่เจอปุ่ม ' + ${JSON.stringify(t)}); b.click(); return true; })()`,
  );
const drop = (paths) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke('plugin:event|emit_to', { target: { kind: 'Webview', label: 'main' }, event: 'tauri://drag-drop', payload: { paths: ${JSON.stringify(paths)}, position: { x: 700, y: 400 } } })`,
  );
const row = (n) => `document.querySelector('[data-qrow="${n}"]')`;
const rowText = (n) => q(`return ${row(n)}?.innerText.replace(/\\s+/g, ' ') ?? ''`);
const leftovers = () => readdirSync(DIR).filter((n) => n.includes(".partial-"));

/* ---------- เตรียม ---------- */
await inv("dev_fake_free", { bytes: 0 });
await q(
  "localStorage.removeItem('ms.convAll'); localStorage.removeItem('ms.codecLast'); localStorage.removeItem('graph-prefs'); return 1",
);
// ตัวที่สร้างจริง จดทุกอย่างที่โดนกติกาความปลอดภัย (CSP) กัน ตั้งแต่ก่อนหน้าโหลด (แบบ check-graph --built)
if (BUILT) {
  await c.send("Page.enable");
  await c.send("Page.addScriptToEvaluateOnNewDocument", {
    source:
      "window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push({ dir: e.violatedDirective, uri: e.blockedURI }));",
  });
}
await c.evaluate("location.hash = ''; location.reload()");
await sleep(2500);
if (BUILT) {
  const origin = await q("return location.origin");
  check("ตัวโปรแกรมที่สร้างจริง หน้าโหลดจากตัวโปรแกรม ไม่ใช่ dev server", origin === "http://tauri.localhost", origin);
}
await waitFor("return !!document.querySelector('.side .nav')", 30000);
await clickText(".side .nav", "กราฟเสียง");
await waitFor("return !!document.querySelector('[data-gmode]')", 10000);
// ตัวรับไฟล์ที่ลากลงหน้าต่างลงทะเบียนหลังหน้าขึ้นราวครึ่งวินาที (เรียกฝั่ง Rust 4 รอบ) · รอบแรกลากทันทีหลังเปิดหน้า ไฟล์ไม่เข้าคิว
await sleep(1500);

/* ---------- 1 สลับโหมด · คิวว่าง ---------- */
const modes = await q("return [...document.querySelectorAll('[data-gmode]')].map(b => b.innerText.trim()).join(' · ')");
check("หน้ากราฟเสียงมีปุ่มสลับ ดูกราฟ กับ แปลงเสียง", modes === "ดูกราฟ · แปลงเสียง", modes);
await c.click('[data-gmode="convert"]');
await waitFor("return !!document.querySelector('[data-convert]')", 5000);
const empty = await q(
  "return document.querySelector('[data-qsum]').innerText + ' · ' + document.querySelector('[data-qstart]').innerText + ' · ' + document.querySelector('[data-qstart]').getAttribute('aria-disabled')",
);
check("โหมดแปลงเสียง คิวว่าง บอกว่ายังไม่มีไฟล์ ปุ่มแปลงกดไม่ได้", empty.includes("ยังไม่มีไฟล์") && empty.endsWith("true"), empty);

/* ---------- 2 ลากหลายไฟล์เข้าคิว ---------- */
await drop(ORDER.map(F));
await waitFor(
  `return document.querySelectorAll('[data-qrow]').length === ${ORDER.length} && ![...document.querySelectorAll('[data-qrow]')].some(r => r.querySelector('[data-qwait]')?.innerText === 'กำลังอ่านไฟล์')`,
  30000,
);
await waitFor("return !![...document.querySelectorAll('[data-qrow=\"เพลงทดสอบ 96k.flac\"] img.cqcov')].length", 15000);
const names = await q("return [...document.querySelectorAll('[data-qrow]')].map(r => r.dataset.qrow)");
check(
  `ลาก ${ORDER.length} ไฟล์พร้อมกัน เข้าคิวครบ เรียงตามที่ลาก`,
  JSON.stringify(names) === JSON.stringify(ORDER),
  names.join(" · "),
);
const flacRow = await rowText("เพลงทดสอบ 96k.flac");
check(
  "แถว FLAC บอกชนิด ช่อง บิต อัตราสุ่ม ขนาด มีรูปปกจากไฟล์ · ปลายทางตั้งต้น FLAC Level 5",
  flacRow.includes("FLAC 2.0") && flacRow.includes("24 บิต 96 kHz") && /FLAC.*Level 5/.test(flacRow),
  flacRow.slice(0, 160),
);
const bad = await rowText("ไม่มีเสียง.mp4");
check(
  "ไฟล์ที่ไม่มีแทร็กเสียง ขึ้นว่าอ่านไฟล์ไม่ได้ ไม่นับในคิว",
  bad.includes("อ่านไฟล์ไม่ได้") && bad.includes("ไม่มีแทร็กเสียง"),
  bad.slice(0, 140),
);
await drop([F("เพลงทดสอบ 96k.flac")]);
await sleep(600);
const dup = await q(
  "return document.querySelectorAll('[data-qrow]').length + ' · ' + ([...document.querySelectorAll('.toast')].map(t => t.innerText).join(' ') || 'ไม่มีแจ้ง')",
);
check(
  "ลากไฟล์เดิมซ้ำได้ เพิ่มอีกแถว ไม่มีข้อความข้ามไฟล์",
  dup.startsWith(`${ORDER.length + 1} ·`) && !dup.includes("ข้าม"),
  dup.slice(0, 120),
);
await q("[...document.querySelectorAll('[data-qrow]')].at(-1).querySelector('[data-qremove]').click();");
await sleep(200);

// ปุ่มเฟืองกับดรอปดาวน์แปลงเป็นของแถว และปุ่มเปิดแผงกับดรอปดาวน์ตั้งทีเดียวทั้งคิว สูงเท่ากันและขอบบนล่างตรงกัน (BUGS ข้อ 500.8)
const hgt = await q(
  "const r = document.querySelector('[data-qrow] [data-qto]'); const d = r.parentElement.querySelector('.dd'); const a = document.querySelector('[data-qall]'); const e = a.parentElement.querySelector('.dd'); const R = (x) => x.getBoundingClientRect(); return [R(r).height, R(d).height, R(r).top - R(d).top, R(a).height, R(e).height, R(a).top - R(e).top].map(Math.round).join(' ')",
);
const [gh, dh, dt, ah, eh, et] = hgt.split(" ").map(Number);
check("500.8 ปุ่มเฟืองสูงเท่าดรอปดาวน์แปลงเป็นของแถว 34 จุด ขอบบนตรงกัน", gh === dh && dh === 34 && dt === 0, hgt);
check("500.8 ปุ่มเปิดแผงตั้งค่าเสียงสูงเท่าดรอปดาวน์ตั้งทีเดียวทั้งคิว ขอบบนตรงกัน", ah === eh && et === 0, hgt);

/* ---------- 3 ตั้งทีเดียวทั้งคิว ---------- */
await c.click("[data-qall]");
await waitFor("return !!document.querySelector('[data-codec-panel]')", 10000);
const panelHead = await q("return document.querySelector('.dlg h4').innerText");
const lossless = await q(
  "return [...document.querySelectorAll('[data-codec-panel] .seg')][1].innerText.replace(/\\s+/g, ' ')",
);
check(
  "ตั้งทีเดียวทั้งคิว เปิดแผงตั้งค่าเสียงเดียวกับหน้าเสียงและซับ · Lossless มี Monkey's Audio กับ TAK (เฉพาะหน้านี้)",
  panelHead.includes("ตั้งทีเดียวทั้งคิว") && lossless.includes("Monkey's Audio") && lossless.includes("TAK"),
  `${panelHead} · ${lossless}`,
);
await clickText("[data-codec-panel] .seg button", "Opus");
await sleep(300);
await c.click('[data-preset="1"]');
await sleep(300);
await c.click("[data-conv-use]");
await sleep(400);
const afterAll = await q(
  "return [...document.querySelectorAll('[data-qrow]')].filter(r => r.dataset.qstate === 'wait').map(r => r.querySelector('.dd').innerText.trim())",
);
check(
  "เลือก Opus เพลงคุณภาพดี ใช้กับทุกไฟล์ที่ยังไม่เริ่ม",
  afterAll.length === ORDER.length - 1 && afterAll.every((t) => /^Opus.*160 kbps/.test(t)),
  afterAll.join(" · "),
);

// เปิดแผงของแถวที่ตั้งด้วยชุดค่าแบบง่ายซ้ำ ต้องได้แท็บแบบง่ายกับชุดเดิม (เดิมเด้งไปขั้นสูง เพราะเทียบช่อง Bit depth ที่ Opus ไม่มี)
await c.click('[data-qrow="เพลงทดสอบ.mp3"] [data-qto]');
await waitFor("return !!document.querySelector('[data-codec-panel]')", 10000);
const reopen = await q(
  "return document.querySelector('[data-codec-panel]').dataset.tab + ' · ' + document.querySelector('[data-preset=\"1\"]')?.getAttribute('aria-checked')",
);
check("เปิดแผงของแถวที่ตั้ง Opus เพลงคุณภาพดีไว้ซ้ำ ได้แท็บแบบง่าย ชุดเพลงคุณภาพดีถูกเลือก", reopen === "easy · true", reopen);
await clickText(".dlg .acts button", "ยกเลิก");
await sleep(300);

/* ---------- 4 ตั้งทีละไฟล์ ---------- */
const setRow = async (n, pick) => {
  await c.click(`[data-qrow="${n}"] [data-qto]`);
  await waitFor("return !!document.querySelector('[data-codec-panel]')", 10000);
  await pick();
  await sleep(300);
  await c.click("[data-conv-use]");
  await sleep(400);
  return await rowText(n);
};
const pickCodec = async (name, preset) => {
  await clickText("[data-codec-panel] .seg button", name);
  await sleep(300);
  if (preset == null) return;
  // ชุดค่าอยู่แท็บแบบง่าย · แผงจำแท็บที่ใช้ครั้งล่าสุดของชนิดนั้น
  await q(
    "if (!document.querySelector('[data-preset]')) [...document.querySelectorAll('[data-codec-panel] .seg button')].find(b => b.innerText === 'แบบง่าย')?.click(); return 1",
  );
  await sleep(200);
  await c.click(`[data-preset="${preset}"]`);
  await sleep(200);
};
await setRow("ยาว 30 นาที.wav", async () => {
  await pickCodec("Monkey's Audio", 3);
  await clickText("[data-codec-panel] .seg button", "ขั้นสูง");
  await sleep(300);
  await clickText("[data-card=level] .seg button", "Insane");
});
const wavRow = await setRow("เพลงทดสอบ.wav", () => pickCodec("Monkey's Audio", 2));
check(
  "ตั้งไฟล์เดียว WAV เป็น Monkey's Audio High แถวอื่นไม่เปลี่ยน",
  /Monkey's Audio.*High/.test(wavRow) && /Opus.*160/.test(await rowText("เพลงทดสอบ.mp3")),
  wavRow.slice(0, 120),
);
// TAK แตก Takc.exe จากชุดที่แนบมาเอง (8 พ.ย. 2569 · เดิมต้องวางเอง ข้อนี้เคยเช็กว่าปุ่มกดไม่ได้)
await c.click('[data-qrow="เพลงทดสอบ.mp3"] [data-qto]');
await waitFor("return !!document.querySelector('[data-codec-panel]')", 10000);
await pickCodec("TAK");
await waitFor("return (document.querySelector('[data-cmd]')?.innerText ?? '').includes('Takc')", 5000);
const tak = await q(
  "return !!document.querySelector('[data-native-missing]') + ' · ' + document.querySelector('[data-conv-use]').getAttribute('aria-disabled') + ' · ' + document.querySelector('[data-codec-panel]').innerText.includes('Takc 2.3.3') + ' · ' + document.querySelector('[data-cmd]').innerText.replace(/\\s+/g, ' ')",
);
check(
  "เลือก TAK ใช้ได้เลย ไม่มีป้ายหาตัวแปลงไม่เจอ ปุ่มใช้ค่านี้กดได้ ตัวแปลง Takc 2.3.3 · คำสั่งที่จะรันเป็น Takc -e -p2 -ihs",
  tak.startsWith("false · null · true") && tak.includes("Takc -e -p2 -ihs"),
  tak.slice(0, 220),
);
await shot("22-แผงตั้งค่า-TAK.png", ".dlg", 4);
await pickCodec("Monkey's Audio", 1);
const apeCmd = await q("return document.querySelector('[data-cmd]').innerText.replace(/\\s+/g, ' ')");
check(
  "เลือก Monkey's Audio คำสั่งบอกว่า ffmpeg ส่งเสียงให้ MACDll64 ระดับ 2000 (Normal)",
  apeCmd.includes("MACDll64 --level 2000"),
  apeCmd.slice(apeCmd.indexOf("MACDll64"), apeCmd.indexOf("MACDll64") + 40),
);
await clickText(".dlg .acts button", "ยกเลิก");
await sleep(300);
await setRow("เพลงทดสอบ.mp3", () => pickCodec("FLAC", 2));
await setRow("พากย์ไทย 5.1.ac3", () => pickCodec("WavPack", 1));
await setRow("เพลงทดสอบ 96k สำเนา.flac", () => pickCodec("Monkey's Audio", 1));
await setRow("เพลงทดสอบ 96k TAK.flac", () => pickCodec("TAK", 3));
const targets = await q(
  "return Object.fromEntries([...document.querySelectorAll('[data-qrow]')].map(r => [r.dataset.qrow, r.querySelector('.dd').innerText.trim()]))",
);
check(
  "ปลายทางรายแถว Monkey's Audio · Opus · Monkey's Audio · FLAC · WavPack · Monkey's Audio · TAK",
  /Monkey's Audio.*Insane/.test(targets["ยาว 30 นาที.wav"]) &&
    /^Opus.*160/.test(targets["เพลงทดสอบ 96k.flac"]) &&
    /Monkey's Audio.*High/.test(targets["เพลงทดสอบ.wav"]) &&
    /FLAC.*Level 8/.test(targets["เพลงทดสอบ.mp3"]) &&
    /WavPack.*Normal/.test(targets["พากย์ไทย 5.1.ac3"]) &&
    /Monkey's Audio.*Normal/.test(targets["เพลงทดสอบ 96k สำเนา.flac"]) &&
    /TAK.*-p4m/.test(targets["เพลงทดสอบ 96k TAK.flac"]),
  JSON.stringify(targets),
);
await shot("23-คิวแปลงก่อนเริ่ม.png", "[data-convert]", 4);

/* ---------- 5 ที่ว่างไม่พอ ไม่เริ่ม ---------- */
await inv("dev_fake_free", { bytes: 1000000 });
await c.click("[data-qstart]");
await waitFor(`return ${row("ยาว 30 นาที.wav")}?.dataset.qstate === 'fail'`, 20000);
const space = await rowText("ยาว 30 นาที.wav");
await waitFor("return !document.querySelector('[data-qstop]')", 60000);

export {
  mkdirSync,
  writeFileSync,
  copyFileSync,
  rmSync,
  existsSync,
  readdirSync,
  readFileSync,
  createHash,
  execFileSync,
  join,
  resolve,
  connect,
  sleep,
  AV,
  FF,
  TMP,
  DIR,
  BUILT,
  OUT,
  F,
  sha,
  ff,
  ORDER,
  h0,
  hBlock,
  c,
  results,
  check,
  inv,
  q,
  shot,
  waitFor,
  clickText,
  drop,
  row,
  rowText,
  leftovers,
  modes,
  empty,
  names,
  flacRow,
  bad,
  dup,
  hgt,
  gh,
  dh,
  dt,
  ah,
  eh,
  et,
  panelHead,
  lossless,
  afterAll,
  reopen,
  setRow,
  pickCodec,
  wavRow,
  tak,
  apeCmd,
  targets,
  space,
};
