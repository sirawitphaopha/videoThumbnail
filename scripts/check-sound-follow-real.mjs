// กราฟเสียงกับลองฟังดีเลย์ของหนังที่เสียงเริ่มช้า ความดังเก่าไม่ติดไปกับเสียงใหม่ และชุดเทียบภาพตามไฟล์ที่เปลี่ยนชื่อ ในโปรแกรมจริง (BUGS ข้อ 1526 · รายงานตรวจรอบ 3 ข้อ 44 ถึง 49 53 59)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-sound-follow-real.mjs [โฟลเดอร์เก็บภาพ]
// ไฟล์ทดสอบทำเองในโฟลเดอร์ชั่วคราว เพิ่มโฟลเดอร์นั้นเข้าคลังชั่วคราว จบแล้วคืนค่าตั้ง ลบชุดเทียบทดสอบ และเช็กว่าคลังจริงเท่าเดิม ไม่ออกเน็ต
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const DIR = "D:\\dev\\tmp\\ชั้นเทสเสียงตามหนัง",
  TOOLS = "src-tauri/tools",
  shots = process.argv[2];
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
const run = (tool, args) => execFileSync(join(TOOLS, `${tool}.exe`), args, { windowsHide: true, encoding: "utf8" });
const ff = (...args) => run("ffmpeg", ["-v", "error", "-y", "-nostdin", ...args]);
const film = join(DIR, "ZZTS-921 เสียงช้า.mkv"),
  other = join(DIR, "ZZTS-922 อีกรุ่น.mkv"),
  song = join(DIR, "เพลง.flac"),
  disc = join(DIR, "แผ่น.ac3");
const picture = ["-f", "lavfi", "-i", "mandelbrot=s=320x180:r=25"];
ff(
  ...picture,
  "-itsoffset",
  "2",
  "-f",
  "lavfi",
  "-i",
  "sine=f=500:r=48000",
  "-t",
  "12",
  "-c:v",
  "libx264",
  "-c:a",
  "flac",
  film,
);
ff(...picture, "-t", "12", "-c:v", "libx264", other);
// prettier-ignore
ff("-f", "lavfi", "-i", "sine=f=500:d=4", "-metadata", "REPLAYGAIN_TRACK_GAIN=-9.00 dB", "-metadata", "LYRICS=เนื้อเพลงทดสอบ", song);
ff("-f", "lavfi", "-i", "sine=d=3", "-af", "aformat=channel_layouts=5.1(side)", "-c:a", "ac3", disc);

const c = await connect();
const inv = (cmd, a = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).catch((e) => ({ error: typeof e === "string" ? e : JSON.stringify(e) }))`,
  );
const ask = (cmd, pick) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}).then((all) => (${pick})(all))`);
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ${JSON.stringify(info)?.slice(0, 600)}`}`);
};
const until = async (f, ms = 60000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
    const got = await f().catch(() => null);
    if (got) return got;
  }
  return null;
};
const scan = async () => {
  await inv("scan_library");
  await sleep(400);
  await until(() => ask("get_library", "(l) => !l.scanning"), 120000);
};
const mine = () => ask("get_library", `(l) => l.movies.filter((m) => m.path.startsWith(${JSON.stringify(DIR)}))`);
const count = () => ask("get_library", "(l) => l.movies.length");
const convert = (path, spec) =>
  inv("convert_one", {
    req: { id: `follow-${Math.random()}`, path, spec: { encoder: "native", p: {}, ...spec }, outDir: DIR },
  });
const before = (await inv("get_settings")).settings,
  real = await count();
