// ลองทุกค่าที่หน้าตั้งค่าละเอียดเลือกได้ กับ ffmpeg ตัวที่แนบมาจริง (BUGS ข้อ 1075 1076)
// ffmpeg บางตัวรับค่าที่ไม่รู้จักแล้วแค่เตือน ไม่ล้ม จึงต้องอ่านคำเตือนด้วย · ไม่เปิดหน้าจอ ไม่เขียนไฟล์
// ใช้: node scripts/check-encode-values.mjs [ตัวเข้ารหัส ...] · รันพร้อมกัน 8 งาน
import { spawn } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { LACK, NEED, SIDE } from "./check-encode-values/known.mjs";

const DATA = "src/lib/encode/data",
  FFMPEG = "src-tauri/tools/ffmpeg.exe",
  STUCK = 20_000;
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
/** ขนาดเล็กสุดที่ทุกตัวเข้ารหัสยังใช้เครื่องมือครบ */
const picture = (frames, card) => [
  "-f",
  "lavfi",
  "-i",
  // ตัววิเคราะห์ภาพของ AMD ไม่ยอมเปิดกับภาพเล็กกว่านี้
  `testsrc2=s=${card ? "1280x720" : "320x192"}:r=24`,
  "-frames:v",
  String(frames),
];
const BAD =
  /exceed|No capable|invalid|unknown|unrecogni|unsupported|not (?:supported|found|recogni|allowed|used)|error|fail|ignor|must be|out of range|no such|cannot|disabled/i;

const SPEED = new Set(["preset", "cpu-used", "speed"]);

const PRESET = {
  x264: ["-preset", "ultrafast"],
  x265: ["-preset", "ultrafast"],
  "svt-av1": ["-preset", "12"],
  aom: ["-cpu-used", "8"],
  rav1e: ["-speed", "10"],
  vvenc: ["-preset", "faster"],
};

/** ค่าที่ลองของช่องหนึ่ง ขอบสองด้าน ตัวเลือกทุกตัว และคำพิเศษ */
function values(f) {
  const words = (f.words ?? []).map((w) => w.value);
  if (f.kind === "switch") return [f.on ?? "1", f.off ?? "0"];
  if (f.kind === "choice") return f.choices.map((c) => c.value);
  if (f.kind === "matrix") return [Array(f.size).fill(16).join(",")];
  if (f.kind === "parts")
    return [f.parts.map((p) => p.min ?? 0).join(f.join), f.parts.map((p) => p.max ?? 1).join(f.join), ...words];
  if (f.kind !== "number") return words;
  const low = f.min ?? 1;
  return [...new Set([low, f.max ?? low + (f.step ?? 1)].map(String).concat(words))];
}

/** ค่าแม่ต้องเปิดอยู่ ค่าลูกถึงมีผล */
function mother(f, byName) {
  const p = f.parent && byName.get(f.parent.name);
  if (!p || p.bind) return {};
  const on = values(p).findLast((v) => !f.parent.off.includes(v));
  return on === undefined ? {} : { ...mother(p, byName), [p.name]: on };
}

function commandOf(id, params, items) {
  const { ffmpegEncoder, ffmpegParams } = params;
  return (set) => {
    const joined = [],
      own = [];
    for (const [name, value] of Object.entries(set)) {
      const item = items.get(name);
      if (item.ffmpeg === "ok") joined.push(`${item.ffmpegKey ?? name}=${value.replace(/([\\':])/g, "\\$1")}`);
      else {
        const [option, fixed] = item.ffmpegNote.split(" ");
        if (!fixed) own.push(option, value);
        else if (!["0", "false"].includes(value)) own.push(option, fixed);
      }
    }
    const speed = set.preset || set["cpu-used"] || set.speed ? [] : PRESET[id];
    return ["-c:v", ffmpegEncoder, ...speed, ...own, ...(joined.length ? [ffmpegParams, joined.join(":")] : [])];
  };
}

/** การ์ดจอไม่มีช่องรวม ชื่อค่าคือตัวเลือกของ ffmpeg เลย · Intel กับ AMD รับภาพแบบ nv12 */
const cardCommand = (id) => (set) => [
  ...(id.endsWith("nvenc") ? [] : ["-pix_fmt", "nv12"]),
  "-c:v",
  id,
  ...Object.entries(set).flatMap(([name, value]) => [`-${name}`, value]),
];

