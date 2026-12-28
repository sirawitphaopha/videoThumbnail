// ตัวตรวจส่งออก PGS ของซับที่มีเอฟเฟกต์เยอะในโปรแกรมจริง แล้วใส่เข้า MKV เปิดเล่นใน mpv (BUGS ข้อ 168 ③ ④)
// ใช้: เปิดโปรแกรม (dev-app.ps1 หรือ -Built ที่เป็นรุ่น debug มีคำสั่ง mpv_dev_*) แล้ว node scripts/check-pgs-fx-real.mjs
// สร้างซับ ASS 1920 × 1080 ยาว 30 วินาที ขึ้นบรรทัดใหม่ทุก 150 ms พร้อม \move \fad \t \blur \k ซ้อนสามชั้น กับหนังสังเคราะห์ 40 วินาที ใน D:\dev\tmp\ชั้นเทสPGS
// ตั้งโฟลเดอร์หนังชั่วคราวแล้วคืนเดิม · ความดังศูนย์ · ไม่แตะไฟล์หนังจริง
import { mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const T = "D:/movie-shelf/src-tauri/tools",
  D = "D:/dev/tmp/ชั้นเทสPGS";
const win = (p) => p.split("/").join("\\");
mkdirSync(D, { recursive: true });
for (const f of ["fx.sup", "ซับเอฟเฟกต์ (2025).mkv"]) rmSync(`${D}/${f}`, { force: true });
// ---------- ซับเอฟเฟกต์เยอะ ----------
const ts = (s) => {
  const h = Math.floor(s / 3600),
    m = Math.floor(s / 60) % 60,
    x = (s % 60).toFixed(2).padStart(5, "0");
  return `${h}:${String(m).padStart(2, "0")}:${x}`;
};
let ev = "";
for (let i = 0; i < 200; i++) {
  const a = 0.5 + i * 0.15,
    b = a + 1.2,
    x = 200 + ((i * 37) % 1500),
    y = 150 + ((i * 53) % 700);
  ev += `Dialogue: 0,${ts(a)},${ts(b)},Fx,,0,0,0,,{\\move(${x},${y},${x + 120},${y + 60})\\fad(80,80)\\blur3\\t(0,600,\\c&H00FFFF&\\fscx130)}เอฟเฟกต์ ${i}\n`;
  ev += `Dialogue: 1,${ts(a)},${ts(b)},Fx,,0,0,0,,{\\pos(960,${980 - (i % 3) * 60})\\k20สวัส\\k20ดี\\k30ครับ\\3c&H0000FF&\\bord4}คาราโอเกะ ${i}\n`;
}
writeFileSync(
  `${D}/fx.ass`,
  `[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Fx,Tahoma,56,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,3,2,2,10,10,10,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${ev}`,
  "utf8",
);
if (!existsSync(`${D}/ภาพ.mkv`))
  execFileSync(`${T}/ffmpeg.exe`, [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=s=1920x1080:r=24000/1001:d=40",
    "-f",
    "lavfi",
    "-i",
    "sine=f=500:d=40",
    "-c:v",
    "libx264",
    "-threads",
    "3",
    "-x264-params",
    "threads=3",
    "-preset",
    "ultrafast",
    "-crf",
    "28",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "64k",
    `${D}/ภาพ.mkv`,
  ]);

const c = await connect();
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const evp = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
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
    if (await evp(f).catch(() => false)) return true;
    await sleep(200);
  }
  return false;
};
const scan = async (ok) => {
  await inv("scan_library");
  for (let i = 0; i < 150; i++) {
    const r = await inv("get_library");
    if (!r.scanning && ok(r.movies)) return r.movies;
    await sleep(400);
  }
  return (await inv("get_library")).movies;
};
const OPTS0 = {
  colors: 255,
  matrix: "auto",
  vsfilter: true,
  vivid: 0,
  dither: false,
  windows: 2,
  compression: 80,
  quantizer: 3,
  layout: 2,
  redraw: 0,
  maxKbps: 0,
  allowNormal: true,
  ahead: true,
};

// ---------- 168 ③ ส่งออก ----------
const doc = await inv("subdoc_open", { path: win(`${D}/fx.ass`), inMovie: false, tid: 0, ff: 0, charset: null });
const t0 = Date.now();
const out = await inv("pgs_export", {
  doc,
  req: {
    target: win(`${D}/fx.sup`),
    w: 1920,
    h: 1080,
    fpsNum: 24000,
    fpsDen: 1001,
    movie: null,
    engine: "shelf",
    opts: OPTS0,
    style: null,
  },
}).catch((e) => ({ error: String(e) }));
console.log(`   ส่งออก ${((Date.now() - t0) / 1000).toFixed(1)} วินาที ${JSON.stringify(out)}`);
check(
  "168 ③ ซับขยับต่อเนื่องเต็มจอ (หนักเกินจริง) ส่งออกได้ไฟล์ และบอกจำนวนชุดที่ข้าม (BUGS ข้อ 174.8 ข้อสังเกต)",
  !out.error && existsSync(`${D}/fx.sup`) && out.images >= 1 && typeof out.dropped === "number",
  `ภาพ ${out.images} ข้าม ${out.dropped} ช้า ${out.late} ไฟล์ ${out.bytes} ไบต์`,
);
let decErr = "",
  pk = 0,
  frames = 0;
