// ตัวตรวจ AUDIT ข้อ 80 กับ 83 ในโปรแกรมจริง ผ่านคำสั่งรวมไฟล์ของหน้าเสียงและซับ
// 80 ขนาดที่คาดของเสียงที่ตั้งแปลง (convBytes ใน src/pages/av/useAvSummary.ts โหลดจากเซิร์ฟเวอร์ทดสอบ) ใกล้ขนาดที่ได้จริง
// 83 ปิดการตรวจไฟล์ใหม่แล้วเลือกเอาไฟล์เดิมออก ไฟล์เดิมย้ายไปโฟลเดอร์ไฟล์เดิม ไม่ลงถังขยะ
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-audit80-83-real.mjs · สำเนาหนังทดสอบใน D:\dev\tmp\ชั้นเทสรวม ลบตอนจบ
import { mkdirSync, rmSync, copyFileSync, statSync, existsSync, readdirSync } from "node:fs";
import { connect } from "./lib/cdp-client.mjs";

const AV = "D:\\movie-shelf\\test-media\\สร้าง\\เสียงซับ",
  D = "D:\\dev\\tmp\\ชั้นเทสรวม";
const c = await connect();
const inv = (cmd, a) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).then((r) => r, (e) => ({ error: String(e) }))`,
  );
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
const MB = (b) => (b / 1048576).toFixed(2) + " MB";
const fresh = () => {
  rmSync(D, { recursive: true, force: true });
  mkdirSync(D, { recursive: true });
  copyFileSync(`${AV}\\ดาวตก (2024).mkv`, `${D}\\ดาวตก (2024).mkv`);
  copyFileSync(`${AV}\\ดาวตก (2024) พากย์ไทย DELAY -120ms.ac3`, `${D}\\พากย์ไทย.ac3`);
  return `${D}\\ดาวตก (2024).mkv`;
};
try {
  // ---------- 80 ----------
  let MOVIE = fresh();
  const m = await inv("merge_inspect", { path: MOVIE });
  const dub = await inv("merge_add_file", { path: `${D}\\พากย์ไทย.ac3`, movieDuration: m.duration });
  const spec = {
    codec: "aac",
    encoder: "ffmpeg",
    channels: null,
    bits: null,
    rate: null,
    gain: 0,
    loudnorm: false,
    speed: null,
    p: { bitrate: 256 },
  };
  const dt = { ...dub.tracks[0], name: "พากย์ไทย", convert: spec };
  const est = await c.evaluate(
    `import("/src/pages/av/useAvSummary.ts").then((mod) => mod.convBytes(${JSON.stringify(dt)}))`,
  );
  const in0 = statSync(MOVIE).size;
  const r1 = await inv("merge_apply", {
    req: {
      movie: MOVIE,
      tracks: [...m.tracks, dt],
      covers: { portrait: "keep", land: "keep" },
      output: "mkv",
      original: "keep",
      checkSource: false,
      checkOutput: true,
      fonts: [],
    },
  });
  const out1 = r1?.output && existsSync(r1.output) ? statSync(r1.output).size : 0;
  const added = out1 - in0;
  console.log(
    `   ขนาดที่คาดของเสียงที่แปลง ${MB(est)} · ไฟล์ใหม่ใหญ่ขึ้นจริง ${MB(added)} (ไฟล์เดิม ${MB(in0)} ไฟล์ใหม่ ${MB(out1)}) ${r1.error ?? ""}`,
  );
  check(
    "AUDIT 80 ขนาดที่คาดของเสียงที่ตั้งแปลงต่างจากขนาดที่เพิ่มจริงไม่เกิน 15%",
    !r1.error && est > 0 && Math.abs(added - est) <= est * 0.15,
    `คาด ${MB(est)} จริง ${MB(added)}`,
  );
  // ---------- 83 ----------
  MOVIE = fresh();
  const m2 = await inv("merge_inspect", { path: MOVIE });
  const dub2 = await inv("merge_add_file", { path: `${D}\\พากย์ไทย.ac3`, movieDuration: m2.duration });
  const r2 = await inv("merge_apply", {
    req: {
      movie: MOVIE,
      tracks: [...m2.tracks, { ...dub2.tracks[0], name: "พากย์ไทย" }],
      covers: { portrait: "keep", land: "keep" },
      output: "mkv",
      original: "trash",
      checkSource: false,
      checkOutput: false,
      fonts: [],
    },
  });
  const to = String(r2?.originalTo ?? "");
  console.log(
    `   ผลรวม ${JSON.stringify({ original: r2?.original, originalTo: r2?.originalTo, verified: r2?.verified, error: r2?.error }).slice(0, 300)}`,
  );
  check(
    "AUDIT 83 ปิดการตรวจไฟล์ใหม่แล้วเลือกเอาไฟล์เดิมออก ไฟล์เดิมไปโฟลเดอร์ไฟล์เดิม ไม่ลงถังขยะ",
    !r2.error && r2.original !== "trash" && /ไฟล์เดิม/.test(to) && existsSync(to),
    to,
  );
} finally {
  try {
    rmSync(D, { recursive: true, force: true });
  } catch (e) {
    console.log("   ลบโฟลเดอร์ทดสอบไม่ได้ " + String(e).slice(0, 80));
  }
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
