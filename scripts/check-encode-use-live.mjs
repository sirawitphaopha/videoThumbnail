// ข้อ 17 ถึง 50 ของรายงานตรวจ encode ในโปรแกรมจริง (BUGS ข้อ 1235 1238 1241 1242 1243)
// ใช้: node scripts/check-encode-use-live.mjs [--only=ชื่อหรือเลขฉาก เช่น 1,5] [--many=จำนวนไฟล์] จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1)
// หนังทุกเรื่องสร้างเองในโฟลเดอร์ชั่วคราว · ของพี่กันจำไว้ทุกไบต์แล้วคืนให้ แม้ตัวตรวจล้มกลางทาง (check-encode-live/guard.mjs)
import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { bytes, dropNote, guard, putBack } from "./check-encode-live/guard.mjs";
import { kit } from "./check-encode-live/kit.mjs";
import { films } from "./check-encode-use-live/films.mjs";
import { scenes } from "./check-encode-use-live/scenes.mjs";
import { PORT, connect } from "./lib/cdp-client.mjs";

const SHOTS = "test-media/ผลเทส/encode-ข้อ-17-30",
  TEMP = resolve(`test-media/ผลเทส/encode-use-live-${process.pid}`),
  OUT = join(TEMP, "ไฟล์ที่แปลง"),
  option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3),
  start = Date.now(),
  took = () => `${Math.round((Date.now() - start) / 1000)} วินาที`;
let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  const more = info === undefined ? "" : `  · ${JSON.stringify(info)?.slice(0, 700)}`;
  console.log(`${ok ? "✓" : "✗"} ${name}${more}`);
  return !!ok;
};

const c = await connect(),
  t = kit(c),
  { note, why } = await guard(c.evaluate, TEMP, PORT);
if (!note) {
  console.log(`✗ ยังไม่เริ่ม ${why}`);
  process.exit(1);
}

/** ค่าตั้งของตัวตรวจ jobs คือทำพร้อมกันกี่เรื่อง */
const settle = async (jobs) => {
  await t.invoke("set_settings", {
    patch: { encode: { ...note.settings, dir: OUT, jobs, priority: "normal", nameRule: "" } },
  });
};
const ours = () => t.ours(TEMP),
  named = async (name) => (await ours()).find((i) => i.job.src.endsWith(name));
/** เอาเรื่องของตัวตรวจออกให้หมด ฉากถัดไปเริ่มจากคิวว่าง */
const clear = async () => {
  await t.until(async () => !(await t.queue()).running, 60_000);
  const ids = (await ours()).map((i) => i.id);
  if (ids.length) await t.invoke("venc_queue_remove", { ids });
};
/** ใส่คิวด้วยชุดนี้แล้วรอจนอ่านไฟล์เสร็จ */
const add = async (path, spec) => {
  await t.invoke("venc_queue_add", { files: [{ path }], spec, preset: "", presetName: "ลองข้อ 17 ถึง 30" });
  const name = path.split("\\").pop();
  await t.until(async () => !!(await named(name))?.source || !!(await named(name))?.bad, 30_000);
  return named(name);
};
/** ใส่คิว แปลงจนจบ คืนเรื่องนั้น */
const convert = async (path, spec) => {
  const { id } = await add(path, spec);
  await t.invoke("venc_queue_start", { ids: [id] });
  await t.until(async () => !["wait", "work"].includes((await ours()).find((i) => i.id === id).state), 240_000, 300);
  return (await ours()).find((i) => i.id === id);
};

const base = (await t.invoke("venc_presets")).find((p) => p.id === "matroska-h265-hq").spec;
/** ชุดของเทส แก้จากชุดของบ้านทีละช่อง */
const spec = (change) => {
  const s = structuredClone(base);
  Object.assign(s.video, { encoder: "x264", bits: 0, params: { preset: "ultrafast" } });
  change?.(s);
  return s;
};
const kitchen = {
  c,
  t,
  check,
  settle,
  ours,
  named,
  clear,
  add,
  convert,
  spec,
  films: films(TEMP),
  TEMP,
  OUT,
  many: Number(option("many") ?? 300),
  shot: (name) => c.shot(`${SHOTS}/${name}.png`),
  fs: { copyFileSync, existsSync, mkdirSync, renameSync, writeFileSync },
};

try {
  for (const d of [SHOTS, OUT]) mkdirSync(d, { recursive: true });
  await settle(1);
  await c.evaluate("((window.__old = true), location.reload())").catch(() => {});
  const up = '!window.__old && !!document.querySelector("[data-navlist] .nav")';
  await t.until(() => c.evaluate(up).catch(() => false), 30_000);
  check("เข้าหน้า encode", await t.until(() => t.page("encode").catch(() => false), 40_000));
  // แท็บ Terminal รับตัวอักษรไทยไม่ได้ จึงเลือกด้วยเลขลำดับได้ด้วย
  const only = option("only")?.split(",");
  for (const { name, run } of scenes.filter(
    (s, i) => !only || only.some((o) => o === `${i + 1}` || s.name.includes(o)),
  )) {
    const from = Date.now();
    console.log(`\n── ${name}`);
    try {
      await run(kitchen);
    } catch (e) {
      check(`${name} ทำจนจบ`, false, e.message);
      await kitchen.shot(`ตก-${name}`).catch(() => {});
      await t.invoke("venc_queue_stop", {}).catch(() => {});
    }
    await clear();
    console.log(`   ${Math.round((Date.now() - from) / 1000)} วินาที`);
  }
} finally {
  await putBack(c.evaluate, note);
  const now = bytes(),
    differ = Object.keys(now).filter((f) => now[f] !== note.files[f]);
  check("คืนคิว ประวัติ ชุด และโฟลเดอร์ที่เฝ้าของพี่กันครบทุกไบต์", !differ.length, differ);
  const { settings } = await t.invoke("get_settings");
  check("คืนค่าตั้ง encode เท่าเดิม", JSON.stringify(settings.encode) === JSON.stringify(note.settings));
  rmSync(TEMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  dropNote(PORT);
  c.close();
}
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${took()} · ภาพ ${SHOTS}`);
process.exit(fail ? 1 : 0);
