// แต่งเสียง เลื่อนเวลา ป้าย Forced และสคริปต์ .avs ในโปรแกรมจริง (แผน encode ชั้น 5.5 · BUGS ข้อ 1175)
// ใช้: node scripts/check-encode-sound-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1)
//   --avs=<AviSynth.dll> วางตัวอ่านข้าง ffmpeg ของโหมดพัฒนาชั่วคราวแล้วเอาออกเอง ไม่ใส่คือลองแค่ว่าบอกเหตุถูก
// ของพี่กันจำไว้ทุกไบต์แล้วคืนให้ แม้ตัวตรวจล้มกลางทาง (check-encode-live/guard.mjs)
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { kit } from "./check-encode-live/kit.mjs";

const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-5.5-จริง",
  TEMP = resolve(`test-media/ผลเทส/encode-sound-live-${process.pid}`),
  OUT = join(TEMP, "ไฟล์ที่แปลง"),
  AVS = process.argv.find((a) => a.startsWith("--avs="))?.slice(6),
  BESIDE = resolve("src-tauri/target/debug/tools/AviSynth.dll"),
  start = Date.now();
let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(
    `${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : `  · ${JSON.stringify(info)?.slice(0, 600)}`}`,
  );
  return !!ok;
};
const quit = (why) => {
  console.log(`✗ ยังไม่เริ่ม ${why}`);
  process.exit(1);
};
const { dropNote, guard, putBack } = await import("./check-encode-live/guard.mjs"),
  { PORT, connect } = await import("./lib/cdp-client.mjs"),
  c = await connect();
if (existsSync(BESIDE)) quit(`มี ${BESIDE} อยู่แล้ว ไม่ใช่ของตัวตรวจ`);
const { note, why } = await guard(c.evaluate, TEMP, PORT);
if (!note) quit(why);
const t = kit(c),
  named = async (name) => (await t.ours(TEMP)).find((i) => i.job.src.endsWith(name));

const tool = (exe, args) => {
  const r = spawnSync(join("src-tauri", "tools", `${exe}.exe`), args, { encoding: "utf8", windowsHide: true });
  if (r.status !== 0) throw new Error(r.stderr);
  return exe === "ffprobe" ? r.stdout : r.stderr;
};
/** หนังสี่วินาที เสียงติ๊กที่วินาทีที่ 1 บนเสียงซ่า · ซับเต็ม 300 บรรทัดกับซับสั้น 10 บรรทัด */
const film = (path) => {
  mkdirSync(dirname(path), { recursive: true });
  const lines = (n) =>
    Array.from({ length: n }, (_, i) => {
      const at = (ms) => new Date(ms).toISOString().slice(11, 23).replace(".", ",");
      return `${i + 1}\n${at(i * 10)} --> ${at(i * 10 + 9)}\nบรรทัด ${i + 1}\n`;
    }).join("\n");
  const [full, few] = [300, 10].map((n) => {
    const p = join(TEMP, `ซับ${n}.srt`);
    writeFileSync(p, lines(n));
    return p;
  });
  const sound = "aevalsrc='0.004*(random(0)*2-1)+if(between(t,1,1.05),0.8*sin(6000*t),0)':s=48000:d=4",
    raw = join(TEMP, "ดิบ.mkv");
  tool("ffmpeg", [
    "-v",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=s=320x180:r=24:d=4",
    "-f",
    "lavfi",
    "-i",
    sound,
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-c:a",
    "flac",
    raw,
  ]);
  // ป้ายสถิติจำนวนบรรทัดมีเฉพาะไฟล์ที่ mkvmerge เขียน
  const r = spawnSync(
    join("src-tauri", "tools", "mkvmerge.exe"),
    ["-o", path, raw, "--language", "0:eng", full, "--language", "0:eng", few],
    { encoding: "utf8", windowsHide: true },
  );
  if (r.status > 1) throw new Error(r.stdout);
  return path;
};
const heard = (file, filter) =>
  tool("ffmpeg", ["-hide_banner", "-nostdin", "-copyts", "-i", file, "-vn", "-af", filter, "-f", "null", "-"]);
const tick = (file) =>
  Number(/silence_end: ([\d.]+)/.exec(heard(file, "highpass=f=700,silencedetect=n=-25dB:d=0.2"))?.[1]);
/** ความดังของเสียงซ่าหลังติ๊ก */
const hiss = (file) => Number(/mean_volume: ([-\d.]+)/.exec(heard(file, "atrim=start=2.5:end=3.5,volumedetect"))?.[1]);

