// part-1 · ส่วนหนึ่งของ head.mjs บรรทัด 1 ถึง 326 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { mkdirSync, rmSync, readdirSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "../../lib/cdp-client.mjs";

const SRC = join("test-media", "สร้าง", "หนัง");
const TMP = "D:\\dev\\tmp";
for (const d of readdirSync(TMP))
  if (d.startsWith("ชั้นกราฟเสียง") || d.startsWith("ไฟล์เสียงกราฟ")) rmSync(join(TMP, d), { recursive: true, force: true });
const stamp = Date.now();
const DIR = join(TMP, `ชั้นกราฟเสียง-${stamp}`);
const AUD = join(TMP, `ไฟล์เสียงกราฟ-${stamp}`);
const BUILT = process.argv.includes("--built");
const OUT = BUILT ? "docs/report-2026-11-07/กราฟเสียง-ตัวจริง" : "docs/report-2026-11-07/กราฟเสียง-ในโปรแกรม";
const FF = resolve("src-tauri", "tools", "ffmpeg.exe");
mkdirSync(OUT, { recursive: true });
mkdirSync(DIR, { recursive: true });
mkdirSync(AUD, { recursive: true });
for (const f of ["ดาวเหนือ (2023).mkv", "เสียกลางเรื่อง (2022).mkv"]) copyFileSync(join(SRC, f), join(DIR, f));

/* ---------- ไฟล์เสียงทดสอบ ---------- */
const A = (n) => join(AUD, n);
const ff = (args) => execFileSync(FF, ["-hide_banner", "-loglevel", "error", "-y", ...args]);
console.log("สร้างไฟล์เสียงทดสอบ");
// 7.1 แต่ละช่องคนละความถี่ ดังไม่เท่ากัน · ลำดับช่อง FL FR FC LFE BL BR SL SR
ff([
  "-f",
  "lavfi",
  "-i",
  "aevalsrc=0.5*sin(2*PI*220*t)|0.5*sin(2*PI*330*t)|0.4*sin(2*PI*440*t)|0.6*sin(2*PI*55*t)|0.12*sin(2*PI*660*t)|0.12*sin(2*PI*770*t)|0.3*sin(2*PI*880*t)*(0.5+0.5*sin(2*PI*0.25*t))|0.3*sin(2*PI*990*t):c=7.1:s=48000:d=20",
  "-c:a",
  "flac",
  A("ทดสอบลำโพง 7.1.flac"),
]);
// FLAC 96 kHz 24 บิต เสียงถึงเกือบ 48 kHz
ff([
  "-f",
  "lavfi",
  "-i",
  "anoisesrc=color=pink:sample_rate=96000:amplitude=0.25:duration=12",
  "-ac",
  "2",
  "-sample_fmt",
  "s32",
  "-c:a",
  "flac",
  A("เพลง 96k 24-bit.flac"),
]);
// FLAC ที่แปลงมาจาก MP3 128k · ตัวเข้ารหัส MP3 ตัดความถี่สูงทิ้ง
ff([
  "-f",
  "lavfi",
  "-i",
  "anoisesrc=color=pink:sample_rate=44100:amplitude=0.25:duration=12",
  "-ac",
  "2",
  "-c:a",
  "libmp3lame",
  "-b:a",
  "128k",
  A("_ต้นทาง.mp3"),
]);
ff(["-i", A("_ต้นทาง.mp3"), "-c:a", "flac", A("FLAC แปลงจาก MP3.flac")]);
// AUDIT 12 พ.ย. 2569 ข้อ 2 · ไฟล์ไม่บีบอัดชนิดอื่นที่แปลงจาก MP3 · ตัวเข้ารหัส WavPack รับขนาดก้อนของ MP3 ไม่ได้ ผ่าน WAV ก่อน
ff(["-i", A("_ต้นทาง.mp3"), "-c:a", "pcm_s16le", A("_กลาง.wav")]);
ff(["-i", A("_กลาง.wav"), "-c:a", "wavpack", A("WavPack แปลงจาก MP3.wv")]);
ff(["-i", A("_กลาง.wav"), "-c:a", "tta", A("TTA แปลงจาก MP3.tta")]);
// MP3 320 kb/s ตัดเสียงสูงเป็นเส้นตรงราว 20 kHz สูงกว่าเกณฑ์ ต้องไม่ขึ้นเตือน และต้องไม่บอกว่าไม่มีร่องรอย
ff([
  "-f",
  "lavfi",
  "-i",
  "anoisesrc=color=white:sample_rate=44100:amplitude=0.25:duration=12",
  "-ac",
  "2",
  "-c:a",
  "libmp3lame",
  "-b:a",
  "320k",
  A("_ต้นทาง320.mp3"),
]);
ff(["-i", A("_ต้นทาง320.mp3"), "-c:a", "pcm_s16le", A("_กลาง320.wav")]);
ff(["-i", A("_กลาง320.wav"), "-c:a", "wavpack", A("WavPack แปลงจาก MP3 320.wv")]);
for (const f of ["_ต้นทาง.mp3", "_กลาง.wav", "_ต้นทาง320.mp3", "_กลาง320.wav"]) rmSync(A(f));
// อัดใกล้ปลั๊ก เสียงฮัม 50 Hz กับเลขคูณ 100 150
ff([
  "-f",
  "lavfi",
  "-i",
  "aevalsrc=0.05*sin(2*PI*50*t)+0.025*sin(2*PI*100*t)+0.015*sin(2*PI*150*t)+0.004*(random(0)*2-1):s=48000:d=15",
  "-c:a",
  "pcm_s16le",
  A("อัดใกล้ปลั๊ก มีเสียงฮัม.wav"),
]);
// MP3 เสียงเดียว
ff([
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=440:sample_rate=44100:duration=10",
  "-af",
  "volume=0.5,tremolo=f=2:d=0.7",
  "-c:a",
  "libmp3lame",
  "-b:a",
  "96k",
  A("เสียงเดียว.mp3"),
]);
// วิดีโอไม่มีแทร็กเสียง (แบบวิดีโออัดหน้าจอบางแบบ)
ff([
  "-f",
  "lavfi",
  "-i",
  "testsrc2=size=320x240:rate=25:duration=3",
  "-c:v",
  "libx264",
  "-pix_fmt",
  "yuv420p",
  "-an",
  A("อัดหน้าจอไม่มีเสียง.mp4"),
]);
// 5.1 AC-3 ยาว 20 นาที ไว้เทสปุ่มหยุดกับจับเวลาอ่านทั้งเรื่อง
ff([
  "-f",
  "lavfi",
  "-i",
  "anoisesrc=color=pink:sample_rate=48000:amplitude=0.2:duration=1200",
  "-ac",
  "6",
  "-c:a",
  "ac3",
  "-b:a",
  "448k",
  A("ยาว 20 นาที 5.1.ac3"),
]);

