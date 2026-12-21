// head · ส่วนหนึ่งของ check-q113.mjs ส่วนก่อนบล็อกใหญ่ บรรทัด 11 ถึง 141 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "../lib/cdp-client.mjs";

// ด่านหน้าต่างหน้าสุด (CLAUDE.md กฎกันหน้าจอเด้งข้อ ②) หน้าต่างชั้นหนังขึ้นมาอยู่หน้าสุดเมื่อไหร่ หยุดทันที ไม่กดต่อ
let gateAt = 0;
const guard = () => {
  if (process.env.NOGATE === "1" || Date.now() - gateAt < 3000) return;
  try {
    execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "scripts/fg-gate.ps1"], {
      stdio: "ignore",
    });
  } catch {
    console.log("หน้าต่าง Medikammer อยู่หน้าสุดของจอ หยุดตรวจ");
    process.exit(2);
  }
  gateAt = Date.now();
};
guard();

const SRC = "D:/movie-shelf/test-media/สร้าง/แก้ซับ/ฉากตัด (2025).mkv";
const AUD = "D:/movie-shelf/test-media/สร้าง/เสียงซับ";
const TMP = "D:/dev/tmp/ชั้นชุด113";
const MOVIE = `${TMP}/ฉากตัด (2025).mkv`.replaceAll("/", "\\");
const LATE = `${TMP}/ภาพเริ่มช้า.mkv`.replaceAll("/", "\\");
const SHOT = "docs/report-2026-11-14/ชุด113";
const FF = "D:/movie-shelf/src-tauri/tools/ffmpeg.exe";
const FP = "D:/movie-shelf/src-tauri/tools/ffprobe.exe";
rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });
mkdirSync(SHOT, { recursive: true });
copyFileSync(SRC, MOVIE);
copyFileSync(`${AUD}/เพลงทดสอบ 96k.flac`, `${TMP}/เพลง 96k.flac`);
copyFileSync(`${AUD}/เพลงทดสอบ.mp3`, `${TMP}/เพลง.mp3`);
// หนังที่ภาพเริ่มช้ากว่าเสียง 0.3 วินาที มีซับหนึ่งแทร็ก (BUGS ข้อ 115)
execFileSync(
  FF,
  [
    "-v",
    "error",
    "-itsoffset",
    "0.3",
    "-f",
    "lavfi",
    "-i",
    "color=c=navy:s=320x180:r=25:d=4",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=700:sample_rate=48000:duration=4",
    "-f",
    "srt",
    "-i",
    "-",
    "-map",
    "0:v",
    "-map",
    "1:a",
    "-map",
    "2:s",
    "-c:v",
    "libx264",
    "-c:a",
    "aac",
    "-c:s",
    "srt",
    LATE,
  ],
  { input: "1\r\n00:00:00,500 --> 00:00:02,000\r\nทดสอบ\r\n" },
);

const c = await connect();
// ทุกคำสั่งที่กดหรือพิมพ์ผ่านด่านก่อน รวมคำสั่งเมาส์และแป้นที่ส่งตรงผ่าน send
for (const k of ["click", "drag", "key", "type", "move", "hover"]) {
  const f = c[k];
  c[k] = (...a) => {
    guard();
    return f(...a);
  };
}
{
  const send = c.send;
  c.send = (m, p) => {
    if (String(m).startsWith("Input.")) guard();
    return send(m, p);
  };
}
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const results = [];
const check = (name, ok, note = "") => {
  results.push(!!ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`);
};
const waitFor = async (js, ms = 10000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await q(js)) return true;
    await sleep(120);
  }
  return false;
};
const size = async (w, h) => {
  await c.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await sleep(500);
};
const S = "window.__subEdit";
const nav = (label) =>
  q(
    `[...document.querySelectorAll('.side .nav')].find((b) => b.getAttribute('aria-label')?.startsWith(${JSON.stringify(label)}) || b.innerText.trim().startsWith(${JSON.stringify(label)}))?.click(); return 1;`,
  );
const esc = async () => {
  await c.key("Escape");
  await sleep(250);
};
/** กดปุ่มในแถบปุ่มย่อ · ถ้าไม่พอที่อยู่ในเมนูปุ่มอื่น เปิดเมนูแล้วกด */
const tb = async (id) => {
  if (await q(`return !!document.querySelector('[data-tb="${id}"]')`)) {
    await c.click(`[data-tb="${id}"]`);
    return "bar";
  }
  await c.click("[data-tb-more]");
  await sleep(250);
  await c.click(`[data-tbm="${id}"]`);
  return "more";
};
const doc = () => q(`return JSON.stringify(${S}.get().doc)`);

const keep = await q(
  "try { return [localStorage.getItem('se-vzoom'), localStorage.getItem('se-vauto')]; } catch { return [null, null]; }",
);
await size(1280, 800);

export {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  execFileSync,
  connect,
  sleep,
  gateAt,
  guard,
  SRC,
  AUD,
  TMP,
  MOVIE,
  LATE,
  SHOT,
  FF,
  FP,
  c,
  q,
  results,
  check,
  waitFor,
  size,
  S,
  nav,
  esc,
  tb,
  doc,
  keep,
};
