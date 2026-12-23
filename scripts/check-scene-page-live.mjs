// หน้าฉากในโปรแกรมจริง ลากปลายฉากแล้วเฟรมที่บันทึก เลขบนจอ และภาพที่ตัวเล่นวาดอยู่ ต้องเป็นเฟรมเดียวกับเลขที่เผาในภาพ (BUGS ข้อ 1112 · แผน encode ชั้น 2.2)
// ใช้: node scripts/check-scene-page-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1)
// ภาพของตัวเล่นถ่ายด้วยคำสั่งของตัวเล่นเอง (mpv_dev_shot) ภาพหน้าจอมองไม่เห็นหน้าต่างของตัวเล่น · ของพี่กันจำไว้แล้วคืนให้ (check-scene/live.mjs)
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { burned, openLive } from "./check-scene/live.mjs";
import { sleep } from "./check-encode-live/guard.mjs";
import { readFrames } from "./lib/frame-code.mjs";

const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-2.2-จริง",
  ALT = 1;
/** first เลขที่เผาในเฟรมแรกของไฟล์ */
// prettier-ignore
const FILMS = [
  { key: "main", title: "ไฟล์เทสหน้าฉาก ปกติ", first: 0, scenes: [[120, 239], [480, 503], [900, 1100]] },
  { key: "lateVideo", title: "ไฟล์เทสหน้าฉาก ภาพเริ่มช้า", first: 240, scenes: [[60, 119]] },
];

const L = await openLive("page", SHOTS),
  { c, t, invoke, until, check, TEMP } = L;

const said = async () => Number((await t.text("[data-sp-frame]")).replace(/[^\d]/g, ""));
const seeking = async () => (await invoke("mpv_state")).seeking;
/** เลขที่เผาในภาพที่ตัวเล่นวาดอยู่ รอให้ไปถึงเวลาที่สั่งก่อน */
async function shown() {
  await until(async () => !(await seeking()), 6000, 30);
  const file = join(TEMP, "ภาพจากตัวเล่น.png");
  rmSync(file, { force: true });
  await invoke("mpv_dev_shot", { path: file });
  await until(() => existsSync(file), 3000, 30);
  return readFrames(file)[0];
}
const saved = async (id) => (await L.all()).find((s) => s.id === id);

/** จำฉากผ่านคำสั่ง เวลามาจากตารางเฟรมของโปรแกรมเอง แล้วเข้าหน้าฉาก */
async function bring({ scenes }, path) {
  const movie = await L.watch(path),
    ids = [];
  for (const [a, b] of scenes) {
    const [from, to] = await c.evaluate(
      `(({ table: x }) => [${a}, ${b + 1}].map((n) => ((x.times[n] ?? x.duration * 1000) + x.base) / 1000 - x.start))(window.__watch())`,
    );
    ids.push((await invoke("scene_add", { path, movie, from, to, frames: [a, b] })).id);
  }
  check("เข้าหน้าฉากจากเมนู", await t.page("scene"));
  check(
    "รายชื่อฉากของเรื่องที่ดูอยู่ขึ้นครบ",
    await until(
      async () => (await c.evaluate(`document.querySelectorAll("[data-sp-row]").length`)) === scenes.length,
      6000,
      60,
    ),
  );
  return ids;
}

/** ลากปลาย by จุด แล้วทุกอย่างต้องตรงกัน */
async function pull({ title, first }, path, id, side, by) {
  const before = await saved(id),
    b = await c.box(`[data-sp-edge="${side}"]`),
    at = side === "in" ? 0 : 1,
    name = `${title} ลากปลาย${at ? "จบ" : "เริ่ม"} ${by} จุด`;
  await c.drag(b.x, b.y, b.x + by, b.y, { modifiers: ALT, steps: 14 });
  // ตัวเล่นยังไปไม่ถึง ภาพในนั้นเป็นเฟรมเก่า ต้องมีรูปของเฟรมใหม่ทับอยู่
  const bare = [];
  for (let i = 0; i < 12; i++) {
    const [late, over] = [await seeking(), await t.has("[data-sp-stage] img")];
    if (late && !over && (await seeking())) bare.push(i);
    await sleep(30);
  }
  check(`${name} ระหว่างตัวเล่นยังไปไม่ถึง ไม่เห็นภาพเก่า`, !bare.length, bare);
  const moved = async () => (await saved(id)).frames[at] !== before.frames[at];
  if (!check(`${name} บันทึกเอง`, await until(moved, 4000, 60), before.frames)) return;
  const scene = await saved(id),
    want = scene.frames[at];
  check(`${name} อีกปลายไม่ขยับ`, scene.frames[1 - at] === before.frames[1 - at], scene.frames);
  check(`${name} เลขบนจอคือเฟรมที่บันทึก`, await until(async () => (await said()) === want, 4000, 60), [await said(), want]);
  await sleep(400);
  const real = await shown();
  check(`${name} ภาพในตัวเล่นคือเฟรมที่บันทึก`, real === first + want, { ภาพ: real, ต้องเป็น: first + want });
  const list = burned(path, scene.from, scene.to, TEMP);
  check(
    `${name} ช่วงเวลาที่บันทึกได้เฟรมครบพอดี`,
    list[0] === first + scene.frames[0] &&
      list.at(-1) === first + scene.frames[1] &&
      list.length === scene.frames[1] - scene.frames[0] + 1,
    [list[0], list.at(-1), list.length, scene.frames],
  );
}

async function film(f, path) {
  const [id] = await bring(f, path);
  await c.click(`[data-sp-row="${id}"]`);
  await c.click('[data-sp-fit="scene"]');
  await sleep(600);
  await c.shot(join(SHOTS, `${f.title}.png`));
  await pull(f, path, id, "in", 70);
  await pull(f, path, id, "out", -90);
  await pull(f, path, id, "in", -40);
  // เดินทีละเฟรมจากปุ่ม ภาพต้องเปลี่ยนตามทุกครั้ง
  for (const [css, step] of [
    ["[data-sp-next]", 1],
    ["[data-sp-prev]", -1],
  ]) {
    const was = await said();
    await c.click(css);
    check(`${f.title} เดินเฟรม ${step} เลขเปลี่ยนตาม`, await until(async () => (await said()) === was + step, 3000, 40), [
      was,
      await said(),
    ]);
    await sleep(300);
    const real = await shown();
    check(`${f.title} เดินเฟรม ${step} ภาพเปลี่ยนตาม`, real === f.first + was + step, {
      ภาพ: real,
      ต้องเป็น: f.first + was + step,
    });
  }
  await c.shot(join(SHOTS, `${f.title} หลังลาก.png`));
}

try {
  const files = FILMS.map((f) => L.film(f.key, "หนัง", f.title));
  await L.shelve([join(TEMP, "หนัง")]);
  for (const [i, f] of FILMS.entries()) await film(f, files[i]);
  // กลับหน้าดูหนังที่เวลาเดียวกัน
  const at = await c.evaluate("window.__watch().posMs");
  await t.page("watch");
  await sleep(500);
  check("กลับหน้าดูหนังแล้วอยู่เวลาเดิม", Math.abs((await c.evaluate("window.__watch().posMs")) - at) < 50);
} catch (e) {
  check("ทำจนจบ", false, e.message);
} finally {
  await L.finish();
}
