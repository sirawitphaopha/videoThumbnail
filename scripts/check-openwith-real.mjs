// ตัวตรวจเมนูคลิกขวา เปิดเล่นด้วยโปรแกรมอื่น ในโปรแกรมจริง (BUGS ข้อ 164.5 · ROADMAP ข้อ 39)
// คลิกขวาปกบนชั้นวาง เปิดเมนูย่อย เลือกโปรแกรมเล่นจำลอง แล้วดูว่าโปรแกรมได้ที่อยู่ไฟล์หนังจริง
// และคำสั่ง play_movie_with ไม่ยอมรันโปรแกรมที่ไม่อยู่ในรายการโปรแกรมเล่นของเครื่อง
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-openwith-real.mjs
// โปรแกรมเล่นจำลอง D:\dev\tmp\fakeplayer\vlc-fake.exe จดข้อโต้แย้งลง args.txt · สร้างเองแบบไม่มีหน้าต่าง เดิมเป็น .cmd หน้าต่างดำเด้ง (BUGS ข้อ 822 840.2)
// หนังทดสอบลอกไป D:\dev\tmp\ชั้นเทสเปิดด้วย ตั้งเป็นโฟลเดอร์หนังกับโปรแกรมเล่นชั่วคราว คืนค่าตั้งเดิมแล้วลบโฟลเดอร์ตอนจบ
import { mkdirSync, rmSync, copyFileSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const FAKE = "D:\\dev\\tmp\\fakeplayer",
  PLAYER = `${FAKE}\\vlc-fake.exe`,
  ARGS = `${FAKE}\\args.txt`;
const DIR = "D:\\dev\\tmp\\ชั้นเทสเปิดด้วย",
  MOV = `${DIR}\\เปิดด้วย (2025).mkv`;
mkdirSync(FAKE, { recursive: true });
const SRC = `${FAKE}\\vlc-fake.cs`;
writeFileSync(
  SRC,
  `class P { static void Main(string[] a) { System.IO.File.WriteAllText(@"${ARGS}", string.Join(System.Environment.NewLine, a)); } }`,
);
execFileSync(
  "C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe",
  ["/nologo", "/target:winexe", `/out:${PLAYER}`, SRC],
  { windowsHide: true },
);
rmSync(ARGS, { force: true });
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
copyFileSync("D:\\dev\\tmp\\ชั้นเทสเฟรมพิเศษ\\DVD จอกว้าง (2025).mkv", MOV);
const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const inv = (cmd, a = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).then((r) => r, (e) => ({ error: String(e) }))`,
  );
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
const before = (await inv("get_settings")).settings;
try {
  await inv("set_settings", {
    patch: { folders: [DIR], players: [...(before.players ?? []).filter((p) => p !== PLAYER), PLAYER] },
  });
  await inv("scan_library");
  let m = null;
  for (let i = 0; i < 100 && !m; i++) {
    const r = await inv("get_library");
    m = !r.scanning ? r.movies.find((x) => x.path === MOV) : null;
    if (!m) await sleep(300);
  }
  const list = await inv("list_players");
  const fake = (list.players ?? []).find((p) => p.path.toLowerCase() === PLAYER.toLowerCase());
  check("โปรแกรมเล่นจำลองขึ้นในรายการโปรแกรมเล่นของเครื่อง", !!fake?.exists, JSON.stringify(fake ?? null).slice(0, 160));
  await c.evaluate("location.reload(); true");
  await sleep(2500);
  await waitFor(() => !!document.querySelector("[data-navbar]"), 30000);
  await ev(() =>
    [...document.querySelectorAll("[data-navbar] button")]
      .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ชั้นวางหนัง")
      ?.click(),
  );
  await waitFor((i) => !!document.querySelector(`[data-mid="${i}"]`), 15000, m?.id);
  // คลิกขวาที่ปกด้วยเมาส์จริง
  const b = await ev((i) => {
    const r = document.querySelector(`[data-mid="${i}"]`).getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 3 };
  }, m.id);
  await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: b.x, y: b.y });
  await c.send("Input.dispatchMouseEvent", { type: "mousePressed", x: b.x, y: b.y, button: "right", clickCount: 1 });
  await c.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x, y: b.y, button: "right", clickCount: 1 });
  const menu = await waitFor(() => !!document.querySelector('[data-ctxmenu="shelf"] [data-mm="playWith"]'), 8000);
  check("คลิกขวาปกขึ้นเมนูที่มีข้อ เปิดเล่นด้วยโปรแกรมอื่น", menu);
  // รายการโปรแกรมเล่นหาในเครื่องตอนเปิดเมนูครั้งแรก ระหว่างนั้นข้อนี้กดไม่ได้และบอกว่ากำลังหา
  const ready = await waitFor(() => {
    const b = document.querySelector('[data-mm="playWith"]');
    return !!b && b.getAttribute("aria-disabled") !== "true";
  }, 20000);
  check(
    "ข้อ เปิดเล่นด้วยโปรแกรมอื่น กดได้หลังหาโปรแกรมเล่นเสร็จ",
    ready,
    await ev(() => document.querySelector('[data-mm="playWith"]')?.title ?? ""),
  );
  await ev(() => document.querySelector('[data-mm="playWith"]')?.click());
  await sleep(400);
  const subs = await ev(() => [...document.querySelectorAll('[data-mm^="with:"]')].map((x) => x.dataset.mm));
  const id = subs.find((s) => /vlc-fake/i.test(s));
  check("เมนูย่อยมีโปรแกรมเล่นจำลอง", !!id, JSON.stringify(subs));
  // รหัสมีที่อยู่ไฟล์ แบ็กสแลชในตัวเลือก CSS หายไป หาไม่เจอ จึงเทียบค่าตรง ๆ
  if (id) await ev((id) => [...document.querySelectorAll("[data-mm]")].find((x) => x.dataset.mm === id)?.click(), id);
  for (let i = 0; i < 40 && !existsSync(ARGS); i++) await sleep(250);
  await sleep(500);
  const got = existsSync(ARGS) ? readFileSync(ARGS, "utf8").trim() : "";
  check("เลือกแล้วโปรแกรมเล่นได้ที่อยู่ไฟล์หนังที่คลิก ชื่อไทยครบทุกตัว", got.split(/\r?\n/).includes(MOV), got.slice(0, 120));
  const menuGone = await ev(() => !document.querySelector('[data-ctxmenu="shelf"]'));
  check("เลือกแล้วเมนูปิดเอง", menuGone);
  // โปรแกรมที่ไม่อยู่ในรายการ ต้องไม่รัน
  const bad = await inv("play_movie_with", { path: MOV, player: "C:\\Windows\\System32\\whoami.exe" });
  check(
    "play_movie_with ไม่รันโปรแกรมที่ไม่อยู่ในรายการโปรแกรมเล่น บอกเหตุผลเป็นภาษาไทย",
    /ไม่อยู่ในรายการ/.test(bad?.error ?? ""),
    bad?.error ?? JSON.stringify(bad),
  );
  const notMovie = await inv("play_movie_with", { path: PLAYER, player: PLAYER });
  check(
    "play_movie_with ไม่เปิดไฟล์ที่ไม่ใช่หนังหรือเสียง",
    /เฉพาะไฟล์หนัง/.test(notMovie?.error ?? ""),
    notMovie?.error ?? JSON.stringify(notMovie),
  );
} finally {
  await ev(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))).catch(
    () => {},
  );
  await inv("set_settings", { patch: { folders: before.folders, players: before.players } });
  await inv("scan_library");
  for (let i = 0; i < 100; i++) {
    const r = await inv("get_library");
    if (!r.scanning && !r.movies.some((x) => x.path.startsWith(DIR))) break;
    await sleep(300);
  }
  await inv("dev_clear_parked").catch(() => {});
  await c.evaluate("location.reload(); true");
  await sleep(1500);
  rmSync(DIR, { recursive: true, force: true });
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
