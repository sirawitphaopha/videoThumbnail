// part-1 · ส่วนหนึ่งของ check-stage4.mjs บรรทัด 1 ถึง 236 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี เครื่องช่วย · โฟลเดอร์ทดสอบ · สำเนาหนังทุกชนิด + คลิปอัดหน้าจอของพี่กัน (MP4 ของจริง) · ① ห่อไฟล์อื่นเป็น MKV ทุกชนิด
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  mkdirSync,
  writeFileSync,
  readdirSync,
  copyFileSync,
  rmSync,
  existsSync,
  readFileSync,
  statSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
import { connect, sleep } from "../lib/cdp-client.mjs";

const ROOT = process.cwd();
const SRC = join(ROOT, "test-media", "สร้าง", "หนัง");
const IMG = join(ROOT, "test-media", "สร้าง", "รูป");
const MINE = join(ROOT, "test-media", "จากพี่กัน");
const T = join(ROOT, "src-tauri", "tools");
const DIR = "D:\\dev\\tmp\\ชั้นโปสเตอร์";
const OUT = "docs/report-2026-11-06/ขั้น4";
mkdirSync(OUT, { recursive: true });
if (!existsSync(SRC)) {
  console.log("ไม่มีไฟล์ทดสอบ รัน node scripts/make-test-media.mjs ก่อน");
  process.exit(1);
}