// ให้ ffmpeg วาดซับ .sup ทับพื้นสีทั้งเรื่อง ต้องถอดทุกภาพจริง · ข้อผิดพลาดของตัวถอดออกทาง stderr
{
  const r = spawnSync(
    `${T}/ffmpeg.exe`,
    [
      "-hide_banner",
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=c=black:s=1920x1080:r=24000/1001:d=32",
      "-i",
      win(`${D}/fx.sup`),
      "-filter_complex",
      "[0][1:s]overlay",
      "-threads",
      "2",
      "-f",
      "null",
      "-",
    ],
    { encoding: "utf8" },
  );
  decErr = r.stderr ?? "";
  frames = r.status === 0 ? 1 : 0;
}
try {
  pk = execFileSync(`${T}/ffprobe.exe`, [
    "-v",
    "error",
    "-select_streams",
    "s:0",
    "-count_packets",
    "-show_entries",
    "stream=nb_read_packets",
    "-of",
    "csv=p=0",
    win(`${D}/fx.sup`),
  ])
    .toString()
    .trim();
} catch {}
check(
  "168 ③ ffmpeg ถอดและวาด .sup ทั้งไฟล์ได้ไม่มีข้อผิดพลาด",
  !decErr.trim() && Number(pk) > 0 && frames > 0,
  `แพ็กเก็ต ${pk} ภาพที่ถอด ${frames} ${decErr.slice(0, 200)}`,
);

