// ตัวตรวจ AUDIT ข้อ 16 ในโปรแกรมจริง แปลงเป็น AAC ด้วย ffmpeg การ์ดบิตเรตมีผล ไฟล์ที่ได้บิตเรตตามที่ตั้ง
// ใช้: เปิดโปรแกรมก่อน แล้ว node scripts/check-audit16-real.mjs · fdkaac ไม่ได้แนบมากับโปรแกรม เทสไม่ได้
// แปลงเพลงทดสอบ test-media\สร้าง\เสียงซับ\เพลงทดสอบ.wav ลงโฟลเดอร์ทดสอบ แล้วลบตอนจบ
import { mkdirSync, rmSync, copyFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect } from "./lib/cdp-client.mjs";

const D = "D:\\dev\\tmp\\ชั้นเทสAAC",
  FP = "D:/movie-shelf/src-tauri/tools/ffprobe.exe";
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
const kbps = (p) =>
  Math.round(
    Number(
      execFileSync(FP, ["-v", "error", "-show_entries", "format=bit_rate", "-of", "csv=p=0", p]).toString().trim(),
    ) / 1000,
  );
try {
  for (const br of [128, 256]) {
    rmSync(D, { recursive: true, force: true });
    mkdirSync(D, { recursive: true });
    const src = `${D}\\เพลง ${br}.wav`;
    copyFileSync("D:\\movie-shelf\\test-media\\สร้าง\\เสียงซับ\\เพลงทดสอบ.wav", src);
    const r = await inv("convert_one", {
      req: {
        id: `aac-${br}`,
        path: src,
        outDir: null,
        spec: {
          codec: "aac",
          encoder: "ffmpeg",
          channels: null,
          bits: null,
          rate: null,
          gain: 0,
          loudnorm: false,
          speed: null,
          p: { bitrate: br },
        },
      },
    });
    const out =
      r?.out ??
      readdirSync(D)
        .map((f) => `${D}\\${f}`)
        .find((f) => /\.(m4a|aac|mp4)$/i.test(f));
    const k = out && !r.error ? kbps(out) : -1;
    check(
      `AUDIT 16 AAC ของ ffmpeg ตั้งบิตเรต ${br} kbps ไฟล์ที่ได้ราว ${br} kbps`,
      Math.abs(k - br) <= br * 0.12,
      `${k} kbps ${r.error ?? ""} คำสั่ง ${String(r?.cmd ?? "").slice(0, 160)}`,
    );
  }
} finally {
  rmSync(D, { recursive: true, force: true });
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