// ---------- เครื่องช่วย ----------
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const tool = (name, args) => spawnSync(join(T, name + ".exe"), args, { encoding: "utf8", maxBuffer: 64 << 20 });
const probe = (p) =>
  JSON.parse(
    tool("ffprobe", ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", p]).stdout || "{}",
  );
const ident = (p) => JSON.parse(tool("mkvmerge", ["-J", p]).stdout || "{}");
const tracks = (j) =>
  (j.streams ?? [])
    .filter((s) => ["video", "audio", "subtitle"].includes(s.codec_type) && s.disposition?.attached_pic !== 1)
    .map((s) => `${s.codec_type}:${s.codec_name}`);
const dur = (j) => Number(j.format?.duration ?? NaN);
const covers = (p) => (ident(p).attachments ?? []).filter((a) => /^cover\./i.test(a.file_name));
const coverSha = (p, a) => {
  const o = join(DIR, `__cover-${Date.now()}`);
  tool("mkvextract", [p, "attachments", `${a.id}:${o}`]);
  const h = existsSync(o) ? sha(o) : null;
  rmSync(o, { force: true });
  return h;
};
const plays10 = (p) => {
  const r = tool("ffmpeg", ["-v", "error", "-nostdin", "-t", "10", "-i", p, "-f", "null", "-"]);
  return r.status === 0 && !r.stderr.trim();
};
const partials = () => readdirSync(DIR).filter((f) => f.endsWith(".partial"));

const c = await connect();
// ค่าที่วัดในไฟล์นี้คิดจากหน้าต่างเล็กสุด จอ 2K หน้าต่างครอปขยายตามจอ ระยะที่ลากกับเวลาถ่ายภาพต่างไป
await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass: !!pass, detail: String(detail) });
  console.log(`${pass ? "✅" : "❌"} ${name}${detail ? " · " + detail : ""}`);
};
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const invTry = (cmd, args = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)}).then((r) => ({ ok: true, r }), (e) => ({ ok: false, e }))`,
  );
const q = (js) => c.evaluate(`(() => { ${js} })()`);
const shot = async (f, sel, pad = 0) => {
  await c.move(100, 600);
  await sleep(250);
  return c.shot(`${OUT}/${f}`, sel, pad);
};
async function waitScan() {
  await sleep(300);
  for (let i = 0; i < 300; i++) {
    const r = await inv("get_library");
    if (!r.scanning) return r;
    await sleep(200);
  }
  throw new Error("รออ่านโฟลเดอร์เกินเวลา");
}
const GEO = (info) => ({
  rotate: 0,
  flip: false,
  mode: "crop",
  x: info.crop[0],
  y: info.crop[1],
  w: info.crop[2],
  h: info.crop[3],
  pad: "#ffffff",
});
/** เตรียมรูปโปสเตอร์ด้วยคำสั่งตรง (แบบเดียวกับกดใช้รูปนี้) คืนไฟล์ที่จะแนบจริง */
async function choose(img, format = "jpg") {
  const info = await inv("poster_open", { path: join(IMG, img) });
  const r = await inv("poster_render", { req: { geo: GEO(info), format, quality: 90, choose: true, sizes: false } });
  return { info, r, sha: sha(r.preview) };
}
const apply = (path, output = "mkv", extra = {}) =>
  invTry("poster_apply", {
    req: { path, output, checkSource: true, checkOutput: true, original: "keep", drop: [], ...extra },
  });

// ---------- โฟลเดอร์ทดสอบ · สำเนาหนังทุกชนิด + คลิปอัดหน้าจอของพี่กัน (MP4 ของจริง) ----------
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
for (const f of readdirSync(SRC)) if (!f.endsWith(".json")) copyFileSync(join(SRC, f), join(DIR, f));
const real = readdirSync(MINE).find((f) => f.endsWith(".mp4"));
if (real) copyFileSync(join(MINE, real), join(DIR, "อัดหน้าจอของพี่กัน (2026).mp4"));
for (const f of ["poster.jpg", "poster.webp", "wide.jpg"]) copyFileSync(join(IMG, f), join(DIR, f));
const imgBefore = Object.fromEntries(readdirSync(IMG).map((f) => [f, sha(join(IMG, f))]));
await inv("dev_fake_free", { bytes: 0 });
await inv("set_settings", {
  patch: {
    folders: [DIR],
    outputFormat: "mkv",
    originalAfter: "keep",
    checkSourceBefore: true,
    checkOutputAfter: true,
    posterFormat: "jpg",
    jpgQuality: 90,
  },
});
await c.evaluate("location.hash = ''; location.reload()");
await sleep(1200);
await waitScan();

// =====================================================================  ① ห่อไฟล์อื่นเป็น MKV ทุกชนิด
const wrapTypes = readdirSync(DIR).filter((f) => /\.(mp4|m4v|mov|avi|webm|ts|m2ts|mpg|mpeg|vob|flv)$/i.test(f));
const wrapRows = [];
for (const f of wrapTypes) {
  const p = join(DIR, f);
  const before = probe(p),
    h0 = sha(p);
  const pc = await choose("poster.jpg");
  const res = await apply(p);
  const stem = f.replace(/\.[^.]+$/, "");
  const out = join(DIR, stem + ".mkv"),
    kept = join(DIR, "ไฟล์เดิม", f);
  if (!res.ok) {
    wrapRows.push({ f, ok: false, why: res.e?.title + " " + (res.e?.detail ?? []).join(" ") });
    continue;
  }
  const after = probe(out);
  const cv = covers(out);
  // ซับตัวหนังสือของ MP4 (mov_text) mkvmerge เก็บเป็น SRT ตามมาตรฐาน MKV ไม่ใช่การแปลงภาพเสียงใหม่
  const same =
    JSON.stringify(tracks(before).map((t) => t.replace("subtitle:mov_text", "subtitle:subrip"))) ===
    JSON.stringify(tracks(after));
  const d = Math.abs(dur(before) - dur(after));
  const cover =
    cv.length === 1 &&
    cv[0].file_name === "cover.jpg" &&
    cv[0].content_type === "image/jpeg" &&
    coverSha(out, cv[0]) === pc.sha;
  const keptOk = existsSync(kept) && sha(kept) === h0 && !existsSync(p);
  wrapRows.push({
    f,
    ok: same && d <= 0.1 && cover && keptOk && res.r.verified,
    why: `แทร็ก ${same ? "เท่า" : "ไม่เท่า " + tracks(before) + " → " + tracks(after)} · ความยาวต่าง ${d.toFixed(3)} · ปก ${cover} · ไฟล์เดิม ${keptOk}`,
  });
}
for (const r of wrapRows)
  check(
    `ห่อ ${r.f} เป็น MKV · แทร็กชนิดเดิมจำนวนเท่าเดิม ความยาวต่างไม่เกิน 0.1 วินาที ปก cover.jpg ตรงรูปที่ทำ ไฟล์เดิมอยู่ในไฟล์เดิม hash เท่าเดิม`,
    r.ok,
    r.why,
  );
check("ห่อเป็น MKV ครบทุกชนิดแล้วไม่มีไฟล์ชั่วคราว .partial ค้าง", partials().length === 0, partials().join(", ") || "ไม่มี");

// MP4 ที่มีปกฝังอยู่แล้ว (ผู้ช่วยตรวจโค้ดข้อ 3) · mkvmerge ยกปกเดิมมาเป็น cover.jpg เอง ต้องไม่ได้ปกชื่อซ้ำสองอัน
{
  const mk = (name) => {
    const p = join(DIR, name);
    tool("ffmpeg", [
      "-v",
      "error",
      "-y",
      "-i",
      join(SRC, "The Last Orchard (2022).mp4"),
      "-i",
      join(IMG, "cover.jpg"),
      "-map",
      "0",
      "-map",
      "1",
      "-c",
      "copy",
      "-disposition:v:1",
      "attached_pic",
      p,
    ]);
    return p;
  };
  const a = mk("มีปกฝัง ก (2022).mp4");
  const pa = await choose("poster.jpg");
  const ra = await apply(a);
  const ca = ra.ok ? (ident(join(DIR, "มีปกฝัง ก (2022).mkv")).attachments ?? []).map((x) => x.file_name) : [];
  const shaA = ra.ok ? coverSha(join(DIR, "มีปกฝัง ก (2022).mkv"), covers(join(DIR, "มีปกฝัง ก (2022).mkv"))[0]) : null;
  check(
    "ห่อ MP4 ที่มีปกฝังอยู่แล้วด้วยรูปแนวตั้ง · ได้ cover.jpg อันเดียวเป็นรูปใหม่ ตรวจผ่าน · บอกว่าปกเดิมไม่ได้ยกมา",
    ra.ok &&
      ra.r.verified &&
      ca.join(" ") === "cover.jpg" &&
      shaA === pa.sha &&
      ra.r.notes.some((n) => n.includes("ไม่ได้ยกมา")),
    ra.ok ? `ไฟล์แนบ ${ca.join(" ")} · ${ra.r.notes.join(" / ")}` : `${ra.e?.title} ${(ra.e?.detail ?? []).join(" ")}`,
  );
  const b = mk("มีปกฝัง ข (2022).mp4");
  const wi = await inv("poster_open", { path: join(IMG, "wide.jpg") });
  await inv("poster_render", {
    req: {
      geo: { ...GEO(wi), mode: "original", x: 0, y: 0, w: 1, h: 1 },
      format: "jpg",
      quality: 90,
      choose: true,
      sizes: false,
    },
  });
  const rb = await apply(b);
  const cb = rb.ok ? (ident(join(DIR, "มีปกฝัง ข (2022).mkv")).attachments ?? []).map((x) => x.file_name).sort() : [];
  check(
    "ห่อ MP4 ที่มีปกแนวตั้งฝังอยู่ ด้วยรูปแนวนอน · ได้ cover.jpg (ปกเดิม) กับ cover_land.jpg (รูปใหม่) ตรวจผ่าน",
    rb.ok &&
      rb.r.verified &&
      cb.join(" ") === "cover.jpg cover_land.jpg" &&
      rb.r.notes.some((n) => n.includes("ยกมาด้วย")),
    rb.ok ? `ไฟล์แนบ ${cb.join(" ")} · ${rb.r.notes.join(" / ")}` : `${rb.e?.title} ${(rb.e?.detail ?? []).join(" ")}`,
  );
}

export {
  mkdirSync,
  writeFileSync,
  readdirSync,
  copyFileSync,
  rmSync,
  existsSync,
  readFileSync,
  statSync,
  createHash,
  spawn,
  spawnSync,
  join,
  connect,
  sleep,
  ROOT,
  SRC,
  IMG,
  MINE,
  T,
  DIR,
  OUT,
  sha,
  tool,
  probe,
  ident,
  tracks,
  dur,
  covers,
  coverSha,
  plays10,
  partials,
  c,
  results,
  check,
  inv,
  invTry,
  q,
  shot,
  waitScan,
  GEO,
  choose,
  apply,
  real,
  imgBefore,
  wrapTypes,
  wrapRows,
};
