// เสียงที่เริ่มช้ากว่าภาพ แปลงหรือแยกออกจากหนังแล้วต้องบอกดีเลย์ · แต่งเสียงไม่ขึ้นว่าเสียงไม่ตรง · ไฟล์ที่อ่านไม่ได้บอกเหตุจริง ในโปรแกรมจริง (BUGS ข้อ 1526 · รายงานตรวจรอบ 3 ข้อ 26 36 38 ถึง 42)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-late-sound-real.mjs [โฟลเดอร์เก็บภาพ]
// ไฟล์ทดสอบทำเองในโฟลเดอร์ชั่วคราว จบแล้วลบ ไม่เพิ่มหนังเข้าคลัง ไม่ออกเน็ต
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const DIR = "D:\\dev\\tmp\\ชั้นเทสเสียงช้า",
  TOOLS = "src-tauri/tools",
  shots = process.argv[2];
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
const ff = (...args) =>
  execFileSync(join(TOOLS, "ffmpeg.exe"), ["-v", "error", "-y", "-nostdin", ...args], { windowsHide: true });
// เสียงเริ่มที่ 500 ms · ช่วงเตรียมตัวของ AAC 21 ms หน้าเสียงติดไปกับไฟล์ที่แปลงด้วย ดีเลย์ที่ถูกจึงเป็น 479
const film = join(DIR, "เสียงช้า.mp4"),
  aac = join(DIR, "ดิบ.aac"),
  mov = join(DIR, "ต้น.mov"),
  broken = join(DIR, "พัง.mkv");
const picture = ["-f", "lavfi", "-i", "mandelbrot=s=320x180:r=25"],
  sound = ["-f", "lavfi", "-i", "aevalsrc=0.3*sin(660*t)+0.2*sin(1234*t):s=48000"];
ff(...picture, "-itsoffset", "0.5", ...sound, "-t", "4", "-c:v", "libx264", "-c:a", "aac", film);
ff(...sound, "-t", "4", "-c:a", "aac", "-f", "adts", aac);
ff(...picture, ...sound, "-t", "2", "-c:v", "mpeg4", "-c:a", "pcm_s16be", mov);
writeFileSync(broken, "ไม่ใช่ไฟล์หนัง".repeat(99));

const c = await connect();
const inv = (cmd, a = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).catch((e) => ({ error: typeof e === "string" ? e : JSON.stringify(e) }))`,
  );
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ${JSON.stringify(info)}`}`);
};
const convert = (path, more = {}) =>
  inv("convert_one", {
    req: {
      id: `late-${basename(path)}-${Math.random()}`,
      path,
      spec: { codec: "flac", encoder: "native", p: {}, ...more },
      outDir: DIR,
    },
  });
try {
  const late = await convert(film);
  check("แปลงเสียงจากหนัง ชื่อไฟล์บอกดีเลย์", /DELAY 479ms/.test(late.out ?? ""), late);
  check(
    "และบอกในผลว่าเสียงเริ่มช้ากว่าภาพ",
    late.notes?.some((n) => /ช้ากว่าภาพ 479 ms/.test(n)),
    late.notes,
  );

  const polished = await convert(film, { polish: { declip: false, denoise: 2, voice: 0, squeeze: 0 } });
  const said = JSON.stringify(polished);
  check("แปลงพร้อมลดเสียงซ่า ไม่ขึ้นว่าเสียงไม่ตรงต้นฉบับ", !!polished.out && !/ไม่ตรง/.test(said), polished);

  const raw = await convert(aac);
  check("ไฟล์ .aac ดิบแปลงแล้วได้ไฟล์ ไม่ถูกลบทิ้ง", !!raw.out && existsSync(raw.out), raw);

  const folder = join(DIR, "แยก");
  const item = (kind, ext) => ({ kind, nth: 1, ext, lang: null, name: null });
  const took = (path, items) =>
    inv("extract_start", { req: { path, folder, items, policy: items.map(() => "number") } });
  const one = await took(film, [item("audio", "aac")]);
  check("แยกเสียงจาก MP4 ชื่อไฟล์บอกดีเลย์", /DELAY 479ms/.test(one.files?.[0] ?? ""), one);
  const some = await took(mov, [item("video", "mkv"), item("audio", "ac3"), item("audio", "wav")]);
  check(
    "แทร็กหนึ่งทำไม่ได้ แทร็กอื่นยังได้ไฟล์ และเสียงของ QuickTime ลง wav ได้",
    JSON.stringify(some.states) === '["done","failed","done"]',
    some,
  );
  check("ไม่มีไฟล์ชั่วคราวค้าง", !readdirSync(folder).some((f) => /partial/.test(f)), readdirSync(folder));

  await c.evaluate(
    `[...document.querySelectorAll("[data-navbar] button")].find((b) => b.querySelector(".navtxt")?.textContent.trim() === "บิตเรต").click()`,
  );
  // หน้านี้มีสองแบบ เปิดในแบบที่เลือกไว้ ไม่สลับของผู้ใช้
  const opener = `(window.__brnOpen ?? window.__bitrateOpen)`;
  for (let i = 0; i < 40 && !(await c.evaluate(`!!${opener}`)); i++) await sleep(200);
  await c.evaluate(`${opener}(${JSON.stringify(broken)})`);
  let shown = "";
  for (let i = 0; i < 60 && !shown; i++) {
    await sleep(200);
    shown = await c.evaluate(
      `document.querySelector("[data-brnerr]")?.innerText.replace("เปิดไฟล์อื่น", "").trim().replaceAll("\\n", " ") ?? ""`,
    );
  }
  check(
    "หน้าบิตเรตบอกเหตุจริง ไม่บอกว่าไม่มีทั้งวิดีโอและเสียง",
    shown.includes("อ่านไฟล์นี้ไม่ได้ ") && !shown.includes("ไม่มีทั้งวิดีโอ"),
    shown,
  );
  console.log(`   จอขึ้นว่า ${shown}`);
  if (shots) await c.shot(join(shots, "บิตเรตอ่านไม่ได้.png"), "[data-brnerr]", 0);
} catch (e) {
  check("ไปจนจบ", false, String(e));
} finally {
  rmSync(DIR, { recursive: true, force: true });
  c.close?.();
}
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
