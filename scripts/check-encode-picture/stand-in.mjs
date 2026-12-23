// ตัวแทนโปรแกรมจริงไว้ลองตัวตรวจ check-encode-picture-live.mjs โดยไม่ต้องเปิดโปรแกรม (BUGS ข้อ 1074)
// หน้าจอจริงกับคิวของ Rust จำลอง แต่ภาพตัวอย่างกับไฟล์ที่ได้ทำด้วย ffmpeg จริง · 🔴 ผ่านกับตัวแทนแปลว่าตัวตรวจถูก ไม่ได้แปลว่าเครื่องยนต์ของโปรแกรมถูก
// ใช้: node scripts/check-encode-picture/stand-in.mjs [--wrong=crop|frame|film] · รันตัวตรวจให้เอง · wrong ทำไฟล์ผิดหนึ่งแบบ ตัวตรวจต้องแดง
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import "../lib/browsers.mjs";
import { chromium } from "playwright";
import { openMirror } from "../check-encode/mirror.mjs";
import { openEncode } from "../check-encode/sim.mjs";
import { ffmpeg } from "../make-test-media/encode-tools.mjs";

/** ไม่ใช่ 9222 ของโปรแกรมจริง */
const PORT = 9333,
  DATA = join(tmpdir(), `medikammer-stand-in-${process.pid}`),
  wrong = process.argv.find((a) => a.startsWith("--wrong="))?.slice(8);

/** สายตัวกรองย่อ เฉพาะตัวที่ตัวตรวจใช้ */
function chain({ crop, spec }) {
  const { scan, rotate, flip, sharpen, pad } = spec.picture.filters,
    steps = [];
  // detelecine เขียนทับภาพที่ส่งออกไปแล้ว ต้องคัดลอกทันที
  if (scan.startsWith("ivtc"))
    steps.push(
      wrong === "film" ? "fieldmatch=order=tff,decimate" : "detelecine=first_field=top:pattern=23,copy",
      "setpts=N/(24000/1001)/TB",
    );
  if (crop) {
    const left = crop.left + (wrong === "crop" ? 2 : 0);
    steps.push(`crop=iw-${crop.left + crop.right}:ih-${crop.top + crop.bottom}:${left}:${crop.top}`);
  }
  if (rotate === 90) steps.push("transpose=clock");
  if (flip === "h") steps.push("hflip");
  if (sharpen.kind === "cas") steps.push(`cas=${sharpen.level / 5}`);
  if (Object.values(pad).some(Boolean))
    steps.push(`pad=iw+${pad.left + pad.right}:ih+${pad.top + pad.bottom}:${pad.left}:${pad.top}`);
  return [...steps, "format=yuv420p"].join(",");
}
function encode(job, out) {
  const film = job.spec.picture.filters.scan.startsWith("ivtc"),
    lossless = job.spec.video.rate.mode === "lossless";
  ffmpeg(
    ["-i", job.src, "-map", "0:V:0", "-vf", chain(job), ...(film ? ["-fps_mode", "cfr", "-r", "24000/1001"] : [])],
    ["-c:v", "libx264", "-preset", "ultrafast", ...(lossless ? ["-qp", 0] : ["-crf", 24]), out],
  );
}
let made = 0;
function preview(job, at, fps) {
  const base = join(DATA, `ภาพ-${++made}`),
    frame = Math.round(at * fps),
    pick = `select=eq(n\\,${frame + (wrong === "frame" ? 1 : 0)})`,
    shot = (name, filters) => {
      const file = `${base}-${name}.png`,
        graph = [pick, ...filters, "scale=in_color_matrix=bt709:in_range=tv", "format=rgb24"].join(",");
      ffmpeg("-i", job.src, "-map", "0:V:0", "-vf", graph, "-frames:v", 1, file);
      return file;
    },
    before = shot("ก่อน", []),
    after = shot("หลัง", [chain(job)]),
    png = readFileSync(after);
  return { before, after, width: png.readUInt32BE(16), height: png.readUInt32BE(20), frame };
}

