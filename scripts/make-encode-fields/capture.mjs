// ค่าที่ x264 กับ x265 ใช้จริงในแต่ละ preset กับ tune (BUGS ข้อ 1075) · รันตัวจริงแล้วอ่านข้อความที่มันฝังไว้ในไฟล์ ไม่ใช่จำมา
// ใช้: node scripts/make-encode-fields/capture.mjs เขียน docs/research/encode/data/defaults.json · รันใหม่เมื่ออัปเดต ffmpeg ที่แนบ
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const FFMPEG = "src-tauri/tools/ffmpeg.exe",
  OUT = "docs/research/encode/data/defaults.json";
const SPEEDS = "ultrafast superfast veryfast faster fast medium slow slower veryslow placebo".split(" ");
const RUNS = {
  x264: {
    lib: "libx264",
    raw: "h264",
    tunes: ["film", "animation", "grain", "stillimage", "psnr", "ssim", "fastdecode", "zerolatency"],
  },
  x265: { lib: "libx265", raw: "hevc", tunes: ["psnr", "ssim", "grain", "zerolatency", "fastdecode", "animation"] },
};
// ภาพ 1080p 10 บิต · x265 เลือกขนาดบล็อกกับจำนวนท่อนตามขนาดภาพ จึงต้องใช้ขนาดที่คนใช้จริง
const PICTURE = ["-f", "lavfi", "-i", "testsrc2=s=1920x1080:r=24:d=0.17", "-pix_fmt", "yuv420p10le"];

function run(args) {
  return new Promise((done, fail) => {
    const child = spawn(FFMPEG, args, { windowsHide: true }),
      out = [];
    let err = "";
    child.stdout.on("data", (b) => out.push(b));
    child.stderr.on("data", (b) => (err += b));
    child.on("error", fail);
    child.on("close", (code) => (code ? fail(new Error(`${args.join(" ")}\n${err}`)) : done(Buffer.concat(out))));
  });
}

/** ข้อความหลังคำว่า options: จนจบก้อน · ตัวเลขเธรดขึ้นกับเครื่อง จึงไม่เก็บ */
function embedded(bytes) {
  const from = bytes.indexOf("options: ");
  if (from < 0) throw new Error("ไม่เจอค่าที่ฝังไว้ในไฟล์");
  const text = bytes.subarray(from + 9, bytes.indexOf(0, from)).toString("latin1");
  return text.replace(/[^\x20-\x7e].*$/s, "").trim();
}

async function pool(jobs, size) {
  const left = [...jobs];
  await Promise.all(
    Array.from({ length: size }, async () => {
      for (let job = left.shift(); job; job = left.shift()) await job();
    }),
  );
}

const result = {};
const jobs = Object.entries(RUNS).flatMap(([id, { lib, raw, tunes }]) => {
  result[id] = {};
  return SPEEDS.flatMap((speed) =>
    ["", ...tunes].map((tune) => async () => {
      const pick = tune ? ["-tune", tune] : [];
      const bytes = await run(["-v", "error", ...PICTURE, "-c:v", lib, "-preset", speed, ...pick, "-f", raw, "-"]);
      result[id][tune ? `${speed}/${tune}` : speed] = embedded(bytes);
    }),
  );
});
await pool(jobs, 4);
for (const id of Object.keys(result))
  result[id] = Object.fromEntries(Object.entries(result[id]).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(OUT, `${JSON.stringify(result, null, 1)}\n`);
console.log(
  Object.entries(result)
    .map(([id, r]) => `${id} ${Object.keys(r).length} แบบ`)
    .join(" · "),
);
