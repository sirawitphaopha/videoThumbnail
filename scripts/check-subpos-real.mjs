// ตัวตรวจตำแหน่งซับในภาพเฟรมเทียบกับตอนเล่นในโปรแกรมจริง (BUGS ข้อ 170.2 ⑧ ตำแหน่งซับตรงกับตอนเล่น)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-subpos-real.mjs
// ภาพตอนเล่นถ่ายจาก mpv ของหน้าดูหนัง (mpv_still ถ่ายภาพที่ mpv วาดพร้อมซับ) ภาพเฟรมคือไฟล์ที่หน้าเฟรมบันทึกพร้อมซับ
// หาตำแหน่งซับจากจุดที่ต่างระหว่างภาพมีซับกับภาพไม่มีซับของตัววาดเดียวกัน แล้วเทียบขอบเขตเป็นสัดส่วนของกว้างสูง
// หนังทดสอบใน D:\dev\tmp\ชั้นเทสตำแหน่งซับ ทำเอง ① พื้นสีเรียบ 1920 × 1080 ซับ ASS สามบรรทัด ล่างกลาง มุมบนซ้ายด้วย \pos ขวากลางด้วย \an6\pos
// ② ลอกหนังซับรูป (PGS ไทย VobSub อังกฤษ) จากชุดทดสอบ · ตั้งโฟลเดอร์หนังชั่วคราวแล้วคืนเดิม ความดังศูนย์ ไม่แตะหนังจริง
import { mkdirSync, copyFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const T = "D:/movie-shelf/src-tauri/tools";
const DIR = "D:/dev/tmp/ชั้นเทสตำแหน่งซับ";
const win = (p) => p.split("/").join("\\");
rmSync(DIR, { recursive: true, force: true });
mkdirSync(`${DIR}/ภาพ`, { recursive: true });
const ASSF = `${DIR}/ตำแหน่ง.ass`,
  RAWV = `${DIR}/พื้น.mkv`,
  POS = `${DIR}/ตำแหน่งซับ (2025).mkv`,
  PIC = `${DIR}/ซับรูป (2024).mkv`;
writeFileSync(
  ASSF,
  `\ufeff[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Tahoma,64,&H0000FFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,3,0,2,40,40,60,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,0:00:08.00,Default,,0,0,0,,ทดสอบตำแหน่งซับ Bottom
Dialogue: 0,0:00:00.00,0:00:08.00,Default,,0,0,0,,{\\an7\\pos(120,90)}มุมบนซ้าย TL
Dialogue: 0,0:00:00.00,0:00:08.00,Default,,0,0,0,,{\\an6\\pos(1800,540)}ขวากลาง R
`,
);
execFileSync(`${T}/ffmpeg.exe`, [
  "-hide_banner",
  "-loglevel",
  "error",
  "-y",
  "-f",
  "lavfi",
  "-i",
  "color=c=0x203040:s=1920x1080:r=24:d=8",
  "-c:v",
  "libx264",
  "-x264-params",
  "threads=3",
  "-pix_fmt",
  "yuv420p",
  RAWV,
]);
execFileSync(`${T}/mkvmerge.exe`, ["-q", "-o", POS, RAWV, "--language", "0:tha", ASSF]);
rmSync(RAWV);
rmSync(ASSF);
copyFileSync("D:/movie-shelf/test-media/สร้าง/เสียงซับ/ซับรูป (2024).mkv", PIC);

const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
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
const waitFor = async (f, ms = 20000, ...a) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await ev(f, ...a).catch(() => false)) return true;
    await sleep(150);
  }
  return false;
};
const nav = (t) =>
  ev(
    (t) =>
      [...document.querySelectorAll("[data-navbar] button")]
        .find((x) => x.querySelector(".navtxt")?.textContent.trim() === t)
        ?.click(),
    t,
  );
const scan = async (ok) => {
  await inv("scan_library");
  for (let i = 0; i < 150; i++) {
    const r = await inv("get_library");
    if (!r.scanning && ok(r.movies)) return r.movies;
    await sleep(400);
  }
  return (await inv("get_library")).movies;
};
const setIn = (sel, v) =>
  ev(
    (sel, v) => {
      const el = document.querySelector(sel);
      const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      s.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return el.value;
    },
    sel,
    v,
  );
