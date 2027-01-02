// เสียง ตัวตรวจไฟล์ รวมไฟล์ ต่อคลิป และซับ ที่จอเคยบอกไม่ตรงกับผล ในโปรแกรมจริง (BUGS ข้อ 1532 · รายงานตรวจรอบ 1 ข้อ 87 95 97 รอบ 2 ข้อ 42 52 รอบ 3 ข้อ 69 90 91 107)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-sound-merge-real.mjs [โฟลเดอร์เก็บภาพ]
// ไฟล์ทดสอบทำเองในโฟลเดอร์ชั่วคราว เพิ่มโฟลเดอร์นั้นเข้าคลังชั่วคราว จบแล้วคืนค่าตั้ง ลบไฟล์ทดสอบ และเช็กว่าคลังจริงเท่าเดิม ไม่ออกเน็ต
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const DIR = "D:\\dev\\tmp\\ชั้นเทสเสียงกับรวมไฟล์",
  TOOLS = "src-tauri/tools",
  shots = process.argv[2];
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
const at = (name) => join(DIR, name);
const run = (tool, args) => execFileSync(join(TOOLS, `${tool}.exe`), args, { windowsHide: true, encoding: "utf8" });
const ff = (line, ...out) => run("ffmpeg", ["-v", "error", "-y", "-nostdin", ...line.split(" "), ...out]);
const ask = (file, what) => run("ffprobe", ["-v", "error", "-show_entries", what, "-of", "csv=p=0", file]).trim();

// เสียง 16 บิต
ff("-f lavfi -i sine=f=997:r=48000:d=2 -ac 2 -sample_fmt s16 -c:a flac", at("เพลง.flac"));
// PCM 5.1 ใน MKV ไม่บอกผังช่อง เสียงเบสดังกว่าช่องอื่นมาก
ff(
  "-f lavfi -i sine=f=440:r=48000:d=8 -af pan=5.1|FL=0.1*c0|FR=0.1*c0|FC=0.1*c0|LFE=4*c0|BL=0.3*c0|BR=0.3*c0 -c:a pcm_s16le",
  at("ผังช่อง.mkv"),
);
// AVI ที่ปิดเรียบร้อย กับไฟล์เดียวกันที่โปรแกรมอัดดับกลางทาง ขนาดในหัวไฟล์ยังเป็นศูนย์
const closed = at("ZZTS-931 ปิดแล้ว.avi"),
  open = at("ZZTS-932 อัดค้าง.avi");
ff("-f lavfi -i testsrc=s=320x240:d=6:r=25 -c:v mpeg4", closed);
const torn = readFileSync(closed);
torn.fill(0, 4, 8);
writeFileSync(open, torn.subarray(0, Math.floor((torn.length * 2) / 3)));
// หนังกับซับจากอีกรุ่นที่แนบฟอนต์ชุดเดียวกัน
writeFileSync(at("Shared.ttf"), Buffer.alloc(4000, 1));
writeFileSync(at("Extra.ttf"), Buffer.alloc(4000, 2));
writeFileSync(at("s.srt"), "1\n00:00:01,000 --> 00:00:02,000\nสวัสดี\n");
const font = (n, f) => ["-attach", at(f), `-metadata:s:t:${n}`, "mimetype=font/ttf"];
const film = at("ZZTS-933 หนัง.mkv"),
  other = at("อีกรุ่น.mkv");
ff("-f lavfi -i mandelbrot=s=640x360:r=24 -t 6 -c:v libx264 -preset ultrafast -qp 10", ...font(0, "Shared.ttf"), film);
run("ffmpeg", [
  "-v",
  "error",
  "-y",
  "-i",
  at("s.srt"),
  ...font(0, "Shared.ttf"),
  ...font(1, "Extra.ttf"),
  "-c:s",
  "srt",
  other,
]);
// หนังสองเรื่องที่ต่อกันได้ตรง ๆ เสียงสองภาษามีชื่อแทร็ก ฟอนต์มาเรื่องละสองตัว ซ้ำกันหนึ่งตัว
const PAIR = [
  ["ZZTS-935 ต่อ ก.mkv", "One.ttf"],
  ["ZZTS-936 ต่อ ข.mkv", "Two.ttf"],
];
writeFileSync(at("One.ttf"), Buffer.alloc(4000, 3));
writeFileSync(at("Two.ttf"), Buffer.alloc(4000, 4));
for (const [name, own] of PAIR)
  ff(
    "-f lavfi -i mandelbrot=s=640x360:r=24 -f lavfi -i sine=f=440:r=48000 -f lavfi -i sine=f=880:r=48000 -map 0 -map 1 -map 2 -t 4 -c:v libx264 -preset ultrafast -g 12 -bf 0 -c:a flac -metadata:s:a:0 language=jpn -metadata:s:a:1 language=tha -metadata:s:a:1 title=พากย์ไทย",
    ...font(0, "Shared.ttf"),
    ...font(1, own),
    at(name),
  );