const spec = structuredClone((await t.invoke("venc_presets")).find((p) => p.id === "matroska-h265-hq").spec);
Object.assign(spec.video, { encoder: "x264", bits: 0, params: { preset: "ultrafast" } });
const recipe = { spec, preset: "", presetName: "ลองแต่งเสียง" };
const add = async (path) => {
  const name = path.split("\\").pop();
  await t.invoke("venc_queue_add", { files: [{ path }], ...recipe });
  await t.until(async () => {
    const i = await named(name);
    return i && (i.source || i.bad);
  }, 30_000);
  return named(name);
};
const convert = async (name) => {
  const { id } = await named(name);
  await t.invoke("venc_queue_start", { ids: [id] });
  await t.until(async () => ["done", "failed"].includes((await named(name)).state), 60_000);
  await t.until(async () => !(await t.queue()).running, 20_000);
  return named(name);
};

async function tracks() {
  const src = film(join(TEMP, "ต้น.mkv")),
    item = await add(src),
    [voice] = item.source.audio,
    [full, few] = item.source.subs;
  check("ซับสั้นข้างซับเต็มขึ้นเป็นข้อเสนอพร้อมเหตุผล", !full.likely && /10 บรรทัด[\s\S]*300/.test(few.likely), [full, few]);
  await t.page("encode");
  await c.click("[data-enc-row] [data-enc-title]");
  check(
    "แถวซับบนจอขึ้นว่าน่าจะเป็น Forced",
    await t.until(() => t.has(`[data-enc-sub="${few.stream}"] [data-enc-forced="offer"]`), 5000),
  );
  await c.click(`[data-enc-sub="${few.stream}"] [data-enc-forced]`);
  await c.click(`[data-enc-audio="${voice.stream}"] [data-enc-delay]`);
  await t.until(() => t.has("[data-enc-delayrow]"), 3000);
  for (let i = 0; i < 3; i++) await c.click("[data-enc-delayrow] .delay button:last-child");
  const put = await t.until(
    async () => (await named("ต้น.mkv")).job.tracks.find((p) => p.stream === voice.stream)?.delay === 300,
    5000,
  );
  check("กดบนจอแล้วระยะเลื่อนถึงคิว", put, (await named("ต้น.mkv")).job.tracks);
  await c.shot(`${SHOTS}/แทร็ก.png`);
  const one = await convert("ต้น.mkv"),
    file = one.result?.path;
  if (!check("คัดลอกเสียงพร้อมเลื่อนเวลา แปลงเสร็จ", one.state === "done", one.problem)) return;
  check("เสียงช้าลง 300 ms จริง", Math.abs(tick(file) - tick(src) - 0.3) < 0.02, [tick(src), tick(file)]);
  const flags = JSON.parse(
    tool("ffprobe", [
      "-v",
      "error",
      "-select_streams",
      "s",
      "-show_entries",
      "stream_disposition=forced",
      "-of",
      "json",
      file,
    ]),
  ).streams.map((s) => s.disposition.forced);
  check("ป้าย Forced ติดเฉพาะแทร็กที่กด", flags.join() === "0,1", flags);
}

async function polish() {
  const src = join(TEMP, "ซ่า.mkv");
  copyFileSync(join(TEMP, "ต้น.mkv"), src);
  const item = await add(src),
    sound = {
      codec: "flac",
      encoder: "native",
      channels: null,
      bits: null,
      rate: null,
      gain: 0,
      loudnorm: false,
      speed: null,
      p: {},
    };
  sound.polish = { declip: false, denoise: 3, voice: 0, squeeze: 0 };
  const pick = {
    stream: item.source.audio[0].stream,
    keep: true,
    delay: -200,
    audio: { mode: "convert", alsoCopy: false, spec: sound },
  };
  await t.invoke("venc_queue_set", { ids: [item.id], tracks: [pick] });
  const one = await convert("ซ่า.mkv"),
    file = one.result?.path;
  if (!check("ลดเสียงซ่าพร้อมเลื่อนเวลา แปลงเสร็จ", one.state === "done", one.problem)) return;
  check("เสียงซ่าเบาลงจริง", hiss(file) < hiss(src) - 2, [hiss(src), hiss(file)]);
  check("เสียงเร็วขึ้น 200 ms จริง", Math.abs(tick(file) - tick(src) + 0.2) < 0.03, [tick(src), tick(file)]);
}

