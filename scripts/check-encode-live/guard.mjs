// กันข้อมูลจริงของพี่กันระหว่างตัวตรวจหน้า encode ทำงาน (BUGS ข้อ 1069) · ค่าตั้ง encode · encode-queue.json encodes.json encode-presets.json กับ .bak
// จำทุกไบต์ก่อนเริ่ม แล้วปล่อยตัวเฝ้าแยกโปรเซส (watch.mjs) ตัวตรวจจบ ล้ม หรือโดนตัดเวลา ตัวเฝ้าคืนให้ · แบบเดียวกับ lib/settings-guard.mjs
// คิวอยู่ในหน่วยความจำของโปรแกรมด้วย จึงต้องหยุดและเอาเรื่องของตัวตรวจออกผ่านคำสั่งก่อน แล้วค่อยเขียนไฟล์คืน
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DIR, alive } from "../lib/settings-guard.mjs";

/** ใบจดของจริงที่ยังไม่ได้คืน แยกตามพอร์ตของโปรแกรม */
const noteOf = (port) => join(DIR, `encode-live-${port}.json`),
  WATCH = fileURLToPath(new URL("./watch.mjs", import.meta.url));
export const DATA = process.env.TEST_DATA ?? join(process.env.APPDATA ?? "", "com.pkh.medikammer");
const FILES = ["encode-queue.json", "encodes.json", "encode-presets.json", "encode-auto.json"].flatMap((f) => [
  f,
  `${f}.bak`,
]);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const invoker =
  (evaluate) =>
  (cmd, args = {}) =>
    // คำสั่งของคิวปฏิเสธเป็นก้อนข้อมูล ปล่อยไว้ตัวตรวจขึ้นแค่คำว่า Object อ่านไม่ออกว่าโปรแกรมบอกอะไร
    evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)}).catch((e) => {
      throw new Error(${JSON.stringify(cmd)} + " " + (typeof e === "string" ? e : JSON.stringify(e)));
    })`);

/** ไฟล์ข้อมูลที่ตัวตรวจอาจทำให้เปลี่ยน เป็น base64 · ไม่มีไฟล์คือ null */
export const bytes = (dir = DATA) =>
  Object.fromEntries(
    FILES.map((f) => [f, existsSync(join(dir, f)) ? readFileSync(join(dir, f)).toString("base64") : null]),
  );

/** โฟลเดอร์ที่เฝ้ากับคำสั่งเมื่อเสร็จอยู่ในหน่วยความจำของโปรแกรมด้วย เขียนไฟล์คืนอย่างเดียวไม่พอ (แผน encode ชั้น 5.4) */
async function autoBack(invoke, { temp, auto }) {
  if (!auto) return;
  await invoke("venc_queue_at", { at: null });
  const now = await invoke("venc_auto");
  for (const f of now.folders.filter((f) => f.dir.startsWith(temp)))
    await invoke("venc_auto_folder_remove", { id: f.id });
  if (JSON.stringify(now.command) === JSON.stringify(auto.command)) return;
  const { line } = await invoke("venc_auto_shown", { command: auto.command });
  await invoke("venc_auto_command", { command: auto.command, seen: line });
}

/** หยุดและเอาเรื่องที่ตัวตรวจใส่ออก คืนค่าตั้ง คืนไฟล์ทุกไบต์ ลบโฟลเดอร์ชั่วคราว · เรียกซ้ำได้ ได้ผลเท่าเดิม */
export async function putBack(evaluate, note) {
  const invoke = invoker(evaluate),
    /** เรื่องของตัวตรวจคือเรื่องที่ไฟล์ต้นทางอยู่ในโฟลเดอร์ชั่วคราว */
    ours = async () => (await invoke("venc_queue")).items.filter((i) => i.job.src.startsWith(note.temp));
  for (let i = 0; i < 100; i++) {
    const work = (await ours()).filter((x) => x.state === "work");
    if (!work.length) break;
    if (i % 20 === 0) for (const { id } of work) await invoke("venc_queue_stop", { id });
    await sleep(200);
  }
  const ids = (await ours()).map((i) => i.id);
  if (ids.length) await invoke("venc_queue_remove", { ids });
  await invoke("venc_queue_after", { kind: note.after });
  await autoBack(invoke, note);
  await invoke("set_settings", { patch: { encode: note.settings } });
  await sleep(400);
  const now = bytes(note.data);
  for (const [f, was] of Object.entries(note.files)) {
    if (now[f] === was) continue;
    if (was === null) rmSync(join(note.data, f), { force: true });
    else writeFileSync(join(note.data, f), Buffer.from(was, "base64"));
  }
  // ffmpeg ที่เพิ่งสั่งหยุดปล่อยไฟล์ช้าตอนเครื่องหนัก · ลบไม่ได้ต้องไม่ล้มกลางทาง ของที่เหลือยังต้องคืนให้ครบ
  for (let i = 0; i < 60 && existsSync(note.temp); i++) {
    try {
      rmSync(note.temp, { recursive: true, force: true });
    } catch {
      await sleep(500);
    }
  }
  // หน้าจอจำค่าตั้งของตัวตรวจไว้ ไม่โหลดใหม่แล้วคนที่ใช้ต่อจะแปลงลงโฟลเดอร์ที่เพิ่งลบ
  await evaluate("location.reload()").catch(() => {});
  const up = `!!window.__TAURI_INTERNALS__ && !!document.querySelector("[data-navlist] .nav")`;
  for (let i = 0; i < 60; i++) {
    await sleep(250);
    if (await evaluate(up).catch(() => false)) break;
  }
}

/** จำของจริงแล้วปล่อยตัวเฝ้า · ใช้ไม่ได้คืนเหตุผลเป็นข้อความ */
export async function guard(evaluate, temp, port) {
  const invoke = invoker(evaluate);
  const old = readNote(port);
  if (old && alive(old.owner)) return { why: "มีตัวตรวจหน้า encode อีกตัวทำงานอยู่" };
  if (old) {
    await putBack(evaluate, old);
    dropNote(port);
  }
  const { settings } = await invoke("get_settings"),
    queue = await invoke("venc_queue");
  if (queue.running) return { why: "คิว encode ของพี่กันกำลังทำอยู่ รอให้จบหรือหยุดก่อน" };
  if (queue.broken) return { why: `โปรแกรมอ่านคิวไม่ได้ ${queue.broken}` };
  // ในแอป Claude โฟลเดอร์ AppData เป็นสำเนาส่วนตัว สำรองแล้วได้คนละชุดกับของจริง
  const disk = JSON.parse(readFileSync(join(DATA, "settings.json"), "utf8").replace(/^\uFEFF/, ""));
  if (JSON.stringify(disk.folders) !== JSON.stringify(settings.folders))
    return { why: "ไฟล์ค่าตั้งที่อ่านได้ไม่ใช่ชุดเดียวกับที่โปรแกรมใช้ ต้องรันจากแท็บ Terminal" };
  // ตัวเฝ้าที่ Windows เปิดไม่ได้ตัวแปรแวดล้อมของตัวตรวจไปด้วย ที่อยู่ของข้อมูลจึงต้องอยู่ในใบจด
  const note = {
    owner: process.pid,
    data: DATA,
    temp,
    settings: settings.encode,
    after: queue.after,
    // โปรแกรมที่ยังไม่มีชั้น 5.4 ไม่มีคำสั่งนี้
    auto: await invoke("venc_auto").catch(() => null),
    theirs: queue.items,
    files: bytes(),
  };
  mkdirSync(DIR, { recursive: true });
  writeFileSync(noteOf(port), JSON.stringify(note));
  // ให้ Windows เปิดตัวเฝ้า ไม่ใช่ลูกของตัวตรวจ ตัวตรวจโดนตัดเวลาแล้วตัวเฝ้ายังอยู่ · ShowWindow 0 ไม่มีหน้าต่างดำ (BUGS ข้อ 822)
  const line = [process.execPath, WATCH, String(process.pid), String(port)].map((x) => `"${x}"`).join(" ");
  const script = `$s = ([wmiclass]'Win32_ProcessStartup').CreateInstance(); $s.ShowWindow = 0; ([wmiclass]'Win32_Process').Create('${line}', $null, $s).ProcessId`;
  const r = spawnSync("powershell.exe", ["-NoProfile", "-Command", script], { encoding: "utf8", windowsHide: true });
  if (!Number(r.stdout.trim())) {
    dropNote(port);
    return { why: "เปิดตัวเฝ้าที่คืนข้อมูลจริงไม่ได้ จึงไม่เริ่ม" };
  }
  // พี่กันตั้งให้ปิดเครื่องหลังจบคิวไว้ คิวของตัวตรวจจบแล้วเครื่องจะปิดตาม
  await invoke("venc_queue_after", { kind: "" });
  return { note };
}
export const readNote = (port) => (existsSync(noteOf(port)) ? JSON.parse(readFileSync(noteOf(port), "utf8")) : null);
export const dropNote = (port) => rmSync(noteOf(port), { force: true });
