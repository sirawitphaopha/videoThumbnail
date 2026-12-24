// กดหัวใจเฟรมเดียวกันจากต้นฉบับ ไฟล์ที่แปลง และฉากที่ตัด ในโปรแกรมจริง คลังภาพต้องรู้ว่าเป็นเฟรมเดียวกัน (BUGS ข้อ 1150 · รายงานข้อ 14.10.7)
// ใช้: node scripts/check-gallery-same-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) · ไฟล์เทสสร้างด้วย node scripts/make-test-media.mjs --only=join
// คำตอบอ่านจากเลขที่เผาในภาพ ไม่เชื่อเลขที่โปรแกรมบอก · ของพี่กันจำไว้แล้วคืนให้ (check-scene/live.mjs) ทุกไฟล์อยู่ในโฟลเดอร์ชั่วคราว
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { takeOurs } from "./check-encode-shelf/live-guard.mjs";
import { screenKit } from "./check-compare/live-screen.mjs";
import { openLive } from "./check-scene/live.mjs";
import { joinMedia } from "./make-test-media/join-files.mjs";

const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-1150-จริง",
  /** เลขเฟรมของต้นฉบับ · ฉากเริ่มที่คีย์เฟรม 240 */
  SAME = 360,
  SCENE = [240, 419],
  SPEC = JSON.parse(readFileSync("src/lib/encode/data/presets.json", "utf8")).find(
    (p) => p.id === "general-h264-very-fast",
  ).spec;

if (!existsSync(joinMedia("long"))) {
  console.log("✗ ยังไม่เริ่ม ไม่มีไฟล์เทส · สร้างด้วย node scripts/make-test-media.mjs --only=join");
  process.exit(1);
}
const L = await openLive("same", SHOTS),
  { c, t, invoke, until, check, TEMP } = L,
  [MOVIES, CLIPS, OUT] = ["หนัง", "คลิป", "ไฟล์ที่แปลง"].map((d) => join(TEMP, d)),
  { settings } = await invoke("get_settings"),
  anim = settings.anim?.dir?.includes("scene-live-") ? { dir: "" } : (settings.anim ?? { dir: "" });
const movieAt = async (path) => (await invoke("get_library")).movies.find((m) => m.path === path);

/** เฟรมที่เท่าไหร่ในไฟล์อยู่ที่เวลาไหน ตามตารางเฟรมของโปรแกรม แล้วกดหัวใจ */
async function like(path, frames) {
  await L.watch(path);
  const times = await c.evaluate(
      `(({ table: x }) => ${JSON.stringify(frames)}.map((n) => x.times[n]))(window.__watch())`,
    ),
    { id } = await movieAt(path);
  for (const [i, n] of frames.entries()) await invoke("set_frame_like", { id, n, ms: times[i], on: true });
}

/** ตัดฉากกับแปลงทั้งเรื่อง คืนที่อยู่ของทั้งสามไฟล์ */
async function make() {
  for (const dir of [MOVIES, CLIPS, OUT]) mkdirSync(dir, { recursive: true });
  await invoke("set_settings", {
    patch: { anim: { dir: CLIPS }, encode: { ...settings.encode, dir: OUT, jobs: 1, priority: "normal" } },
  });
  const original = join(MOVIES, "ไฟล์เทสเฟรมเดียวกัน.mkv");
  copyFileSync(joinMedia("long"), original);
  await L.shelve([MOVIES]);
  const movie = await L.watch(original),
    [from, to] = await c.evaluate(
      `(({ table: x }) => [${SCENE[0]}, ${SCENE[1] + 1}].map((n) => (x.times[n] + x.base) / 1000 - x.start))(window.__watch())`,
    ),
    { id } = await invoke("scene_add", { path: original, movie, from, to, frames: SCENE }),
    cut = (await invoke("scene_cut", { id, copy: true, job: null })).path;
  const files = [{ path: original, title: "ไฟล์เทสเฟรมเดียวกัน", adult: false, movie }],
    ids = await invoke("venc_queue_add", { files, spec: SPEC, preset: "", presetName: "" });
  await until(async () => (await t.ours(TEMP)).every((i) => i.source || i.bad), 30_000);
  await invoke("venc_queue_start", { ids });
  await t.finish(TEMP);
  const encoded = (await t.ours(TEMP)).find((i) => ids.includes(i.id))?.result?.path;
  check(
    "ตัดฉากกับแปลงได้ไฟล์ครบ",
    [cut, encoded].every((f) => f && existsSync(f)),
    { cut, encoded },
  );
  await L.shelve([MOVIES, CLIPS, OUT]);
  // ไฟล์ที่แปลงไม่ขึ้นชั้นเอง ต้องกดเอาขึ้น
  const { items } = await invoke("venc_shelf", { adult: false });
  await invoke("venc_shelf_put", { ids: items.filter((x) => x.path === encoded).map((x) => x.id), on: true });
  await until(async () => !!(await movieAt(encoded)) && !!(await movieAt(cut)), 20_000);
  return { original, encoded, cut };
}