const SCRIPT =
  'BlankClip(length=48, width=320, height=180, fps=24, pixel_type="YV12", color=$3060A0, audio_rate=48000, channels=2)\n';
async function script() {
  const path = join(TEMP, "ฉาก.avs");
  writeFileSync(path, SCRIPT);
  const lone = await add(path);
  check(
    "ไม่มี AviSynth บอกว่าขาดอะไรกับที่โหลด",
    /ยังไม่มี AviSynth\+[\s\S]*AviSynthPlus\/releases/.test(lone.bad ?? ""),
    lone.bad,
  );
  await t.page("encode");
  check(
    "หน้าคิวขึ้นครบ ไม่ว่าง",
    await t.until(async () => (await c.evaluate(`document.querySelectorAll("[data-enc-row]").length`)) >= 3, 5000),
  );
  await c.shot(`${SHOTS}/สคริปต์ไม่มีตัวอ่าน.png`);
  if (!AVS) return console.log("– ไม่ได้ใส่ --avs ข้ามการเปิดสคริปต์จริง");
  copyFileSync(AVS, BESIDE);
  const path2 = join(TEMP, "ฉากจริง.avs");
  writeFileSync(path2, SCRIPT);
  const item = await add(path2);
  if (!check("มีตัวอ่านแล้วเปิดสคริปต์ได้", item.source?.video.width === 320 && item.source.audio.length === 1, item.bad))
    return;
  const one = await convert("ฉากจริง.avs");
  check("แปลงสคริปต์เป็นหนังเสร็จ มีภาพกับเสียงครบ", one.state === "done" && one.result.frames !== 0, one.problem);
  if (one.state !== "done") return;
  const kinds = tool("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "stream=codec_type,duration:format=duration",
    "-of",
    "csv=p=0",
    one.result.path,
  ]);
  check("ไฟล์ใหม่ยาวสองวินาทีมีเสียง", /video/.test(kinds) && /audio/.test(kinds) && /\n2\.0/.test(kinds), kinds);
  check("ไม่เทียบขนาดกับตัวสคริปต์", one.result.srcSize === 0, one.result.srcSize);
  const bad = join(TEMP, "ผิด.avs");
  writeFileSync(bad, "NoSuchFilter()\n");
  const wrong = await add(bad);
  check("สคริปต์เขียนผิด บอกข้อความของตัวอ่าน", /มีที่ผิด[\s\S]*NoSuchFilter/.test(wrong.bad ?? ""), wrong.bad);
  const row = await c.evaluate(
    `[...document.querySelectorAll("[data-enc-row]")].find((r) => r.innerText.includes("ฉากจริง"))?.innerText`,
  );
  check("แถวสคริปต์ไม่บอกว่าเล็กลงหรือเท่าเดิม", !!row && !/0 B|เท่าเดิม|เล็กลง/.test(row), row);
  await c.shot(`${SHOTS}/สคริปต์ผิด.png`);
}

const { encode: theirs } = (await t.invoke("get_settings")).settings;
try {
  for (const d of [SHOTS, OUT]) mkdirSync(d, { recursive: true });
  await t.invoke("set_settings", {
    patch: { encode: { ...theirs, dir: OUT, jobs: 1, priority: "normal", nameRule: "" } },
  });
  await c.evaluate("((window.__old = true), location.reload())").catch(() => {});
  await t.until(
    () => c.evaluate('!window.__old && !!document.querySelector("[data-navlist] .nav")').catch(() => false),
    20_000,
  );
  check("เข้าหน้า encode", await t.until(() => t.page("encode").catch(() => false), 40_000));
  await tracks();
  await polish();
  await script();
} catch (e) {
  check("ทำไม่จบ", false, e.message);
  await c.shot(`${SHOTS}/ตก.png`).catch(() => {});
  await t.invoke("venc_queue_stop", {}).catch(() => {});
} finally {
  await putBack(c.evaluate, note);
  const { settings } = await t.invoke("get_settings");
  check("คืนค่าตั้ง encode ของพี่กันเท่าเดิม", JSON.stringify(settings.encode) === JSON.stringify(theirs), settings.encode);
  if (AVS) rmSync(BESIDE, { force: true, maxRetries: 10, retryDelay: 500 });
  check("ไม่มีตัวอ่านสคริปต์ค้างข้าง ffmpeg", !existsSync(BESIDE));
  rmSync(TEMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  dropNote(PORT);
  c.close();
}
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${Math.round((Date.now() - start) / 1000)} วินาที`);
process.exit(fail ? 1 : 0);