const saveNow = async () => {
  await ev(() => {
    window.__lastGrabSave = null;
  });
  await c.click("[data-gvsave]");
  await waitFor(() => !!window.__lastGrabSave, 30000);
  return ev(() => window.__lastGrabSave?.[0] ?? null);
};
const pickFmt = async (label) => {
  await c.click("[data-gview] [data-gfmt] .dd");
  await sleep(300);
  await ev(
    (l) =>
      [...document.querySelectorAll("[role=option], .ddopt")].find((x) => x.textContent.trim().startsWith(l))?.click(),
    label,
  );
  await sleep(400);
};

// ภาพเป็นจุดสี rgb24 พร้อมขนาด
const img = (p) => {
  const info = execFileSync(`${T}/ffprobe.exe`, [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "stream=width,height",
    "-of",
    "csv=p=0",
    p,
  ])
    .toString()
    .trim()
    .split(",")
    .map(Number);
  const buf = execFileSync(
    `${T}/ffmpeg.exe`,
    ["-v", "error", "-i", p, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
    { maxBuffer: 64 << 20 },
  );
  return { w: info[0], h: info[1], buf };
};
// ขอบเขตของจุดที่ต่างกันเกินเกณฑ์ แยกตามช่วงของภาพ (สัดส่วน x0 y0 x1 y1) คืนเป็นสัดส่วนของกว้างสูง
const boxes = (a, b, regions) => {
  if (a.w !== b.w || a.h !== b.h) return null;
  const out = regions.map(() => ({ x0: 1e9, y0: 1e9, x1: -1, y1: -1, n: 0 }));
  for (let y = 0; y < a.h; y++)
    for (let x = 0; x < a.w; x++) {
      const i = (y * a.w + x) * 3;
      if (
        Math.abs(a.buf[i] - b.buf[i]) + Math.abs(a.buf[i + 1] - b.buf[i + 1]) + Math.abs(a.buf[i + 2] - b.buf[i + 2]) <=
        90
      )
        continue;
      const fx = x / a.w,
        fy = y / a.h;
      regions.forEach((r, k) => {
        if (fx >= r[0] && fx < r[2] && fy >= r[1] && fy < r[3]) {
          const o = out[k];
          o.n++;
          o.x0 = Math.min(o.x0, x);
          o.y0 = Math.min(o.y0, y);
          o.x1 = Math.max(o.x1, x);
          o.y1 = Math.max(o.y1, y);
        }
      });
    }
  return out.map((o) =>
    o.n ? { n: o.n, x0: o.x0 / a.w, y0: o.y0 / a.h, x1: (o.x1 + 1) / a.w, y1: (o.y1 + 1) / a.h } : null,
  );
};
const pct = (v) => (v * 100).toFixed(2);
const show = (b) => (b ? `ซ้าย ${pct(b.x0)} บน ${pct(b.y0)} ขวา ${pct(b.x1)} ล่าง ${pct(b.y1)} (%)` : "ไม่เจอ");
// ต่างกันไม่เกิน tol ของกว้างหรือสูงทุกขอบ
const near = (p, q, tol) => !!p && !!q && ["x0", "y0", "x1", "y1"].every((k) => Math.abs(p[k] - q[k]) <= tol);
const msOf = (path) => {
  const m = /(\d\d)-(\d\d)-(\d\d)\.(\d{3}) frame /.exec(path);
  return m ? ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000 + +m[4] : null;
};

// หน้าเฟรม เปิดผ่านหน้าดูหนัง เลือกช่วง ดูเฟรม แล้วบันทึกแบบไม่มีซับกับมีซับ
const grabPair = async (m, a, b, idx, track) => {
  await nav("ดูหนัง");
  await sleep(400);
  await ev((p, id) => window.__watchOpen(p, id, 1000), m.path, m.id);
  await waitFor(
    (p) => {
      const w = window.__watch();
      const b = document.querySelector("[data-wplay]");
      return w.movie === p && !!b && b.getAttribute("aria-disabled") !== "true";
    },
    60000,
    m.path,
  );
  await waitFor(() => !document.querySelector(".toast"), 8000);
  await c.click("[data-wgrab]");
  await waitFor(() => !!document.querySelector("[data-rangedlg] [data-range-a]"), 15000);
  await setIn("[data-range-a]", a);
  await setIn("[data-range-b]", b);
  await sleep(300);
  await c.click("[data-rangego]");
  await sleep(400);
  await waitFor(() => !window.__grab().thumbBusy && Object.keys(window.__grab().thumbs).length > 0, 60000);
  const keys = await ev(() =>
    Object.keys(window.__grab().thumbs)
      .map(Number)
      .sort((a, b) => a - b),
  );
  await ev((n) => window.__setGrab({ view: n, subTrack: null }), keys[idx]);
  await waitFor(() => {
    const i = document.querySelector("img[data-gvimg]");
    return i?.dataset.gvimg === "full" && i.complete && i.naturalWidth > 0;
  }, 60000);
  await pickFmt("PNG");
  const plain = await saveNow();
  await ev((id) => window.__setGrab({ subTrack: id }), track);
  await waitFor(() => {
    const s = document.querySelector("[data-gvsub]");
    return !!s && s.complete && s.naturalWidth > 0;
  }, 30000);
  const withSub = await saveNow();
  return { plain: plain?.path, sub: withSub?.path, ms: msOf(withSub?.path ?? "") };
};
// ภาพที่ mpv ของหน้าดูหนังวาด ที่เวลาเดียวกัน ไม่มีซับกับมีซับแทร็กที่ sid
const mpvPair = async (ms, sid, tag) => {
  await nav("ดูหนัง");
  await sleep(800);
  await inv("mpv_watch_pause", { paused: true });
  await inv("mpv_watch_seek", { t: ms / 1000 + 0.01, exact: true });
  await sleep(900);
  await inv("mpv_watch_track", { kind: "sub", id: 0 });
  await sleep(600);
  const a = `${DIR}/ภาพ/${tag} mpv ไม่มีซับ.png`,
    b = `${DIR}/ภาพ/${tag} mpv มีซับ.png`;
  copyFileSync(await inv("mpv_still"), a);
  await inv("mpv_watch_track", { kind: "sub", id: sid });
  await sleep(900);
  copyFileSync(await inv("mpv_still"), b);
  return { plain: a, sub: b };
};

const before = (await inv("get_settings")).settings;
try {
  await inv("set_settings", { patch: { folders: [win(DIR)] } });
  const ms = await scan((ms) => ms.filter((m) => m.path.startsWith(win(DIR))).length >= 2);
  const pos = ms.find((m) => m.path.includes("ตำแหน่งซับ")),
    pic = ms.find((m) => m.path.includes("ซับรูป"));
  check("เตรียม คลังเห็นหนังทดสอบตำแหน่งซับกับหนังซับรูป", !!pos && !!pic, ms.map((m) => m.name).join(" | "));
  await c.evaluate(
    `localStorage.setItem("watch-vol","0"); localStorage.setItem("grab-div","1"); location.reload(); true`,
  );
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"));

  // ---------- ซับ ASS สามตำแหน่ง ----------
  const g = await grabPair(pos, "0:02", "0:03", 5, "f:1");
  const mp = await mpvPair(g.ms ?? 2200, 1, "ASS");
  const gi = { a: img(g.plain), b: img(g.sub) },
    mi = { a: img(mp.plain), b: img(mp.sub) };
  console.log(`   ภาพเฟรม ${gi.a.w} × ${gi.a.h} เวลา ${g.ms} ms · ภาพจาก mpv ${mi.a.w} × ${mi.a.h}`);
  const R = [
    [0, 0, 0.5, 0.4],
    [0.6, 0.3, 1, 0.7],
    [0.1, 0.75, 0.9, 1],
  ];
  const gb = boxes(gi.a, gi.b, R),
    mb = boxes(mi.a, mi.b, R);
  const names = ["มุมบนซ้าย \\an7\\pos(120,90)", "ขวากลาง \\an6\\pos(1800,540)", "ล่างกลาง ตามสไตล์ MarginV 60"];
  names.forEach((nm, k) => {
    console.log(`   ${nm}\n     ภาพเฟรม ${show(gb?.[k])}\n     ตอนเล่น  ${show(mb?.[k])}`);
    check(
      `170.2 ⑧ ซับ ASS ${nm} ในภาพเฟรมอยู่ตำแหน่งเดียวกับตอนเล่น ทุกขอบห่างไม่เกิน 0.5% ของภาพ`,
      near(gb?.[k], mb?.[k], 0.005),
    );
  });
  // จุดยึดของ \pos ต้องตรงตามที่สั่งในทั้งสองภาพ (ขอบซ้ายบนของบรรทัดมุมบนซ้ายราว 120/1920 90/1080 ขอบขวาของบรรทัดขวากลางราว 1800/1920)
  check(
    "170.2 ⑧ ขอบซ้ายของบรรทัด \\pos(120,90) อยู่ราว 6.25% ของกว้างทั้งสองภาพ (ห่างไม่เกิน 0.6%)",
    !!gb?.[0] && !!mb?.[0] && Math.abs(gb[0].x0 - 120 / 1920) < 0.006 && Math.abs(mb[0].x0 - 120 / 1920) < 0.006,
    `${pct(gb?.[0]?.x0 ?? 0)} กับ ${pct(mb?.[0]?.x0 ?? 0)}`,
  );
  check(
    "170.2 ⑧ ขอบขวาของบรรทัด \\an6\\pos(1800,540) อยู่ราว 93.75% ของกว้างทั้งสองภาพ (ห่างไม่เกิน 0.6%)",
    !!gb?.[1] && !!mb?.[1] && Math.abs(gb[1].x1 - 1800 / 1920) < 0.006 && Math.abs(mb[1].x1 - 1800 / 1920) < 0.006,
    `${pct(gb?.[1]?.x1 ?? 0)} กับ ${pct(mb?.[1]?.x1 ?? 0)}`,
  );

  // ---------- ซับภาพ PGS กับ VobSub ----------
  for (const [track, sid, label] of [
    ["f:2", 1, "PGS ไทย"],
    ["f:3", 2, "VobSub อังกฤษ"],
  ]) {
    const gp = await grabPair(pic, "0:03", "0:04", 10, track);
    const pm = await mpvPair(gp.ms ?? 3400, sid, label);
    const ga = img(gp.plain),
      gs = img(gp.sub),
      ma = img(pm.plain),
      ms2 = img(pm.sub);
    const whole = [[0, 0, 1, 1]];
    const b1 = boxes(ga, gs, whole)?.[0],
      b2 = boxes(ma, ms2, whole)?.[0];
    console.log(
      `   ${label} ภาพเฟรม ${ga.w} × ${ga.h} เวลา ${gp.ms} ms ภาพจาก mpv ${ma.w} × ${ma.h}\n     ภาพเฟรม ${show(b1)}\n     ตอนเล่น  ${show(b2)}`,
    );
    check(`170.2 ⑧ ซับภาพ ${label} ในภาพเฟรมอยู่ตำแหน่งเดียวกับตอนเล่น ทุกขอบห่างไม่เกิน 1% ของภาพ`, near(b1, b2, 0.01));
  }
} finally {
  await inv("mpv_watch_pause", { paused: true }).catch(() => {});
  await inv("set_settings", { patch: { folders: before.folders } });
  await scan((ms) => !ms.some((m) => m.path.startsWith(win(DIR))));
  await inv("dev_clear_parked").catch(() => {});
  await c.evaluate("location.reload(); true");
  await sleep(2000);
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ · ภาพที่ใช้เทียบอยู่ ${win(DIR)}\\ภาพ กับโฟลเดอร์ frames ของหนังทดสอบ`);
c.close();
process.exit(fail ? 1 : 0);
