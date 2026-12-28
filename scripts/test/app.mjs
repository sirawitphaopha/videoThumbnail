// เปิดปิดโปรแกรมกับเก็บข้อมูลจริงของพี่กันระหว่างรันตัวตรวจ (BUGS ข้อ 852)
// ต้องรันจากแท็บ Terminal · ในแอป Claude โฟลเดอร์ AppData เป็นสำเนาส่วนตัว สำรองแล้วได้คนละชุดกับของจริง
// ใช้: node scripts/test/app.mjs restore   คืนข้อมูลที่สำรองไว้ล่าสุด ต้องปิดโปรแกรมก่อน
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { connect, sleep } from "../lib/cdp-client.mjs";
import { ROOT } from "../lib/edited-files.mjs";

/** ผลเทส เวลา และข้อมูลสำรอง ไม่ขึ้น git */
export const OUT = process.env.TEST_OUT ?? join(ROOT, "test-media/ผลเทส");
/** มีไฟล์นี้ แปลว่าข้อมูลจริงชุดที่สำรองไว้ยังไม่ได้คืน ห้ามสำรองทับ */
const PENDING = join(OUT, "ยังไม่คืนข้อมูลจริง");
const KEEP = join(OUT, "ข้อมูลจริง"),
  DATA = process.env.TEST_DATA ?? join(process.env.APPDATA ?? "", "com.pkh.medikammer");
const invoke = (cmd, args = {}) => `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`;
const json = (f) => JSON.parse(readFileSync(f, "utf8").replace(/^\uFEFF/, ""));
const filesIn = (d) =>
  existsSync(d)
    ? readdirSync(d, { withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => e.name)
    : [];

export const processOpen = () =>
  /medikammer\.exe/i.test(
    spawnSync("tasklist", ["/FI", "IMAGENAME eq medikammer.exe"], { encoding: "latin1", windowsHide: true }).stdout,
  );

export async function reachable() {
  const c = await connect({ guard: false }).catch(() => null);
  c?.close();
  return !!c;
}

/** เซิร์ฟเวอร์หน้าจอของโหมดพัฒนาเปิดอยู่ไหม */
const devRunning = () =>
  fetch("http://localhost:1420/").then(
    () => true,
    () => false,
  );

async function withApp(fn) {
  const c = await connect({ guard: false });
  try {
    return await fn(c);
  } finally {
    c.close();
  }
}

function startDev(built) {
  return spawn(
    "powershell.exe",
    [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      join(ROOT, "scripts/dev-app.ps1"),
      "-Front",
      ...(built ? ["-Built"] : []),
    ],
    {
      cwd: ROOT,
      stdio: "ignore",
      windowsHide: true,
    },
  );
}
const REAL = {
  reachable,
  devRunning,
  processOpen,
  start: startDev,
  sleep,
  kill: (pid) => spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }),
};

/** เปิดโปรแกรมเอง ได้ตัวปิดกลับไป · เปิดอยู่แล้วใช้ตัวนั้นและไม่ปิดให้ · built คือสร้างตัวจริงแล้วเปิด · sys ใส่แทนได้ตอนเทส */
export async function openApp({ built = false, log = console.log, sys = REAL } = {}) {
  const theirs = { mine: false, close: async () => {} };
  if (!built && (await sys.reachable())) return theirs;
  // โหมดพัฒนาเปิดอยู่แล้วในแท็บอื่นแต่กำลังสร้างใหม่ รอตัวนั้น เปิดซ้อนแล้วปิดไม่หมด (BUGS ข้อ 852.1)
  if (!built && (await sys.devRunning())) {
    log("โปรแกรมในแท็บอื่นกำลังสร้างใหม่ รอให้ขึ้น");
    for (let i = 0; i < 600; i++) {
      if (await sys.reachable()) return theirs;
      await sys.sleep(1000);
    }
  }
  if (sys.processOpen() || (await sys.devRunning())) throw new Error("มีโปรแกรมเปิดอยู่ในแท็บอื่น ปิดก่อนแล้วสั่งใหม่");
  log("เปิดโปรแกรม รอสร้างให้เสร็จ");
  const p = sys.start(built);
  const close = async () => {
    sys.kill(p.pid);
    for (let i = 0; i < 40 && sys.processOpen(); i++) await sys.sleep(250);
  };
  for (let i = 0; i < 900; i++) {
    if (p.exitCode !== null) throw new Error(`เปิดโปรแกรมไม่สำเร็จ รหัส ${p.exitCode}`);
    if (await sys.reachable()) return { mine: true, close };
    await sys.sleep(1000);
  }
  await close();
  throw new Error("เปิดโปรแกรมเกิน 15 นาทีแล้วยังไม่ขึ้น");
}

/** สำรองข้อมูลจริงก่อนเทส · เห็นคนละชุดกับที่โปรแกรมใช้ ไม่ยอมเริ่ม */
export async function backup(getLive = () => withApp((c) => c.evaluate(invoke("get_settings")))) {
  if (existsSync(PENDING))
    throw new Error("ข้อมูลจริงจากรอบก่อนยังไม่ได้คืน ปิดโปรแกรมแล้วสั่ง node scripts/test/app.mjs restore ก่อน");
  const live = await getLive();
  const onDisk = json(join(DATA, "settings.json"));
  if (JSON.stringify(onDisk.folders) !== JSON.stringify(live.settings.folders))
    throw new Error("ไฟล์ข้อมูลที่เห็นไม่ใช่ชุดที่โปรแกรมใช้ ต้องสั่งจากแท็บ Terminal");
  mkdirSync(KEEP, { recursive: true });
  for (const n of filesIn(DATA)) copyFileSync(join(DATA, n), join(KEEP, n));
  writeFileSync(join(OUT, "ค่าตั้งจริง.json"), JSON.stringify(live.settings));
  writeFileSync(PENDING, "");
}