/** ช่องของไฟล์เทสที่เห็นอยู่ ตามลำดับบนจอ */
const cells = () =>
  c.evaluate(`[...document.querySelectorAll("[data-gal-cell]")]
    .filter((e) => e.checkVisibility() && e.dataset.galCell.startsWith(${JSON.stringify(TEMP)}))
    .map((e) => ({
      key: e.dataset.galCell,
      side: e.querySelector("[data-gal-side]")?.dataset.galSide ?? "",
      same: Number(e.querySelector("[data-gal-same]")?.dataset.galSame ?? 0),
    }))`);

/** ช่องที่เห็นอยู่แต่ภาพยังไม่ขึ้น */
const empty = () =>
  c.evaluate(`[...document.querySelectorAll("[data-gal-cell]")]
    .filter((e) => e.checkVisibility() && !e.querySelector(".gimg img")?.naturalWidth).length`);

async function gallery({ original, encoded, cut }) {
  const at = (path, n) => `${path}|${n}`;
  await like(original, [SAME, 500]);
  // เฟรมถัดไปหนึ่งเฟรมไม่ใช่เฟรมเดียวกัน
  await like(encoded, [SAME, SAME + 1]);
  await like(cut, [SAME - SCENE[0]]);
  await t.page("gallery");
  await until(() => t.has(`[data-gal-item="${CSS_ESC(original)}"]`), 15_000);
  await c.click('[data-gal-kind="still"]');
  await c.click(`[data-gal-item="${CSS_ESC(original)}"]`);
  check(
    "สามไฟล์อยู่ในกลุ่มของต้นฉบับ และรู้ว่าเป็นเฟรมเดียวกัน",
    await until(async () => (await cells()).filter((x) => x.same === 3).length === 3, 60_000),
    await cells(),
  );
  const all = await cells(),
    trio = all.filter((x) => x.same);
  check(
    "ป้ายถูกไฟล์ อยู่ติดกัน ต้นฉบับก่อน",
    JSON.stringify(trio.map((x) => [x.key, x.side])) ===
      JSON.stringify([
        [at(original, SAME), "original"],
        [at(encoded, SAME), "encoded"],
        [at(cut, SAME - SCENE[0]), "cut"],
      ]) && all.indexOf(trio[2]) - all.indexOf(trio[0]) === 2,
    trio,
  );
  check("เฟรมอื่นไม่ถูกนับรวม", all.length === 5 && all.filter((x) => !x.same).length === 2, all);
  check("ภาพขึ้นจริงทุกช่อง", await until(async () => (await empty()) === 0, 90_000), await empty());
  await c.shot(join(SHOTS, "เฟรมเดียวกันสามไฟล์.png"));
  await c.click("[data-gal-one]");
  check(
    "เฟรมละภาพเดียว เหลือของต้นฉบับ",
    await until(async () => {
      const left = await cells();
      return left.length === 3 && left.filter((x) => x.same).every((x) => x.key === at(original, SAME));
    }, 5000),
    await cells(),
  );
  await c.shot(join(SHOTS, "เฟรมละภาพเดียว.png"));
  await c.click("[data-gal-one]");
}
const CSS_ESC = (s) => s.replaceAll("\\", "\\\\");

/** คลิกขวาภาพของฉากที่ตัด แล้วเทียบเฟรม ทุกไฟล์ต้องขึ้นเฟรมเลขเดียวกัน */
async function compare({ cut }) {
  const spot = await c.box(`[data-gal-cell="${CSS_ESC(cut)}|${SAME - SCENE[0]}"]`);
  for (const type of ["mousePressed", "mouseReleased"])
    await c.send("Input.dispatchMouseEvent", { type, x: spot.x, y: spot.y, button: "right", clickCount: 1 });
  await until(() => t.has('[data-gal-menu] [data-ctx="compare"], [data-gal-menu]'), 3000, 40);
  await c.evaluate(
    `[...document.querySelectorAll("[data-gal-menu] button, [data-gal-menu] [role=menuitem]")].find((e) => e.textContent.includes("เทียบเฟรม")).click()`,
  );
  const s = screenKit(L),
    files = () => c.evaluate(`[...document.querySelectorAll("[data-cmp-file]")].map((e) => e.dataset.sure)`);
  check(
    "หน้าเทียบเปิดสามไฟล์ รู้เฟรมที่ตรงกันครบ",
    await until(
      async () =>
        s.ready().then(async (on) => on && (await files()).length === 3 && (await files()).every((x) => x !== "none")),
      90_000,
    ),
    await files(),
  );
  const seen = [];
  for (const n of [1, 2, 3]) {
    await s.file(n);
    seen.push((await s.read(join(SHOTS, `เทียบไฟล์ ${n}.png`))).number);
  }
  check(
    "เลขที่เผาในภาพเป็นเฟรมเดียวกันทุกไฟล์",
    seen.every((n) => n === SAME),
    seen,
  );
}

try {
  const files = await make();
  await gallery(files);
  await compare(files);
} catch (e) {
  check("ทำจนจบ", false, e.message);
} finally {
  await invoke("set_settings", { patch: { anim } });
  await takeOurs(c.evaluate, TEMP);
  await L.finish();
}
