// กันคลังหนังกับปกเต็มของพี่กันระหว่างตัวตรวจชั้นไฟล์ที่แปลงทำงาน (BUGS ข้อ 1105) · คิว ประวัติ ชุดของฉัน และค่าตั้ง encode ใช้ตัวกันเดิม check-encode-live/guard.mjs
// คลังอยู่ในหน่วยความจำของโปรแกรม เขียนไฟล์คืนแล้วโปรแกรมบันทึกทับ จึงคืนด้วยการเอาโฟลเดอร์ทดสอบออกแล้วอ่านชั้นใหม่ · สำเนาคลังก่อนเริ่มเก็บไว้ให้หยิบเองได้เมื่อคืนไม่ครบ
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { guard, invoker, putBack } from "../check-encode-live/guard.mjs";
import { DIR } from "../lib/settings-guard.mjs";
import { LIBRARY, rescan } from "./live-library.mjs";

const WATCH = fileURLToPath(new URL("./live-watch.mjs", import.meta.url));
const noteOf = (port) => join(DIR, `encode-shelf-live-${port}.json`);
export const readShelfNote = (port) =>
  existsSync(noteOf(port)) ? JSON.parse(readFileSync(noteOf(port), "utf8")) : null;
export const dropShelfNote = (port) => rmSync(noteOf(port), { force: true });

const listOf = (dir) => {
  const file = join(dir, "index.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { films: [] };
};
/** ปกเต็มที่เก็บไว้ รูปกับรายการ · เทียบก่อนกับหลังตรวจ */
export const coversIn = (dir) => ({
  pictures: existsSync(dir)
    ? readdirSync(dir)
        .filter((n) => !n.startsWith("index."))
        .sort()
    : [],
  films: listOf(dir).films,
});
/** เอาปกของไฟล์เทสออก รูปที่เรื่องของพี่กันใช้ด้วยไม่แตะ · ต้องปิดตัวเก็บก่อน */
function dropOurCovers({ dir, temp }) {
  const list = listOf(dir),
    ours = list.films.filter((f) => f.path.toLowerCase().startsWith(temp.toLowerCase()));
  if (!ours.length) return;
  list.films = list.films.filter((f) => !ours.includes(f));
  const used = new Set(list.films.flatMap((f) => f.covers.map((c) => c.file)));
  writeFileSync(join(dir, "index.json"), JSON.stringify(list, null, 2));
  for (const { file } of ours.flatMap((f) => f.covers)) if (!used.has(file)) rmSync(join(dir, file), { force: true });
}

/** จำของจริงทุกอย่างก่อนแตะ · ใช้ไม่ได้คืนเหตุผลเป็นข้อความ */
export async function guardShelf(evaluate, temp, port) {
  const invoke = invoker(evaluate);
  const left = readShelfNote(port);
  if (left) await putShelfBack(evaluate, left, port);
  const { note, why } = await guard(evaluate, temp, port);
  if (!note) return { why };
  const { settings } = await invoke("get_settings"),
    { dir, on } = await invoke("venc_covers_full"),
    copy = join(DIR, `library-ก่อนตรวจ-${port}.json`);
  copyFileSync(LIBRARY, copy);
  const shelf = {
    owner: process.pid,
    folders: settings.folders,
    adultFolders: settings.adultFolders ?? [],
    collecting: on,
    dir,
    temp,
    copy,
  };
  writeFileSync(noteOf(port), JSON.stringify(shelf));
  // ตัวตรวจโดนตัดกลางทางแล้วยังคืนให้ · ไม่ใช่ลูกของตัวตรวจ และไม่มีหน้าต่างดำ เหตุผลเดียวกับ guard.mjs (BUGS ข้อ 822)
  const line = [process.execPath, WATCH, String(process.pid), String(port)].map((x) => `"${x}"`).join(" "),
    script = `$s = ([wmiclass]'Win32_ProcessStartup').CreateInstance(); $s.ShowWindow = 0; ([wmiclass]'Win32_Process').Create('${line}', $null, $s).ProcessId`;
  spawnSync("powershell.exe", ["-NoProfile", "-Command", script], { windowsHide: true });
  // ตัวเก็บปกเต็มทำงานระหว่างตรวจ คลังปกจะเปลี่ยนโดยไม่เกี่ยวกับตัวตรวจ
  await invoke("venc_covers_full_run", { on: false });
  return { note, shelf };
}

/** เอารายการของตัวตรวจออกจากชั้น · ล้างดาวก่อน ไม่งั้นคลังจำดาวของไฟล์ที่ลบไปแล้วไว้ตลอด */
export async function takeOurs(evaluate, temp) {
  const invoke = invoker(evaluate),
    lists = await Promise.all([false, true].map((adult) => invoke("venc_shelf", { adult }))),
    ids = lists.flatMap((r) => r.items.filter((x) => x.src.startsWith(temp)).map((x) => x.id));
  if (!ids.length) return;
  for (const m of (await invoke("get_library")).movies)
    if (ids.includes(m.encode?.id) && m.rating) await invoke("set_rating", { id: m.id, stars: 0 });
  await invoke("venc_shelf_forget", { ids });
  await rescan(invoke);
}

/** คืนโฟลเดอร์ของชั้น อ่านชั้นใหม่ คืนสวิตช์เก็บปก · เรียกซ้ำได้ */
export async function putShelfBack(evaluate, shelf, port) {
  const invoke = invoker(evaluate);
  await invoke("set_settings", { patch: { folders: shelf.folders, adultFolders: shelf.adultFolders } });
  await rescan(invoke);
  await invoke("venc_covers_full_run", { on: false });
  dropOurCovers(shelf);
  await invoke("venc_covers_full_run", { on: shelf.collecting });
  dropShelfNote(port);
}
export { putBack };