/* ---------- ตัวช่วย ---------- */
const c = await connect();
const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass: !!pass, detail: String(detail) });
  console.log(`${pass ? "✅" : "❌"} ${name}${detail ? " · " + detail : ""}`);
};
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const q = (js) => c.evaluate(`(() => { ${js} })()`);
// ตัดตัวเชื่อมคำ (U+2060 ที่ผูกวลีไม่ให้ตัดบรรทัดกลางวลี) ออกก่อนเทียบข้อความ
const text = (sel) =>
  q(
    `return document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/\\u2060/g, '').replace(/\\s+/g, ' ') ?? ''`,
  );
const count = (sel) => q(`return document.querySelectorAll(${JSON.stringify(sel)}).length`);
// ผลตรวจหน้าความถี่ บนจอเขียนสั้น ข้อความเต็มอยู่ในปุ่ม ⓘ กับ data-full ของกล่อง (พี่กันสั่ง 13 พ.ย. 2569 "ก็เขียนคำย่อ เเล้วให้กดอ่านเพิ่มเติมเองสิ")
const vtext = () =>
  q("return (document.querySelector('[data-spekverdict]')?.dataset.full ?? '').replace(/\\s+/g, ' ')");
const shot = async (f, sel) => {
  await c.evaluate("document.querySelectorAll('.toast .x').forEach(b => b.click())");
  await c.move(500, 12);
  await sleep(300);
  return c.shot(`${OUT}/${f}`, sel, 0);
};
/** ถ่ายภาพโดยไม่เลื่อนเมาส์ออก ใช้กับภาพที่ต้องเห็นเส้นชี้ตรงที่ชี้อยู่ */
const shotHere = async (f, sel) => {
  await c.evaluate("document.querySelectorAll('.toast .x').forEach(b => b.click())");
  await sleep(300);
  return c.shot(`${OUT}/${f}`, sel, 0);
};
const waitFor = async (js, ms = 30000) => {
  for (let t = 0; t < ms; t += 150) {
    if (await q(js)) return true;
    await sleep(150);
  }
  return false;
};
const clickText = (sel, t) =>
  c.evaluate(
    `[...document.querySelectorAll(${JSON.stringify(sel)})].find(b => b.innerText.includes(${JSON.stringify(t)}))?.click()`,
  );
const closeToasts = () => c.evaluate("document.querySelectorAll('.toast .x').forEach(b => b.click())");
const plotReady = () =>
  waitFor("return !!document.querySelector('[data-plot]') && !document.querySelector('[data-graphloading]')", 120000);