// แผ่น DVD สองไฟล์ต่อกัน
const vob = (name, long) =>
  ff(
    `-f lavfi -i testsrc=s=320x240:d=${long}:r=25 -f lavfi -i sine=d=${long} -c:v mpeg2video -c:a ac3 -f vob`,
    at(name),
  );
vob("VTS_01_1.VOB", 4);
vob("VTS_01_2.VOB", 6);
// หนังที่ใช้ลองแก้ระหว่างรวม ใหญ่พอให้แทรกทัน
const busy = at("ZZTS-934 แก้ระหว่างรวม.mkv");
ff("-f lavfi -i mandelbrot=s=1280x720:r=24 -t 20 -c:v ffv1", busy);
// ไฟล์ที่เฟรมหายหนึ่งในสาม
const sparse = at("เฟรมหาย.mkv");
run("ffmpeg", [
  "-v",
  "error",
  "-y",
  "-i",
  film,
  "-vf",
  "select=not(eq(mod(n\\,10)\\,3)+eq(mod(n\\,10)\\,4)+eq(mod(n\\,10)\\,8))",
  "-fps_mode",
  "passthrough",
  "-c:v",
  "libx264",
  "-preset",
  "veryfast",
  "-qp",
  "0",
  sparse,
]);
// ซับ
const draw = "{\\p1}m 0 0 l 100 0 100 100{\\p0}";
const say = (text) => `Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,${text}\r\n`;
writeFileSync(
  at("ป้ายวาด.ass"),
  `[Script Info]\r\nScriptType: v4.00+\r\nPlayResX: 1920\r\nPlayResY: 1080\r\n\r\n[V4+ Styles]\r\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\r\nStyle: Default,Tahoma,72,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,3,0,2,10,10,40,1\r\n\r\n[Events]\r\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\r\n${say(draw)}${say(draw)}${say(draw)}${say("ราคา {ลด 50")}`,
);
writeFileSync(
  at("เวลาเพี้ยน.ttml"),
  `<tt xmlns:tts="x"><head><styling><style xml:id="it" tts:fontStyle="italic"/></styling></head><body><div><p begin="1s" end="2s" style="it">คิดในใจ</p><p begin="5s" end="4s">จบก่อนเริ่ม</p></div></body></tt>`,
);

const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const inv = (cmd, a = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).catch((e) => ({ error: typeof e === "string" ? e : JSON.stringify(e) }))`,
  );
const pick = (cmd, f) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}).then((all) => (${f})(all))`);
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ${JSON.stringify(info)?.slice(0, 600)}`}`);
};
const until = async (f, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
    const got = await f().catch(() => null);
    if (got) return got;
  }
  return null;
};
const see = (js, ms) => until(() => q(js), ms);
const scan = async () => {
  await inv("scan_library");
  await sleep(400);
  await until(() => pick("get_library", "(l) => !l.scanning"), 120000);
};
const count = () => pick("get_library", "(l) => l.movies.length");
const mine = (name) =>
  pick("get_library", `(l) => l.movies.find((m) => m.path === ${JSON.stringify(at(name))}) ?? null`);
const press = (name) =>
  q(
    `const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent && x.innerText.trim() === ${JSON.stringify(name)}); b?.click(); return !!b;`,
  );
const moved = [],
  scenes = [];
const merge = async (movie, more = []) => {
  const seen = await inv("merge_inspect", { path: movie });
  const made = await inv("merge_apply", {
    req: {
      movie,
      tracks: [...seen.tracks, ...more],
      covers: { portrait: "keep", land: "keep" },
      output: "mkv",
      original: "keep",
      checkSource: false,
      checkOutput: true,
      fonts: [],
    },
  });
  if (made.originalTo) moved.push(made.originalTo);
  return made;
};
const before = (await inv("get_settings")).settings,
  real = await count();