// ซับแบบใกล้ของจริงสามแบบ ต้องไม่ข้ามชุด (เทียบกับแบบหนักเกินจริงข้างบนที่ชุดใหม่ทิ้งชุดเก่าต่อกัน BUGS ข้อ 174.8)
const HEAD = `[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: D,Tahoma,60,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,3,2,2,10,10,40,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
const REAL = {
  ป้ายเลื่อน: [0, 1, 2, 3, 4].map(
    (i) => `Dialogue: 0,${ts(1 + i * 5)},${ts(4 + i * 5)},D,,0,0,0,,{\\an7\\fs40\\move(100,100,700,160)}ร้านกาแฟ ${i}`,
  ),
  คาราโอเกะ: Array.from(
    { length: 10 },
    (_, i) =>
      `Dialogue: 0,${ts(1 + i * 3)},${ts(4 + i * 3)},D,,0,0,0,,{\\k30}ฉัน{\\k30}จะ{\\k30}ร้อง{\\k30}เพลง{\\k30}นี้{\\k30}ให้{\\k30}เธอ{\\k30}ฟัง`,
  ),
  บทพูดเฟด: Array.from(
    { length: 20 },
    (_, i) => `Dialogue: 0,${ts(1 + i * 1.5)},${ts(2.4 + i * 1.5)},D,,0,0,0,,{\\fad(150,150)}บทพูดบรรทัดที่ ${i} ของเรื่องนี้`,
  ),
};
for (const [name, lines] of Object.entries(REAL)) {
  const p = win(`${D}/${name}.ass`),
    sup = win(`${D}/${name}.sup`);
  rmSync(sup, { force: true });
  writeFileSync(p, HEAD + lines.join("\n") + "\n", "utf8");
  const d2 = await inv("subdoc_open", { path: p, inMovie: false, tid: 0, ff: 0, charset: null });
  const o = await inv("pgs_export", {
    doc: d2,
    req: {
      target: sup,
      w: 1920,
      h: 1080,
      fpsNum: 24000,
      fpsDen: 1001,
      movie: null,
      engine: "shelf",
      opts: OPTS0,
      style: null,
    },
  }).catch((e) => ({ error: String(e) }));
  check(
    `168 ③ ซับแบบ${name} ส่งออกได้ ข้ามชุดไม่เกิน 2`,
    !o.error && o.images > lines.length && o.dropped <= 2,
    `ภาพ ${o.images} ข้าม ${o.dropped} จานสี ${o.palUpdates} ${o.error ?? ""}`,
  );
}

// ---------- 168 ④ ใส่เข้า MKV แล้วเล่น ----------
execFileSync(`${T}/mkvmerge.exe`, [
  "-q",
  "-o",
  `${D}/ซับเอฟเฟกต์ (2025).mkv`,
  `${D}/ภาพ.mkv`,
  "--language",
  "0:tha",
  "--track-name",
  "0:PGS เอฟเฟกต์",
  `${D}/fx.sup`,
]);
const info = JSON.parse(execFileSync(`${T}/mkvmerge.exe`, ["-J", `${D}/ซับเอฟเฟกต์ (2025).mkv`]).toString());
check(
  "168 ④ mkvmerge ใส่ .sup เข้า MKV ได้แทร็ก HDMV PGS",
  info.tracks.some((t) => t.type === "subtitles" && /PGS/i.test(t.codec)),
  info.tracks.map((t) => t.codec).join(", "),
);
const before = (await inv("get_settings")).settings;
try {
  await inv("set_settings", { patch: { folders: [win(D)] } });
  const ms = await scan((ms) => ms.some((m) => m.path.includes("ซับเอฟเฟกต์")));
  const m = ms.find((m) => m.path.includes("ซับเอฟเฟกต์"));
  await c.evaluate(`localStorage.setItem("watch-vol","0"); location.reload(); true`);
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  await evp(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ชั้นวางหนัง")
      ?.click(),
  );
  await sleep(1200);
  // ชั้นวางเพิ่งโหลดใหม่ กดครั้งแรกอาจไม่ติด กดซ้ำจนแผงขึ้น (BUGS ข้อ 1296.3)
  for (let i = 0; i < 3; i++) {
    await c.click(`[data-mid="${m.id}"]`);
    if (await waitFor(() => !!document.querySelector("[data-detail-watch]"), 5000)) break;
  }
  await c.clickStill("[data-detail-watch]");
  const ready = await waitFor(() => {
    const b = document.querySelector("[data-wplay]");
    return !!b && b.getAttribute("aria-disabled") !== "true";
  }, 60000);
  const why = await evp(() => {
    const b = document.querySelector("[data-wplay]");
    return {
      ปุ่มเล่น: b ? (b.getAttribute("title") ?? b.getAttribute("aria-label")) : "ไม่มี",
      แผงหนัง: !!document.querySelector("[data-detail-watch]"),
      ข้อความ: (document.querySelector("[data-pageslot=watch]")?.innerText ?? "").slice(0, 200),
    };
  });
  check("168 ④ หน้าดูหนังเปิด MKV ที่ใส่ .sup ได้", ready, ready ? "" : JSON.stringify(why));
  // ภาพตอนปิดซับเทียบตอนเปิดซับ PGS ที่เวลาเดียวกัน
  await inv("mpv_watch_seek", { t: 10.0, exact: true });
  await sleep(1500);
  await inv("mpv_watch_track", { kind: "sub", id: 0 });
  await sleep(800);
  await inv("mpv_dev_shot", { path: win(`${D}/ปิดซับ.png`) });
  await sleep(800);
  const sid = Number((await inv("mpv_dev_props", { names: ["track-list/2/id"] }))[0] ?? 1);
  await inv("mpv_watch_track", { kind: "sub", id: sid || 1 });
  await sleep(1200);
  await inv("mpv_watch_seek", { t: 10.0, exact: true });
  await sleep(1500);
  await inv("mpv_dev_shot", { path: win(`${D}/เปิดซับ.png`) });
  await sleep(800);
  const props = await inv("mpv_dev_props", { names: ["current-tracks/sub/codec", "sid", "current-tracks/sub/lang"] });
  const raw = (p) =>
    execFileSync(`${T}/ffmpeg.exe`, [
      "-v",
      "error",
      "-i",
      p,
      "-vf",
      "scale=320:-2",
      "-frames:v",
      "1",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      "-",
    ]);
  let diff = -1;
  if (existsSync(`${D}/ปิดซับ.png`) && existsSync(`${D}/เปิดซับ.png`)) {
    const a = raw(win(`${D}/ปิดซับ.png`)),
      b = raw(win(`${D}/เปิดซับ.png`));
    diff = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 3)
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) diff++;
  }
  check(
    "168 ④ mpv เล่นแทร็กซับ PGS จาก .sup ที่ส่งออก ภาพตอนเปิดซับต่างจากตอนปิดซับ",
    /pgs/i.test(props[0] ?? "") && diff > 100,
    JSON.stringify({ props, diff }),
  );
  await inv("mpv_watch_pause", { paused: true }).catch(() => {});
  await evp(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ชั้นวางหนัง")
      ?.click(),
  );
  await sleep(800);
} finally {
  await inv("set_settings", { patch: { folders: before.folders } });
  await scan((ms) => !ms.some((m) => m.path.startsWith(win(D))));
  await inv("dev_clear_parked").catch(() => {});
  await c.evaluate("location.reload(); true");
  await sleep(2000);
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
