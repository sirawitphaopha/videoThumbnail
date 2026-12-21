// ตัวตรวจบันทึกรูปของหน้าเทียบสองไฟล์ในโปรแกรมจริง หลังเปลี่ยนทางบันทึก (BUGS ข้อ 174.12)
// หัวรูปส่งแยกเป็นผ้าใบเล็ก ฝั่ง Rust ต่อไว้บนสุด · รูปที่ได้ต้องมีแถบหัวรูปสีขาวพร้อมแถบสีของแต่ละไฟล์ แล้วตามด้วยกราฟ สูงเท่าหัวบวกกราฟ
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-graphsave-cmp-real.mjs
// เพลงทดสอบสองไฟล์ เปิดหน้ากราฟผ่านรายการเปิดล่าสุด เทียบผ่าน window.__cmpPick ไม่เปิดกล่องเลือกไฟล์ บันทึกลง D:\dev\tmp\ชั้นเทสบันทึกเทียบ คืนค่าตั้งแล้วลบโฟลเดอร์ตอนจบ
import { mkdirSync, rmSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const T = "D:/movie-shelf/src-tauri/tools",
  AV = "D:\\movie-shelf\\test-media\\สร้าง\\เสียงซับ",
  OUT = "D:\\dev\\tmp\\ชั้นเทสบันทึกเทียบ";
const A = `${AV}\\เพลงทดสอบ.wav`,
  B = `${AV}\\ดาวตก (2024) พากย์ไทย DELAY -120ms.ac3`;
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const inv = (cmd, a = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)})`);
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) {
    pass++;
    console.log("✅ " + name + (info ? "  ·  " + info : ""));
  } else {
    fail++;
    console.log("❌ " + name + (info ? "  →  " + info : ""));
  }
};
const waitFor = async (f, ms = 20000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await ev(f).catch(() => false)) return true;
    await sleep(200);
  }
  return false;
};
const gi0 = (await inv("get_settings")).settings.graphImg;
const recent0 = await c.evaluate(`localStorage.getItem("graph-recent")`);
try {
  await inv("set_settings", {
    patch: {
      graphImg: {
        ...gi0,
        width: 1920,
        format: "png",
        bits: 8,
        title: true,
        transparent: false,
        ask: false,
        dirMode: "folder",
        dir: OUT,
      },
    },
  });
  await c.evaluate(
    `localStorage.setItem("graph-recent", ${JSON.stringify(JSON.stringify([{ path: A, name: "เพลงทดสอบ.wav", size: 1, duration: 10, audioOnly: true, layout: "2.0", at: Date.now() }]))}); location.reload(); true`,
  );
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  await ev(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "กราฟเสียง")
      ?.click(),
  );
  await sleep(600);
  if (!(await ev(() => !!document.querySelector("[data-graphrecent]")))) await c.click("[data-graphhome]");
  await waitFor(() => !!document.querySelector("[data-graphrecentpick]"), 10000);
  await c.click('[data-graphrecentpick="เพลงทดสอบ.wav"]');
  await waitFor(
    () => !!document.querySelector("[data-graphcompare]") && !!document.querySelector("[data-plot]"),
    60000,
  );
  await ev((b) => {
    window.__cmpPick = b;
  }, B);
  await c.click("[data-graphcompare]");
  const cmp = await waitFor(
    () =>
      document.querySelectorAll("[data-cmpfile]").length === 2 &&
      !!document.querySelector("[data-graphsave]") &&
      document.querySelector("[data-graphsave]").getAttribute("aria-disabled") !== "true",
    60000,
  );
  check("เปิดหน้าเทียบสองไฟล์จนพร้อมบันทึก", cmp);
  await sleep(1500);
  await c.click("[data-graphsave]");
  for (let i = 0; i < 100 && readdirSync(OUT).length === 0; i++) await sleep(300);
  await sleep(800);
  const f = readdirSync(OUT)[0];
  const toast = await ev(() =>
    [...document.querySelectorAll(".toast")].map(
      (t) => t.className + "|" + t.innerText.replace(/\s+/g, " ").slice(0, 120),
    ),
  );
  check(
    "บันทึกรูปหน้าเทียบได้ไฟล์ และแถบแจ้งผลเป็นสีเขียว",
    !!f && toast.some((t) => /toast ok/.test(t)),
    JSON.stringify({ f, toast }),
  );
  if (f) {
    const p = `${OUT}\\${f}`;
    const [w, h] = execFileSync(`${T}/ffprobe.exe`, [
      "-v",
      "error",
      "-show_entries",
      "stream=width,height",
      "-of",
      "csv=p=0",
      p,
    ])
      .toString()
      .trim()
      .split(",")
      .map(Number);
    // แถวบนสุดของหัวรูปเป็นสีขาวล้วน และในแถบหัวรูปมีจุดสีของแถบไฟล์ที่ไม่ใช่ขาว (ชื่อไฟล์กับแถบสี)
    const band = Math.round(50 * Math.max(1, w / 1000));
    const top = execFileSync(`${T}/ffmpeg.exe`, [
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      p,
      "-vf",
      `crop=${w}:2:0:0`,
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      "-",
    ]);
    const head = execFileSync(`${T}/ffmpeg.exe`, [
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      p,
      "-vf",
      `crop=${w}:${band}:0:0`,
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      "-",
    ]);
    let white = true;
    for (const v of top)
      if (v !== 255) {
        white = false;
        break;
      }
    let ink = 0;
    for (let i = 0; i < head.length; i += 3) if (head[i] < 200 || head[i + 1] < 200 || head[i + 2] < 200) ink++;
    console.log(`   รูป ${w} × ${h} แถบหัวรูปสูง ${band} จุด แถวบนสุดขาวล้วน ${white} จุดตัวหนังสือกับแถบสีในหัวรูป ${ink}`);
    check(
      "รูปหน้าเทียบกว้างตามที่ตั้ง 1920 จุด หัวรูปต่อไว้บนสุด แถวบนสุดขาว และมีชื่อไฟล์กับแถบสีในแถบหัวรูป",
      w === 1920 && h > band && white && ink > 500,
      JSON.stringify({ w, h, band, ink }),
    );
    await c.evaluate("1");
    execFileSync(`${T}/ffmpeg.exe`, [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      p,
      "-vf",
      `crop=${w}:${Math.min(h, band * 3)}:0:0`,
      "docs/report-2026-11-30/174.12-หัวรูปหน้าเทียบ.png",
    ]);
  }
} finally {
  await ev(() => {
    delete window.__cmpPick;
  });
  await inv("set_settings", { patch: { graphImg: gi0 } });
  await c.evaluate(
    `${recent0 == null ? `localStorage.removeItem("graph-recent")` : `localStorage.setItem("graph-recent", ${JSON.stringify(recent0)})`}; location.reload(); true`,
  );
  await sleep(1500);
  rmSync(OUT, { recursive: true, force: true });
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