try {
  for (const [codec, ext] of [
    ["flac", "flac"],
    ["alac", "m4a"],
    ["wv", "wv"],
  ]) {
    mkdirSync(at(ext), { recursive: true });
    const spec = { codec, encoder: "ffmpeg", p: {}, rate: 44100, channels: 1 };
    const made = await inv("convert_one", {
      req: { id: `bits-${codec}`, path: at("เพลง.flac"), spec, outDir: join(DIR, ext) },
    });
    const bits = made.out && existsSync(made.out) ? ask(made.out, "stream=bits_per_raw_sample") : "";
    check(`${codec} ของ ffmpeg ลดช่องกับเปลี่ยนอัตราสุ่ม ได้ 24 บิตตามที่จอบอก`, bits.startsWith("24"), [bits, made]);
  }

  const info = await inv("graph_info", { path: at("ผังช่อง.mkv") });
  check("PCM 5.1 ใน MKV ได้ชื่อช่องจริง", info.tracks?.[0]?.names?.join(" ") === "FL FR FC LFE BL BR", info);
  const whole = await inv("graph_overview", { path: at("ผังช่อง.mkv"), track: 0 });
  const said = execFileSync(
    "cmd",
    [
      "/c",
      `${TOOLS.replaceAll("/", "\\")}\\ffmpeg.exe -hide_banner -i "${at("ผังช่อง.mkv")}" -af ebur128=framelog=quiet -f null - 2>&1`,
    ],
    { encoding: "utf8", windowsHide: true, windowsVerbatimArguments: true },
  );
  const want = Number(/I:\s+(-[\d.]+) LUFS/.exec(said)?.[1]);
  const got = whole?.integrated ?? whole?.lufs ?? whole?.i;
  check("LUFS ตรงกับตัววัดของ ffmpeg ไม่นับช่องเบส", Math.abs(got - want) < 0.3, [got, want, Object.keys(whole ?? {})]);

  await inv("set_settings", {
    patch: { adultFolders: [...(before.adultFolders ?? []), DIR], encode: { ...before.encode, dir: DIR } },
  });
  await scan();
  const films = await until(async () => {
    const two = [await mine("ZZTS-931 ปิดแล้ว.avi"), await mine("ZZTS-932 อัดค้าง.avi")];
    return two.every(Boolean) ? two : null;
  }, 90000);
  check("เตรียม คลังเห็นไฟล์ AVI สองไฟล์", !!films);
  await inv("check_start", { ids: films.map((m) => m.id), mode: "quick" });
  await sleep(500);
  await until(async () => (await inv("check_running")) === false, 60000);
  const [good, left] = [await mine("ZZTS-931 ปิดแล้ว.avi"), await mine("ZZTS-932 อัดค้าง.avi")];
  const verdict = (m) => JSON.stringify(m.check ?? m.checkInfo ?? null);
  check("AVI ที่ปิดเรียบร้อยตรวจแบบเร็วยังเขียว", /"result":"ok"/.test(verdict(good)), good);
  check("AVI ที่อัดค้างไม่ขึ้นเขียว บอกให้ตรวจละเอียด", /"result":"partial"/.test(verdict(left)), left);

  const sub = await inv("merge_add_file", { path: other, movieDuration: 6, view: null });
  const joined = await merge(film, sub.tracks);
  const held = joined.output ? run("mkvmerge", ["-J", joined.output]) : "{}";
  const fonts = (JSON.parse(held).attachments ?? []).map((a) => a.file_name);
  check("รวมซับจากอีกรุ่นที่แนบฟอนต์ชุดเดียวกันได้", joined.verified === true, joined);
  check("ฟอนต์ที่ซ้ำมีชุดเดียว ฟอนต์ที่เพิ่มมาด้วย", fonts.join() === "Shared.ttf,Extra.ttf", fonts);

  for (const [name] of PAIR) {
    const movie = (await mine(name)).id;
    const scene = await inv("scene_add", { path: at(name), movie, from: 1, to: 2, frames: [24, 47] });
    if (scene.id) scenes.push(scene.id);
  }
  const clip = await inv("scene_join", {
    ids: scenes,
    copy: true,
    job: null,
    joins: [{ fade: 0, curve: "tri" }],
    name: "ZZTS-93 ต่อสองเรื่อง",
  });
  if (clip?.path) moved.push(clip.path);
  check("ต่อคลิปจากหนังที่แนบฟอนต์ได้", !!clip?.path && existsSync(clip.path), clip);
  const inside = clip?.path ? JSON.parse(run("mkvmerge", ["-J", clip.path])) : {};
  const voices = (inside.tracks ?? []).filter((t) => t.type === "audio").map((t) => t.properties);
  check(
    "ภาษากับชื่อแทร็กยังอยู่ในคลิปที่ต่อ",
    voices.map((v) => v.language).join() === "jpn,tha" && voices[1]?.track_name === "พากย์ไทย",
    voices,
  );
  const brought = (inside.attachments ?? [])
    .map((a) => a.file_name.split("\\").at(-1))
    .filter((n) => n.endsWith(".ttf"));
  check("ฟอนต์มาจากทั้งสองเรื่อง ไม่ซ้ำ", brought.join() === "Shared.ttf,One.ttf,Two.ttf", brought);

  const disc = await merge(at("VTS_01_1.VOB"));
  const long = disc.output ? Number(ask(disc.output, "format=duration")) : 0;
  check("รวม VOB ไฟล์เดียวได้ความยาวไฟล์เดียว", long > 3.8 && long < 4.4, [long, disc]);

  const size = readFileSync(busy).length;
  const going = merge(busy);
  await until(async () => existsSync(`${busy}.partial`), 20000);
  utimesSync(busy, new Date(), new Date());
  const refused = await going;
  check("หนังถูกแก้ระหว่างรวม หยุดแล้วบอก", /ถูกแก้ระหว่างทำ/.test(refused.error ?? ""), refused);
  check(
    "หนังอยู่ที่เดิมครบ ไฟล์ใหม่ถูกลบ",
    readFileSync(busy).length === size && !existsSync(`${busy}.partial`),
    readdirSync(DIR),
  );

  await inv("cmp_open", { paths: [film, sparse] });
  const scored = await inv("cmp_score", { a: film, b: sparse, kind: "xpsnr", id: "sound-merge" });
  const notes = [scored.notes ?? [], scored.why ?? ""].flat();
  check(
    "เทียบกับไฟล์ที่เฟรมหายหนึ่งในสาม บอกว่าหายกี่เปอร์เซ็นต์",
    notes.some((n) => /2\d%|3\d%/.test(n) && n.includes("เฟรมอาจหาย")),
    scored,
  );

  await q(
    "[...document.querySelectorAll('[data-navbar] button')].find((b) => b.querySelector('.navtxt')?.textContent.trim() === 'ซับไตเติล')?.click(); return 1;",
  );
  await c.ready("__subClear");
  const edit = async (name) => {
    await q("window.__subClear(); return 1;");
    await sleep(400);
    await q(`window.__subOpen(${JSON.stringify(at(name))}); return 1;`);
    await see(
      "return [...document.querySelectorAll('button')].some((b) => b.offsetParent && b.innerText.trim() === 'แก้ซับ');",
    );
    await press("แก้ซับ");
    await see("return !!document.querySelector('[data-se-saveas]');");
  };
  await edit("เวลาเพี้ยน.ttml");
  const warned = await see("return document.querySelector('[data-se-inexact]')?.innerText;", 15000);
  check("เปิด TTML ที่มีบรรทัดเวลาใช้ไม่ได้ จอบอกจำนวน", warned?.includes("1 บรรทัด"), warned);
  if (shots) await c.shot(join(shots, "เปิด-TTML-เวลาเพี้ยน.png"), "[data-se-inexact]", 16);

  await edit("ป้ายวาด.ass");
  await c.click("[data-se-saveas]");
  await see("return !!document.querySelector('[data-se-saveas-dlg]');");
  await press("SRT");
  const gone = await see(
    "const t = document.querySelector('[data-se-lost]')?.innerText ?? ''; return t.includes('รูปวาด') ? t : null;",
    15000,
  );
  check("บันทึกเป็น SRT บอกว่าป้ายที่เป็นรูปวาดไม่ไปด้วยกี่บรรทัด", /ไม่มีข้อความ[^\n]*\(3 บรรทัด\)/.test(gone ?? ""), gone);
  if (shots) await c.shot(join(shots, "บันทึก-SRT-ป้ายวาด.png"), "[data-se-lost]", 16);
} catch (e) {
  check("ไปจนจบ", false, String(e));
} finally {
  await c.key("Escape");
  await sleep(300);
  await q("window.__subClear?.(); return 1;").catch(() => {});
  if (scenes.length) await inv("scene_remove", { ids: scenes });
  await inv("set_settings", { patch: { adultFolders: before.adultFolders ?? [], encode: before.encode } });
  await scan();
  await inv("dev_forget_parked", { under: DIR });
  const after = (await inv("get_settings")).settings;
  check("จบแล้วโฟลเดอร์ของหน้า encode เป็นค่าเดิม", after.encode.dir === before.encode.dir, after.encode.dir);
  check("จบแล้วคลังจริงเท่าเดิม", (await count()) === real, [real, await count()]);
  // ไฟล์เดิมของหนังทดสอบอาจย้ายไปโฟลเดอร์ไฟล์เดิมที่ตั้งไว้ เก็บเฉพาะของเทสนี้
  for (const file of moved.filter((f) => f.includes("ZZTS-93"))) rmSync(file, { force: true });
  rmSync(DIR, { recursive: true, force: true });
  c.close?.();
}
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
