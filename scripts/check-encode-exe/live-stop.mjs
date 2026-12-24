// หยุดกลางทางแล้วไม่เหลือโปรเซสกับไฟล์ค้าง · ไฟล์ exe เปลี่ยนหรือหายแล้วไม่ยอมเริ่ม และไม่สลับไปใช้ตัวอื่นเงียบ ๆ (แผน encode ชั้น 3.2)
// 🔴 x265 ที่ใช้ในไฟล์นี้เป็นสำเนาในโฟลเดอร์ชั่วคราว (live-media.mjs bring) ของจริงไม่ถูกแตะ
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, renameSync, statSync, utimesSync, writeFileSync } from "node:fs";

/** สองโปรแกรมที่ต่อท่อกัน */
const PIPE = ["x265.exe", "ffmpeg.exe"];
/** เลขโปรเซสของโปรแกรมชื่อนี้ที่รันอยู่ในเครื่อง */
const pids = (name) => {
  const r = spawnSync("tasklist", ["/fo", "csv", "/nh", "/fi", `IMAGENAME eq ${name}`], {
    encoding: "utf8",
    windowsHide: true,
  });
  return [...r.stdout.matchAll(/^"[^"]+","(\d+)"/gm)].map((m) => m[1]);
};

export async function stopMidway(w, exe) {
  const { check, until, invoke } = w,
    before = new Set(PIPE.flatMap(pids)),
    /** โปรเซสที่เกิดหลังเริ่มเรื่องนี้ ของงานอื่นในเครื่องไม่นับ */
    fresh = (name) => pids(name).filter((p) => !before.has(p)),
    files = readdirSync(w.OUT),
    spec = w.specFor("x265", exe.exe.id, { preset: "slower" }, { short: 0 }),
    id = await w.queue(w.film("main", "หยุดกลางทาง"), spec),
    state = async () => (await w.itemOf(id)).state;
  await w.read([id]);
  await invoke("venc_queue_start", { ids: [id] });
  check("เริ่มแล้วมีสองโปรเซสต่อท่อกัน", await until(async () => PIPE.every((n) => fresh(n).length), 20_000));
  await until(() => false, 1500);
  const ours = PIPE.flatMap(fresh),
    left = () => PIPE.flatMap(pids).filter((p) => ours.includes(p));
  await invoke("venc_queue_stop", { id });
  check("หยุดแล้วไม่เหลือทั้ง x265 และ ffmpeg", await until(async () => !left().length, 10_000), left());
  check("หยุดแล้วเป็นหยุด ไม่ใช่พัง", await until(async () => (await state()) === "stop", 15_000), await state());
  check(
    "หยุดแล้วไม่เหลือไฟล์ที่ทำค้าง",
    await until(async () => w.same(readdirSync(w.OUT), files), 8000),
    readdirSync(w.OUT).filter((f) => !files.includes(f)),
  );
  await w.finish();
}

/** เรื่องที่รออยู่เลือก exe ตัวนี้ไว้ แล้วไฟล์ของมันไม่เหมือนเดิม */
async function refused(w, name, want, exe, waiting) {
  const { check, invoke } = w,
    row = await w.rowOf(exe.exe.id);
  check(`${name} รายชื่อบอกสภาพกับเหตุผล`, row?.state === want && w.THAI.test(row.why), row);
  const { job } = await w.itemOf(waiting),
    found = await invoke("venc_check", { job });
  check(
    `${name} เตือนก่อนเริ่ม`,
    found.some((p) => p.field === "video.exe" && p.block),
    found,
  );
  const why = await invoke("venc_queue_start", { ids: [waiting] }).then(
    () => "",
    (e) => e.message,
  );
  check(`${name} ไม่ยอมเริ่มและบอกเหตุผล`, w.THAI.test(why), why || "เริ่มได้");
  if (!why) await w.finish();
  const after = await w.itemOf(waiting);
  check(`${name} ไม่สลับไปใช้ตัวอื่นเงียบ ๆ`, after.state !== "done" && after.job.spec.video.exe === exe.exe.id, after.state);
}

export async function turned(w, exe) {
  const { check } = w,
    { path } = exe,
    { atime, mtime } = statSync(path),
    whole = readFileSync(path),
    ready = async () => (await w.rowOf(exe.exe.id)).state === "ready",
    waiting = await w.queue(w.film("hdr10", "ตัวเข้ารหัสหาย"), w.specFor("x265", exe.exe.id, exe.speed));
  await w.read([waiting]);
  writeFileSync(path, Buffer.concat([whole, Buffer.alloc(16)]));
  await refused(w, "ไฟล์เปลี่ยน", "changed", exe, waiting);
  writeFileSync(path, whole);
  utimesSync(path, atime, mtime);
  check("คืนไฟล์เดิมแล้วใช้ได้ทันที", await w.until(ready, 3000), await w.rowOf(exe.exe.id));
  renameSync(path, `${path}.เก็บ`);
  await refused(w, "ไฟล์หาย", "gone", exe, waiting);
  renameSync(`${path}.เก็บ`, path);
  const [back] = await w.encode([waiting]);
  check("วางไฟล์กลับแล้วแปลงได้", back.state === "done", w.said(back));
}
