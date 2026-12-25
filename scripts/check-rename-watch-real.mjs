// ตัวตรวจเปลี่ยนชื่อหนังจากหน้าดูหนังในโปรแกรมจริง (BUGS ข้อ 170.8 ② หนังที่เปิดในหน้าดูหนังเปิดใหม่ที่เวลาเดิมหลังเปลี่ยนชื่อ)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-rename-watch-real.mjs
// หนังทดสอบทำเอง 10 วินาทีใน D:\dev\tmp\ชั้นเทสเปลี่ยนชื่อดูหนัง เปิดในหน้าดูหนัง ไปที่ 6.25 วินาทีแล้วหยุด
// คลิกขวาบนภาพ เลือกเปลี่ยนชื่อหนัง ระหว่างหน้าต่างเปิด mpv ต้องปล่อยไฟล์ พิมพ์ชื่อใหม่แล้วกด Enter
// หลังเปลี่ยนชื่อ ไฟล์บนดิสก์เปลี่ยนชื่อ mpv เปิดไฟล์ชื่อใหม่ และเวลาจริงของ mpv (time-pos) อยู่ที่เดิม
// ตั้งโฟลเดอร์หนังชั่วคราวแล้วคืนเดิม ความดังศูนย์ ไม่แตะหนังจริง
import { mkdirSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const T = "D:/movie-shelf/src-tauri/tools";
const DIR = "D:/dev/tmp/ชั้นเทสเปลี่ยนชื่อดูหนัง";
const win = (p) => p.split("/").join("\\");
const OLD = "ดูแล้วเปลี่ยนชื่อ (2025)",
  NEW = "ชื่อใหม่หลังดู (2025)";
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
execFileSync(`${T}/ffmpeg.exe`, [
  "-hide_banner",
  "-loglevel",
  "error",
  "-y",
  "-f",
  "lavfi",
  "-i",
  "testsrc2=s=1280x720:r=24:d=10",
  "-c:v",
  "libx264",
  "-x264-params",
  "threads=3",
  "-g",
  "48",
  "-pix_fmt",
  "yuv420p",
  `${DIR}/${OLD}.mkv`,
]);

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
const mpvPath = async () => (await inv("mpv_dev_props", { names: ["path"] }))?.[0] ?? null;
const mpvT = async () => (await inv("mpv_state"))?.t ?? null;
const ready = (p) =>
  waitFor(
    (p) => {
      const w = window.__watch();
      const b = document.querySelector("[data-wplay]");
      return w.movie === p && !!b && b.getAttribute("aria-disabled") !== "true";
    },
    60000,
    p,
  );

const before = (await inv("get_settings")).settings;
try {
  await inv("set_settings", { patch: { folders: [win(DIR)] } });
  const ms = await scan((ms) => ms.some((m) => m.path.startsWith(win(DIR))));
  const m = ms.find((x) => x.path.startsWith(win(DIR)));
  check("เตรียม คลังเห็นหนังทดสอบ", !!m, m?.path);
  await c.evaluate(`localStorage.setItem("watch-vol","0"); location.reload(); true`);
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"));
  await nav("ดูหนัง");
  await sleep(400);
  await ev((p, id) => window.__watchOpen(p, id, 1000), m.path, m.id);
  await ready(m.path);
  // ปุ่มเล่นกดได้ก่อน mpv เปิดไฟล์เสร็จ สั่งเลื่อนตอนนั้นคำสั่งหาย รอจน mpv อยู่ที่เวลาเริ่ม 1 วินาทีของไฟล์นี้ก่อน (BUGS ข้อ 1196)
  for (let i = 0; i < 60 && !((await mpvPath()) === m.path && Math.abs(((await mpvT()) ?? 0) - 1) < 0.1); i++)
    await sleep(100);
  await inv("mpv_watch_pause", { paused: true });
  await inv("mpv_watch_seek", { t: 6.25, exact: true });
  await sleep(1200);
  const t0 = await mpvT();
  await waitFor(() => Math.abs(window.__watch().posMs - 6250) < 60, 5000);
  const p0 = await ev(() => window.__watch().posMs);
  check(
    "หน้าดูหนังเปิดหนังแล้วไปที่ 6.25 วินาที หยุดไว้",
    t0 != null && Math.abs(t0 - 6.25) < 0.05 && Math.abs(p0 - 6250) < 60,
    `เวลาของ mpv ${t0} ที่หน้าจอจำ ${p0} ms`,
  );

  // คลิกขวาบนภาพด้วยเมาส์ แล้วเลือกเปลี่ยนชื่อหนัง
  const b = await ev(() => {
    const r = document.querySelector("[data-vframe]").getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: b.x, y: b.y });
  await c.send("Input.dispatchMouseEvent", { type: "mousePressed", x: b.x, y: b.y, button: "right", clickCount: 1 });
  await c.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "right", clickCount: 1 });
  const menu = await waitFor(() => !!document.querySelector('[data-watchmenu] [data-mm="rename"]'), 8000);
  check(
    "คลิกขวาบนภาพขึ้นเมนูที่มีข้อเปลี่ยนชื่อหนัง กดได้",
    menu && (await ev(() => !document.querySelector('[data-mm="rename"]').getAttribute("aria-disabled"))),
    await ev(() => document.querySelector('[data-mm="rename"]')?.title ?? ""),
  );
  await c.click('[data-mm="rename"]');
  const dlg = await waitFor(() => !!document.querySelector("[data-rename-ask=rename] [data-rename] input"), 8000);
  await sleep(800);
  const held = await mpvPath();
  check("หน้าต่างเปลี่ยนชื่อขึ้น และระหว่างนั้น mpv ปล่อยไฟล์หนังแล้ว", dlg && !held, `ไฟล์ที่ mpv เปิดอยู่ ${held}`);
  await setIn("[data-rename-ask] [data-rename] input", NEW);
  await sleep(300);
  await c.click("[data-rename-ask] [data-rename] input");
  await c.key("Enter");
  const closed = await waitFor(() => !document.querySelector("[data-rename-ask]"), 15000);
  const newPath = win(`${DIR}/${NEW}.mkv`);
  check(
    "กด Enter แล้วหน้าต่างปิด ไฟล์หนังบนดิสก์เปลี่ยนชื่อ ไม่เหลือชื่อเดิม",
    closed && existsSync(`${DIR}/${NEW}.mkv`) && !existsSync(`${DIR}/${OLD}.mkv`),
  );
  await ready(newPath);
  // รอให้ mpv เปิดไฟล์ใหม่เสร็จแล้วอ่านเวลาจริง
  let t1 = null,
    p1 = null;
  for (let i = 0; i < 40; i++) {
    p1 = await mpvPath();
    t1 = await mpvT();
    if (p1 && t1 != null) break;
    await sleep(250);
  }
  check(
    "หลังเปลี่ยนชื่อ mpv ของหน้าดูหนังเปิดไฟล์ชื่อใหม่",
    !!p1 && p1.replace(/\//g, "\\").toLowerCase() === newPath.toLowerCase(),
    String(p1),
  );
  check(
    "หลังเปลี่ยนชื่อ เวลาจริงของ mpv อยู่ที่เดิม 6.25 วินาที (ห่างไม่เกินหนึ่งเฟรม)",
    t1 != null && Math.abs(t1 - 6.25) <= 1 / 24 + 0.01,
    `เวลาของ mpv ${t1}`,
  );
  const w1 = await ev(() => {
    const w = window.__watch();
    return { movie: w.movie, pos: w.posMs, playing: w.playing, load: w.load };
  });
  check("หน้าดูหนังจำไฟล์ชื่อใหม่และเวลาเดิม", w1.movie === newPath && Math.abs(w1.pos - 6250) <= 60, JSON.stringify(w1));
  await sleep(1500);
  const t2 = await mpvT();
  console.log(`   หลังเปิดใหม่ ${w1.playing ? "เล่นต่อ" : "หยุดไว้"} · ผ่านไป 1.5 วินาที เวลาของ mpv ${t2}`);
  const lib = (await inv("get_library")).movies.find((x) => x.id === m.id);
  check("คลังจดที่อยู่ใหม่ของหนังเรื่องเดิม", lib?.path === newPath, lib?.path);
} finally {
  await inv("mpv_stop", { unload: true }).catch(() => {});
  await ev(() => window.__watchClose?.()).catch(() => {});
  await inv("set_settings", { patch: { folders: before.folders } });
  await scan((ms) => !ms.some((m) => m.path.startsWith(win(DIR))));
  await inv("dev_clear_parked").catch(() => {});
  await c.evaluate("location.reload(); true");
  await sleep(2000);
  try {
    rmSync(DIR, { recursive: true, force: true });
  } catch (e) {
    console.log("   ลบโฟลเดอร์ทดสอบไม่ได้", String(e).slice(0, 120));
  }
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