const view = async (v) => {
  await c.click(`[data-view="${v}"]`);
  await sleep(400);
};
/** สัดส่วนจุดภาพที่ไม่ใช่สีพื้น (เทียบจุดมุมซ้ายบน) · 0 = ว่างเปล่า */
const inked = (sel) =>
  q(`const cv = document.querySelector(${JSON.stringify(sel)}); if (!cv || !cv.width) return -1;
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0, m = 0;
  for (let i = 0; i < d.length; i += 4 * 7) { m++; if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 30) n++; }
  return Math.round(n / m * 1000) / 1000;`);
/** ลากไฟล์มาวาง · ส่งเหตุการณ์เดียวกับที่ Windows ส่งตอนปล่อยไฟล์ลงหน้าต่าง */
const drop = (p) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke('plugin:event|emit_to', { target: { kind: 'Webview', label: 'main' }, event: 'tauri://drag-drop', payload: { paths: [${JSON.stringify(p)}], position: { x: 700, y: 400 } } })`,
  );
const openDrop = async (p, name) => {
  await drop(p);
  return waitFor(
    `return (document.querySelector('.fchip .nm')?.innerText ?? '').startsWith(${JSON.stringify(name)})`,
    10000,
  );
};
const hoverMid = async (sel, fx = 0.5, fy = 0.5) => {
  const b = await c.box(sel);
  await c.move(b.left + b.w * fx, b.top + b.h * fy);
  await sleep(300);
};

/* ---------- เตรียม ---------- */
await inv("set_settings", {
  patch: {
    folders: [DIR],
    playerPath: "",
    recheckReminderDays: 30,
    defaultCheck: "quick",
    quickCheckOnStart: false,
    viewMode: "grid",
    coverSize: "m",
    coverOrient: "tall",
  },
});
// ล้างผลกราฟที่เก็บไว้ในเครื่องจากรอบก่อน ไฟล์ที่คัดลอกมาเวลาแก้ไฟล์เท่าเดิม จะขึ้นทันทีโดยไม่ได้อ่านจริง (คิว 8)
await inv("graph_cache_clear");
await q("localStorage.removeItem('graph-recent'); return 1"); // รายการเปิดล่าสุดของรอบก่อน (คิว 7)
if (BUILT) {
  await c.send("Page.enable");
  await c.send("Page.addScriptToEvaluateOnNewDocument", {
    source:
      "window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push({ dir: e.violatedDirective, uri: e.blockedURI, sample: e.sample }));",
  });
}
await c.evaluate("localStorage.removeItem('graph-prefs'); location.hash = ''; location.reload()");
await sleep(2500);
if (BUILT) {
  const origin = await q("return location.origin");
  check("ตัวโปรแกรมที่สร้างจริง หน้าโหลดจากตัวโปรแกรม ไม่ใช่ dev server", origin === "http://tauri.localhost", origin);
}
await waitFor("return document.querySelectorAll('.book').length >= 2", 60000);
// ตรวจละเอียดเรื่องที่ทำเสียไว้ ให้มีผลตรวจที่เสียทั้งภาพและเสียงไว้เทสปุ่มดูกราฟเสียงช่วงนี้ กับแถบแดงบนกราฟ
const lib0 = await inv("get_library");
const broken = lib0.movies.find((m) => m.name === "เสียกลางเรื่อง (2022)");
await inv("check_start", { ids: [broken.id], mode: "full" });
for (let t = 0; t < 120; t++) {
  const l = await inv("get_library");
  if (l.movies.find((m) => m.id === broken.id)?.check?.mode === "full") break;
  await sleep(500);
}
await sleep(500);

/* ---------- 1 เมนูซ้าย และหน้าตอนยังไม่เลือกไฟล์ ---------- */
const navs = await q(
  "return [...document.querySelectorAll('button.nav:not(.navtoggle) .navtxt')].map(b => b.innerText.trim())",
);
check("เมนูซ้ายมี กราฟเสียง ต่อจาก ตรวจไฟล์", navs.indexOf("กราฟเสียง") === navs.indexOf("ตรวจไฟล์") + 1, navs.join(" · "));
await clickText("button.nav", "กราฟเสียง");
await waitFor("return !!document.querySelector('[data-graphdrop]')", 5000);
const picks = await q("return [...document.querySelectorAll('[data-graphpick]')].map(b => b.dataset.graphpick)");
check(
  "ยังไม่เลือกไฟล์ ขึ้นช่องลากไฟล์มาวาง ปุ่มเลือกไฟล์ และรายชื่อเรื่องบนชั้นให้กดเลือก",
  (await text("[data-graphdrop]")).includes("ลากไฟล์หนังหรือไฟล์เสียงมาวาง") && picks.length > 0,
  picks.join(" · "),
);
await shot("01-ยังไม่เลือกไฟล์.png");

/* ---------- 2 หนังบนชั้น สองแทร็ก ---------- */
const t0 = Date.now();
// รายชื่อให้กดมีหกเรื่องแรกของชั้น เครื่องที่มีคลังหนังผู้ใหญ่เรื่องทดสอบไม่ติดหกเรื่องแรก เปิดจากปุ่มกราฟบนชั้นวางแทน
if (await q("return !!document.querySelector('[data-graphpick=\"ดาวเหนือ (2023)\"]')"))
  await c.click('[data-graphpick="ดาวเหนือ (2023)"]');
else {
  await clickText("button.nav", "ชั้นวางหนัง");
  await c.book("ดาวเหนือ (2023)");
  await sleep(400);
  await c.click("[data-shelfgraph]");
}
const sawLoading = await waitFor(
  "return !!document.querySelector('[data-graphloading]') || !!document.querySelector('[data-plot]')",
  5000,
);
if (await count("[data-graphloading]")) await shot("02-กำลังอ่านเสียง.png");
await plotReady();
check(
  "เลือกเรื่องจากชั้น ขึ้นโครงจางระหว่างอ่าน แล้ววาดกราฟ",
  sawLoading && (await count("[data-lane]")) >= 1,
  `${Date.now() - t0} ms`,
);
const info2 = await text("[data-graphinfo]");
check(
  "การ์ดข้อมูลเสียงเป็นภาษาอังกฤษ (channel kHz) · แทร็กแรกของเรื่องนี้เสียงเดียว",
  /1 channel\b/.test(info2) && /kHz/.test(info2),
  info2,
);
// เลือกแทร็ก 5.1
await c.click("[data-graphtrack] button");
await sleep(200);
const trackOpts = await q("return [...document.querySelectorAll('[role=option]')].map(o => o.innerText.trim())");
await clickText("[role=option]", "5.1");
await waitFor(
  "return document.querySelectorAll('[data-lane]').length === 6 && !document.querySelector('[data-graphloading]')",
  60000,
);
const lanes51 = await q("return [...document.querySelectorAll('[data-lane]')].map(l => l.dataset.lane)");
check(
  "ดรอปดาวน์แทร็กเสียง เลือกแทร็ก 5.1 แล้วขึ้นแถบ 6 ช่อง ตามลำดับ FL FR FC LFE SL SR",
  lanes51.join(" ") === "FL FR FC LFE SL SR",
  `${trackOpts.join(" / ")} → ${lanes51.join(" ")}`,
);
// ไฟล์ทดสอบนี้ แทร็ก 5.1 มีเสียงโทนแค่ช่องกลาง ช่องอื่นเงียบทั้งเรื่อง
const ink = await inked("[data-lane='FC'] canvas"),
  inkFL = await inked("[data-lane='FL'] canvas");
const labFL = await text("[data-lane='FL'] .lab");
check(
  "แถบรูปคลื่นวาดจากเสียงจริง ช่องกลางมีเส้น ช่องที่เงียบทั้งเรื่องว่างและบอกว่าเงียบ",
  ink > 0.01 && labFL.includes("เงียบทั้งไฟล์") && (await text("[data-lane='FC'] .lab")).includes("ดังสุด"),
  `ช่องกลาง ${ink} · ซ้ายหน้า ${inkFL} · ${labFL}`,
);
await shot("03-รูปคลื่น-5.1.png");
// 6 แถบสูงเกินหน้าต่าง หน้ากราฟต้องเลื่อนลงจนเห็นแถวปุ่มล่างครบ (เดิมโดนตัดใต้จอ เจอตอนตรวจภาพ)
const scr = await q(
  "const s = document.querySelector('.agb > .plot'); s.scrollTop = s.scrollHeight; return new Promise((r) => setTimeout(() => { const f = document.querySelector('.agfoot').getBoundingClientRect(), b = s.getBoundingClientRect(); r({ over: s.scrollHeight - s.clientHeight, top: s.scrollTop, footBottom: Math.round(f.bottom), boxBottom: Math.round(b.bottom) }); }, 300));",
);
await shotHere("03ข-รูปคลื่น-5.1-เลื่อนลงสุด.png");
await q("document.querySelector('.agb > .plot').scrollTop = 0; return 1");

export {
  mkdirSync,
  rmSync,
  readdirSync,
  copyFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
  join,
  resolve,
  execFileSync,
  connect,
  sleep,
  SRC,
  TMP,
  stamp,
  DIR,
  AUD,
  BUILT,
  OUT,
  FF,
  A,
  ff,
  c,
  results,
  check,
  inv,
  q,
  text,
  count,
  vtext,
  shot,
  shotHere,
  waitFor,
  clickText,
  closeToasts,
  plotReady,
  view,
  inked,
  drop,
  openDrop,
  hoverMid,
  lib0,
  broken,
  navs,
  picks,
  t0,
  sawLoading,
  info2,
  trackOpts,
  lanes51,
  ink,
  inkFL,
  labFL,
  scr,
};
