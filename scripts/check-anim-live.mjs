// ทำ GIF WebP AVIF ในโปรแกรมจริงจากหน้าฉาก แล้วอ่านเลขที่เผาในภาพของไฟล์ที่ได้ทุกเฟรม (BUGS ข้อ 1113 · แผน encode ชั้น 2.3)
// ใช้: node scripts/check-anim-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1)
// เฟรมแรกต้องตรงกับต้นฉาก เว้นเท่ากันทุกเฟรม และจบไม่เลยฉาก · ของพี่กันจำไว้แล้วคืนให้ (check-scene/live.mjs) ไฟล์ที่ได้อยู่ข้างหนังเทสในโฟลเดอร์ชั่วคราว
import { existsSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { sleep } from "./check-encode-live/guard.mjs";
import { openLive } from "./check-scene/live.mjs";
import { readFrames } from "./lib/frame-code.mjs";

const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-2.3-จริง";
/** first เลขที่เผาในเฟรมแรกของไฟล์ · scene ช่วงของฉาก นับเฟรมสุดท้ายด้วย */
const FILMS = [
  { key: "main", title: "ไฟล์เทสภาพเคลื่อนไหว ปกติ", first: 0, scene: [481, 528] },
  { key: "lateVideo", title: "ไฟล์เทสภาพเคลื่อนไหว ภาพเริ่มช้า", first: 240, scene: [60, 95] },
];
/** step ค่าตั้งต้นเอาทุกกี่เฟรม */
const KINDS = [
  { kind: "gif", step: 2 },
  { kind: "webp", step: 1 },
  { kind: "avif", step: 1 },
];

const L = await openLive("anim", SHOTS),
  { c, t, invoke, until, check, TEMP } = L;
const seen = (css) => c.evaluate(`!!document.querySelector(${JSON.stringify(css)})?.getClientRects().length`),
  data = (css, key) => c.evaluate(`document.querySelector(${JSON.stringify(css)})?.dataset[${JSON.stringify(key)}]`);
/** รอตัวอย่างของค่าที่ตั้งอยู่ · เครื่องหนักแล้วช้าได้ ดูว่ายังทำอยู่ ไม่ใช่ตั้งเวลาสั้น */
const settled = () => until(async () => !(await seen("[data-an-busy]")) && (await seen("[data-an-view] img")), 180_000);

async function openWindow({ title, scene: [a, b] }, path) {
  const movie = await L.watch(path),
    [from, to] = await c.evaluate(
      `(({ table: x }) => [${a}, ${b + 1}].map((n) => (x.times[n] + x.base) / 1000 - x.start))(window.__watch())`,
    ),
    { id } = await invoke("scene_add", { path, movie, from, to, frames: [a, b] });
  await t.page("scene");
  await until(() => seen(`[data-sp-row="${id}"]`), 6000, 60);
  await c.click(`[data-sp-row="${id}"]`);
  await until(() => seen("[data-sp-anim]"), 6000, 60);
  await c.click("[data-sp-anim]");
  check(`${title} เปิดหน้าต่างแล้วเห็นภาพที่ทำจริง`, await settled());
}

async function make({ title, first, scene: [a, b] }, { kind, step }) {
  const name = `${title} ${kind}`;
  await c.click(`[data-an-kind="${kind}"]`);
  await sleep(500);
  if (!check(`${name} ได้ตัวอย่าง`, await settled())) return;
  await c.shot(join(SHOTS, `${name}.png`));
  await c.click("[data-an-save]");
  await until(() => seen('[data-an-state="making"], [data-an-state="made"], [data-an-state="failed"]'), 5000, 30);
  await until(async () => (await data("[data-an-state]", "anState")) !== "making", 300_000);
  const file = await data('[data-an-state="made"]', "anFile");
  if (!check(`${name} ทำเสร็จ`, !!file && existsSync(file), await t.text("[data-an-state]"))) return;
  const list = readFrames(file),
    want = Array.from({ length: Math.round((b - a + 1) / step) }, (_, i) => first + a + i * step);
  check(`${name} เฟรมแรกคือต้นฉาก`, list[0] === first + a, list.slice(0, 4));
  check(
    `${name} เว้นเท่ากันทุกเฟรม`,
    list.every((n, i) => !i || n - list[i - 1] === step),
    list,
  );
  check(`${name} จำนวนเฟรมตรง ไม่เลยฉาก`, list.length === want.length && list.at(-1) === want.at(-1), [
    list.length,
    list.at(-1),
    want.length,
    want.at(-1),
  ]);
  const said = await t.text('[data-an-state="made"]');
  check(`${name} บอกชื่อไฟล์`, said.includes(basename(file)), said);
  check(`${name} อยู่ในโฟลเดอร์ชั่วคราว`, dirname(file).startsWith(TEMP), file);
  await c.shot(join(SHOTS, `${name} เสร็จ.png`));
  return { file, kind, frames: list.length, bytes: statSync(file).size };
}

/** คลังภาพเห็นไฟล์ที่เพิ่งทำ พร้อมชนิดกับจำนวนเฟรม */
async function listed(title, path, made) {
  const rows = await invoke("grab_saved", { movie: path, id: (await L.movieAt(path))?.id ?? null });
  for (const { file, kind, frames } of made) {
    const row = rows.find((r) => r.path === file);
    check(`${title} ${kind} อยู่ในรายการของคลังภาพ`, row?.kind === kind && row.frames === frames, row ?? rows.length);
  }
}

/** กดดูในคลังภาพ แล้วไฟล์ล่าสุดขึ้นที่คลังภาพและเล่นอยู่ */
async function inGallery(title) {
  await c.click("[data-an-gallery]");
  check(`${title} ปิดหน้าต่างไปคลังภาพ`, await until(async () => !(await seen("[data-anim]")), 5000, 50));
  check(`${title} คลังภาพพาไปที่ภาพนี้`, await until(() => seen("[data-gal-flash]"), 20_000, 60));
  const drawn = `[...document.querySelectorAll("[data-gal-flash] img")].some((e) => e.complete && e.naturalWidth > 0)`;
  check(`${title} ภาพในคลังภาพขึ้นจริง`, await until(() => c.evaluate(drawn), 10_000, 60));
  // ชี้ค้างแล้วเล่นไฟล์จริงในช่อง ต้องมีสิทธิ์เปิดไฟล์นั้น
  await c.hover("[data-gal-flash]");
  const plays = `(document.querySelector("[data-gal-moving]")?.naturalWidth ?? 0) > 0`;
  check(`${title} ชี้แล้วเล่นไฟล์จริงในช่อง`, await until(() => c.evaluate(plays), 10_000, 60));
  await c.shot(join(SHOTS, `${title} คลังภาพ.png`));
}

try {
  const files = FILMS.map((f) => L.film(f.key, "หนัง", f.title));
  await L.shelve([join(TEMP, "หนัง")]);
  for (const [i, f] of FILMS.entries()) {
    await openWindow(f, files[i]);
    const made = [];
    for (const k of KINDS) made.push(await make(f, k));
    await listed(f.title, files[i], made.filter(Boolean));
    await inGallery(f.title);
  }
} catch (e) {
  check("ทำจนจบ", false, e.message);
} finally {
  await L.finish();
}