/** รันในหน้าเว็บทุกครั้งที่โหลด · ไฟล์ของตัวตรวจได้ข้อมูลของไฟล์เทสตัวเดียวกัน แล้วส่งงานแปลงกับภาพให้ ffmpeg */
function take() {
  const S = window.__enc,
    bridge = window.__TAURI_INTERNALS__;
  if (!S?.fileOf || S.taken) return;
  S.taken = true;
  document.title = "Medikammer";
  const fileOf = S.fileOf,
    SAME = { "ขอบดำ.mkv": "edges", "ฟิล์ม.mkv": "film" };
  S.fileOf = (path) => {
    const name = path.split("\\").pop(),
      key = SAME[name];
    if (key) return { path, o: S.files[key].o, look: S.files[key].look };
    if (name !== "สั้น.mkv") return fileOf(path);
    const { video } = S.readSource(S.files.main.path);
    return {
      path,
      o: {
        duration: 1,
        size: 187_396,
        video: { ...video, frames: 24 },
        audio: [],
        subs: [],
        chapters: 0,
        fonts: 0,
        cover: false,
      },
    };
  };
  const plain = bridge.convertFileSrc;
  bridge.convertFileSrc = (p) => (/ภาพ-\d+-/.test(p) ? `http://asset.localhost/${encodeURIComponent(p)}` : plain(p));
  S.commands.venc_preview = ({ job, at }) => window.__realPreview(job, at, S.readSource(job.src).video.fps);
  const start = S.commands.venc_queue_start;
  // คิวเริ่มทันทีแล้วค้างที่ 40% จน ffmpeg ทำไฟล์เสร็จทุกเรื่อง เหมือนโปรแกรมจริงที่ขึ้นว่ากำลังทำก่อนไฟล์เสร็จ
  S.commands.venc_queue_start = async (a) => {
    const jobs = S.queue.items
      .filter((i) => i.state === "wait" && (!a.ids?.length || a.ids.includes(i.id)))
      .map((i) => [i.job, S.resultOf(i).path]);
    for (const [, path] of jobs) S.disk.delete(path);
    S.hold = 40;
    await start(a);
    void (async () => {
      for (const [job, path] of jobs) await window.__realEncode(job, path);
      S.hold = null;
    })();
  };
}

mkdirSync(DATA, { recursive: true });
const mirror = await openMirror(),
  allowed = `--explicitly-allowed-ports=${new URL(mirror.url).port}`,
  browser = await chromium.launch({ args: [`--remote-debugging-port=${PORT}`, allowed] });
let code = 1;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.exposeFunction("__realEncode", encode);
  await page.exposeFunction("__realPreview", preview);
  await page.route("http://asset.localhost/**", (r) => {
    const file = decodeURIComponent(new URL(r.request().url()).pathname.slice(1));
    return r.fulfill({ contentType: "image/png", body: readFileSync(file) });
  });
  page.on("domcontentloaded", () => void page.evaluate(take).catch(() => {}));
  await openEncode(page, { url: mirror.url, seed: [{ file: "main" }] });
  await page.evaluate(take);
  // ตัวกันข้อมูลจริงเทียบโฟลเดอร์หนังในไฟล์นี้กับที่โปรแกรมบอก ไม่ตรงไม่เริ่ม
  const { settings } = await page.evaluate(() => window.__TAURI_INTERNALS__.invoke("get_settings"));
  writeFileSync(join(DATA, "settings.json"), JSON.stringify(settings));
  code = await new Promise((done) =>
    spawn(process.execPath, ["scripts/check-encode-picture-live.mjs"], {
      windowsHide: true,
      stdio: "inherit",
      env: { ...process.env, CDP_PORT: String(PORT), TEST_DATA: DATA },
    }).on("close", done),
  );
} finally {
  await browser.close();
  mirror.close();
  rmSync(DATA, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
process.exit(code);