/** คืนค่าตั้งก่อนตัวตรวจทุกไฟล์ ตัวก่อนหน้าล้มกลางทางทิ้งค่าปลอมไว้ได้ · test คือเติมโฟลเดอร์หนังทดสอบ */
export async function resetSettings({ test = true } = {}) {
  const real = json(join(OUT, "ค่าตั้งจริง.json"));
  const extra = test ? ["D:\\dev\\tmp\\ชั้นทดสอบ\\หนัง", "D:\\dev\\tmp\\ชั้นเสียงซับ"].filter((d) => existsSync(d)) : [];
  const want = { ...real, folders: [...new Set([...real.folders, ...extra])] };
  await withApp(async (c) => {
    const now = (await c.evaluate(invoke("get_settings"))).settings;
    const patch = Object.fromEntries(
      Object.entries(want).filter(([k, v]) => k in now && JSON.stringify(now[k]) !== JSON.stringify(v)),
    );
    if (Object.keys(patch).length) await c.evaluate(`${invoke("set_settings", { patch })}.then(() => true)`);
    if ("folders" in patch || "adultFolders" in patch) {
      await c.evaluate(`${invoke("scan_library")}.then(() => true, () => true)`);
    }
    // ตัวก่อนหน้าคืนโฟลเดอร์เองแล้วปิดไปทั้งที่ชั้นวางยังสแกน ตัวถัดไปหาหนังทดสอบไม่เจอ รอให้ครบก่อน (BUGS ข้อ 1298)
    // สแกนคลังจริงทั้งไดรฟ์ใช้ 40 วินาทีขึ้นไป รอได้ถึงห้านาที ครบเมื่อไหร่ไปต่อทันที
    const has = (l) => extra.every((d) => l.movies.some((m) => m.path.startsWith(d)));
    for (let i = 0; i < 1000; i++) {
      const l = await c.evaluate(invoke("get_library"));
      if (!l.scanning && has(l)) break;
      // สแกนจบแล้วยังไม่มีหนังทดสอบ สั่งสแกนใหม่
      if (!l.scanning && i % 20 === 19) await c.evaluate(`${invoke("scan_library")}.then(() => true, () => true)`);
      await sleep(300);
    }
    // หน้าจอจำค่าชุดเก่าไว้ในตัว ต้องโหลดใหม่
    await c.evaluate("location.hash = ''; location.reload(); true").catch(() => {});
    await sleep(2000);
    for (let i = 0; i < 60; i++) {
      if (await c.evaluate("document.querySelectorAll('[data-navbar] button').length > 0").catch(() => false)) break;
      await sleep(300);
    }
  });
}

/** ข้อมูลจริงต่างจากที่สำรองไว้ไหม · บอกชื่อไฟล์กับช่อง ไม่พิมพ์ชื่อเรื่อง */
export function dataChanged() {
  const out = [];
  for (const n of filesIn(KEEP).filter((x) => x.endsWith(".json"))) {
    const a = json(join(KEEP, n)),
      b = existsSync(join(DATA, n)) ? json(join(DATA, n)) : {};
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
      (k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]),
    );
    if (keys.length) out.push(`${n} ช่อง ${keys.slice(0, 8).join(" ")}`);
  }
  if (!out.length) rmSync(PENDING, { force: true });
  return out;
}

/** คืนทุกไฟล์ ปิดโปรแกรมก่อน ไม่งั้นโปรแกรมเขียนทับกลับ */
export function restore(open = processOpen) {
  if (open()) throw new Error("โปรแกรมยังเปิดอยู่ ไม่คืน");
  const names = filesIn(KEEP);
  if (!names.length) throw new Error("ไม่มีข้อมูลที่สำรองไว้");
  for (const n of names) copyFileSync(join(KEEP, n), join(DATA, n));
  const left = dataChanged();
  if (left.length) throw new Error(`คืนแล้วยังไม่ตรง ${left.join(" | ")}`);
  return names.length;
}

/** จบการเทส คืนข้อมูลจริง · คืนไม่ได้ต้องขึ้นว่าตก ไม่ล้มกลางทางและไม่ผ่านเงียบ ๆ (BUGS ข้อ 852.1) */
export function settle(mine, note, { open = processOpen, log = console.log } = {}) {
  try {
    const diff = dataChanged();
    if (!diff.length) return;
    if (!mine) throw new Error(`โปรแกรมเปิดอยู่ก่อนเทส จึงยังคืนไม่ได้ ต่างที่ ${diff.join(" | ")}`);
    restore(open);
    log(`คืนข้อมูลจริงแล้ว ตัวตรวจทำให้ต่างไป ${diff.join(" | ")}`);
  } catch (e) {
    note("คืนข้อมูลจริง", false, `${e.message} · ปิดโปรแกรม สั่ง node scripts/test/app.mjs restore แล้วเปิดโปรแกรมคืน`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] !== "restore") {
    console.log("ใช้: node scripts/test/app.mjs restore");
    process.exit(2);
  }
  console.log(`คืนข้อมูลจริงแล้ว ${restore()} ไฟล์`);
}