function run(args) {
  return new Promise((done) => {
    const child = spawn(FFMPEG, ["-hide_banner", "-nostats", "-v", "warning", ...args, "-f", "null", "-"], {
      windowsHide: true,
    });
    let err = "";
    const timer = setTimeout(() => {
      err += "\nerror ค้างเกิน 20 วินาที";
      child.kill();
    }, STUCK);
    child.stderr.on("data", (b) => (err += b));
    child.on("close", (code) => {
      clearTimeout(timer);
      const lines = err.split(/\r?\n/).filter((l) => BAD.test(l));
      done({ code, why: lines.map((l) => l.replace(/^\[[^\]]*\]\s*/, "").trim()) });
    });
  });
}

const asked = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const ids = readdirSync(`${DATA}/fields`)
  .map((f) => f.replace(".json", ""))
  .filter((id) => (asked.length ? asked.includes(id) : PRESET[id]));
let failed = 0;
for (const id of ids) {
  const started = Date.now(),
    card = !PRESET[id],
    params = card ? null : read(`${DATA}/params/${id}.json`),
    items = new Map(params?.items.filter((i) => !i.sub).map((i) => [i.name, i])),
    { fields } = read(`${DATA}/fields/${id}.json`),
    byName = new Map(fields.map((f) => [f.name, f])),
    command = card ? cardCommand(id) : commandOf(id, params, items);
  // คำเตือนที่ขึ้นแม้ไม่ได้ตั้งอะไร ไม่ใช่ความผิดของค่าไหน
  const usual = new Set((await run([...picture(24, card), ...command({})])).why);
  const jobs = fields
    .filter((f) => f.use === "yes" && !f.bind)
    .flatMap((f) => {
      const need = (NEED[id] ?? NEED[id.split("_")[1]])?.[f.name] ?? {};
      return (need.values ?? values(f)).map((v) => ({
        f,
        v,
        set: { ...mother(f, byName), ...need.with, [f.name]: v },
        args: need.args ?? [],
        frames: need.frames ?? (SPEED.has(f.name) ? 2 : 24),
      }));
    });
  // เครื่องไม่มีการ์ดยี่ห้อนี้ ลองไปก็แดงทุกค่า
  if (card && (await run([...picture(24, card), ...command({})])).code) {
    console.log(`${id} ข้าม เครื่องนี้ใช้ไม่ได้`);
    continue;
  }
  const bad = [],
    lacking = [],
    shaky = [],
    left = [...jobs];
  await Promise.all(
    // การ์ดจอรับงานพร้อมกันได้ไม่กี่งาน · AMD สองงานพร้อมกันแล้วค้างเมื่อเปิด preanalysis ทีละงานผ่านทุกครั้ง
    Array.from({ length: card ? (id.endsWith("amf") ? 1 : 2) : 8 }, async () => {
      for (let job = left.shift(); job; job = left.shift()) {
        // ความเร็วช้าสุดใช้เวลาหลายวินาทีต่อเฟรม สองเฟรมพอรู้ว่ารับไหม
        const args = [...picture(job.frames, card), ...command(job.set), ...job.args];
        let { code, why } = await run(args);
        // ไดรเวอร์การ์ดจอล้มเองเป็นบางครั้งโดยไม่เกี่ยวกับค่า ลองใหม่ครั้งเดียวแล้วบอกไว้ ค่าที่ผิดจริงล้มซ้ำ
        if (card && code && !why.some((l) => LACK.test(l))) {
          ({ code, why } = await run(args));
          if (!code) shaky.push(`${job.f.name}=${job.v}`);
        }
        const news = why.filter((l) => !usual.has(l) && !SIDE.test(l));
        if (card && why.some((l) => LACK.test(l))) lacking.push(`${job.f.name}=${job.v}`);
        else if (code || news.length)
          bad.push(`${job.f.name}=${job.v.slice(0, 30)} ${(news[0] ?? `รหัส ${code}`).slice(0, 170)}`);
      }
    }),
  );
  failed += bad.length;
  if (lacking.length) console.log(`${id} การ์ดในเครื่องนี้ทำไม่ได้ ${lacking.toSorted().join(" ")}`);
  if (shaky.length) console.log(`${id} ล้มรอบแรก ผ่านรอบสอง ${shaky.toSorted().join(" ")}`);
  for (const line of bad.toSorted()) console.log(`✗ ${id} ${line}`);
  console.log(`${id} ลอง ${jobs.length} ค่า ไม่รับ ${bad.length} · ${Math.round((Date.now() - started) / 1000)} วินาที`);
}
if (failed) process.exit(1);