let set = null;
try {
  const info = await inv("graph_info", { path: film });
  check("รู้ว่าเสียงเริ่มหลังต้นไฟล์สองวินาที", Math.abs((info.tracks?.[0]?.start ?? 0) - 2) < 0.05, info);
  const pcm = await c.evaluate(
    `window.__TAURI_INTERNALS__.invoke("graph_pcm", ${JSON.stringify({ path: film, track: 0, t0: 0, dur: 4, ch: 1, decoder: null })}).then((b) => { const s = new Int16Array(b instanceof ArrayBuffer ? b : new Uint8Array(b).buffer); const first = s.findIndex((v) => Math.abs(v) > 300); return { seconds: s.length / 48000, first: first / 48000 }; })`,
  );
  check(
    "เล่นจากต้นเรื่องได้เต็มช่วง เงียบนำหน้าสองวินาที",
    Math.abs(pcm.seconds - 4) < 0.05 && Math.abs(pcm.first - 2) < 0.05,
    pcm,
  );

  const tried = await inv("delay_preview", { movie: film, file: film, stream: 1, delay: 0, at: 4, dry: true });
  const made = tried.path ?? tried.out ?? tried.file;
  check("ลองฟังดีเลย์ได้ไฟล์", !tried.error, tried);
  if (made) check("ไฟล์ลองฟังมีจริง", existsSync(made), made);

  const louder = await convert(song, { codec: "flac", gain: 6 });
  const tags = (file) =>
    run("ffprobe", ["-v", "error", "-show_entries", "format_tags:stream_tags", "-of", "json", file]);
  check("ปรับความดังแล้ว ค่า ReplayGain เก่าไม่ติดไป", !!louder.out && !/REPLAYGAIN/i.test(tags(louder.out)), louder);
  check(
    "และบอกในผล",
    louder.notes?.some((n) => n.includes("ReplayGain")),
    louder.notes,
  );
  const wv = await convert(song, { codec: "wv" });
  check("แปลงเป็น WavPack เนื้อเพลงติดไปด้วย", !!wv.out && /เนื้อเพลงทดสอบ/.test(tags(wv.out)), wv);
  const opus = await convert(disc, { codec: "opus", encoder: "ffmpeg" });
  check("เสียง 5.1 ของแผ่นแปลงเป็น Opus ด้วย ffmpeg ได้", !!opus.out && existsSync(opus.out), opus);

  await inv("set_settings", { patch: { adultFolders: [...(before.adultFolders ?? []), DIR] } });
  await scan();
  const two = await until(async () => ((await mine()).length === 2 ? mine() : null), 90000);
  check("เตรียม คลังเห็นหนังทดสอบ", two?.length === 2);
  set = await inv("cmp_set_save", {
    set: { id: "", name: "ชุดทดสอบ 1526", made: 0, base: film, files: [{ path: other, offset: 0 }], frames: [1] },
  });
  check("เตรียม บันทึกชุดเทียบ", !!set.id, set);
  const old = two.find((m) => m.path === film);
  const renamed = await inv("rename_movie", { id: old.id, stem: "ZZTS-921 ชื่อใหม่" });
  const now = join(DIR, "ZZTS-921 ชื่อใหม่.mkv");
  check("เปลี่ยนชื่อหนังในโปรแกรมได้", existsSync(now), renamed);
  const kept = await ask("cmp_sets", `(all) => all.items.find((s) => s.id === ${JSON.stringify(set.id)})`);
  check("ชุดเทียบที่บันทึกไว้ตามไปชื่อใหม่", kept?.base === now, kept);

  await c.evaluate(
    `[...document.querySelectorAll("[data-navbar] button")].find((b) => b.querySelector(".navtxt")?.textContent.trim() === "กราฟเสียง").click()`,
  );
  await sleep(800);
  // ลากไฟล์มาวางแบบเดียวกับที่ Windows ส่งให้โปรแกรม
  await inv("plugin:event|emit_to", {
    target: { kind: "Webview", label: "main" },
    event: "tauri://drag-drop",
    payload: { paths: [now], position: { x: 900, y: 500 } },
  });
  const drawn = await until(() => c.evaluate(`document.body.innerText.includes("ZZTS-921 ชื่อใหม่")`), 20000);
  check("หน้ากราฟเปิดไฟล์ที่เปลี่ยนชื่อแล้ว", drawn);
  await sleep(4000);
  if (shots) await c.shot(join(shots, "หน้ากราฟเสียง.png"), "body", 0);
} catch (e) {
  check("ไปจนจบ", false, String(e));
} finally {
  if (set?.id) await inv("cmp_set_remove", { id: set.id });
  await inv("set_settings", { patch: { adultFolders: before.adultFolders ?? [] } });
  await scan();
  await inv("dev_forget_parked", { under: DIR });
  check("จบแล้วคลังจริงเท่าเดิม", (await count()) === real, [real, await count()]);
  rmSync(DIR, { recursive: true, force: true });
  c.close?.();
}
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
