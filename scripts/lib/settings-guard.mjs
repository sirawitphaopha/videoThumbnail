// คืนค่าตั้งที่ตัวตรวจเปลี่ยน โฟลเดอร์หนังกับมุมมองชั้นวาง (BUGS ข้อ 743)
// ตัวตรวจเก่า 16 ตัวตั้งโฟลเดอร์ทดสอบทับโฟลเดอร์จริงแล้วไม่คืน ชั้นวางของพี่กันว่าง · cdp-client.mjs เรียก guardSettings ตอนต่อโปรแกรม · ตัวเฝ้าอยู่ settings-watch.mjs
// ตัวเฝ้าเป็นโปรเซสแยก รอตัวตรวจจบแล้วเทียบค่า ต่างค่อยคืน จึงคืนได้แม้ตัวตรวจพังกลางทางหรือโดนหมดเวลา
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const KEYS = [
  "folders",
  "adultFolders",
  "coverOrient",
  "coverSize",
  "viewMode",
  "javView",
  "spineSort",
  "dvdCase",
  "dvdShelf",
  "tone",
];
const WATCH = fileURLToPath(new URL("./settings-watch.mjs", import.meta.url));
export const DIR = join(tmpdir(), "movie-shelf-guard");
export const fileOf = (port) => join(DIR, `settings-${port}.json`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const pick = (s) => Object.fromEntries(KEYS.map((k) => [k, s[k]]));
const read = (evaluate) =>
  evaluate("window.__TAURI_INTERNALS__.invoke('get_settings').then((r) => r.settings)").then(pick);

/** คืนเฉพาะช่องที่ต่าง แล้วให้ชั้นวางอ่านโฟลเดอร์ใหม่ · ได้รายชื่อช่องที่คืน */
export async function restore(evaluate, before) {
  const now = await read(evaluate),
    diff = KEYS.filter((k) => JSON.stringify(now[k]) !== JSON.stringify(before[k]));
  if (!diff.length) return diff;
  const patch = Object.fromEntries(diff.map((k) => [k, before[k]]));
  await evaluate(`window.__TAURI_INTERNALS__.invoke('set_settings', { patch: ${JSON.stringify(patch)} })`);
  await evaluate("location.reload()").catch(() => {});
  if (diff.includes("folders") || diff.includes("adultFolders")) {
    await sleep(2500);
    await evaluate("window.__TAURI_INTERNALS__.invoke('scan_library')").catch(() => {});
  }
  return diff;
}

/** จำค่าตอนเริ่ม แล้วปล่อยตัวเฝ้า · รอบก่อนยังคืนไม่เสร็จให้รอ ไม่งั้นจำค่าทดสอบเป็นค่าจริง */
export async function guardSettings(evaluate, port) {
  const file = fileOf(port);
  for (let i = 0; i < 60 && existsSync(file); i++) {
    const { watcher, owner } = JSON.parse(readFileSync(file, "utf8"));
    if (owner === process.pid) return; // ตัวตรวจเดิมต่อซ้ำ
    if (!alive(watcher)) break;
    if (alive(owner)) return; // มีตัวตรวจอื่นต่ออยู่ ตัวเฝ้าของตัวนั้นดูแลให้แล้ว
    await sleep(250);
  }
  const left = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).before : null;
  if (left) await restore(evaluate, left);
  const before = left ?? (await read(evaluate).catch(() => null));
  if (!before?.folders) return;
  mkdirSync(DIR, { recursive: true });
  // ShowWindow 0 ซ่อนหน้าต่าง ไม่ใส่แล้วเทสหนึ่งตัวเด้งหน้าต่างดำขึ้นจอหนึ่งบาน (BUGS ข้อ 822)
  // ให้ Windows เปิดตัวเฝ้า ไม่ใช่ลูกของตัวตรวจ · เปิดเป็นลูกแล้วตัวตรวจโดนตัดเวลา ตัวเฝ้าโดนปิดตามไปด้วย ค่าไม่ได้คืน
  // Windows เปิดให้แล้วตัวเฝ้าได้โฟลเดอร์ชั่วคราวตั้งต้น ไม่ใช่ของตัวตรวจ หาไฟล์ค่าเดิมไม่เจอ ต้องส่งไปด้วย (BUGS ข้อ 1298.1)
  const line = [process.execPath, WATCH, String(process.pid), String(port), tmpdir()].map((x) => `"${x}"`).join(" ");
  const r = spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      `$s = ([wmiclass]'Win32_ProcessStartup').CreateInstance(); $s.ShowWindow = 0; ([wmiclass]'Win32_Process').Create('${line}', $null, $s).ProcessId`,
    ],
    { encoding: "utf8", windowsHide: true },
  );
  writeFileSync(file, JSON.stringify({ owner: process.pid, watcher: Number(r.stdout.trim()) || 0, before }));
}
