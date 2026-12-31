// เมนูท่า คลังภาพ แดชบอร์ด และแถวท่าในหน้าดูหนัง ในโปรแกรมจริง กับท่อนหนังจริงสิบนาที (lib/real-film.mjs) ห้ามใช้วิดีโอสีล้วน (BUGS ข้อ 1232)
// ใช้: node scripts/check-poses-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) · ท่อนหนังตัดด้วย lib/real-film.mjs --cut
// นับก่อนกับหลังติดแท็กหนังเทส ต่างกันเท่าที่ติดพอดี ของที่พี่กันติดไว้จึงไม่ทำให้ตัวเลขเพี้ยน · คืนคลัง ค่าตั้ง สมุดท่า และแท็กให้
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { DATA, sleep } from "./check-encode-live/guard.mjs";
import { openLive, rescan } from "./check-scene/live.mjs";
import { FILM } from "./lib/real-film.mjs";

const SHOTS = "test-media/ผลเทส/แท็กฉาก/ภาพ-จริง",
  TAGS = join(DATA, "scene-tags");
if (!existsSync(FILM)) {
  console.log("✗ ยังไม่มีท่อนหนังจริง ตัดด้วย node scripts/lib/real-film.mjs --cut <ไฟล์ .ts> <เริ่มวินาทีที่>");
  process.exit(1);
}
const L = await openLive("poses", SHOTS),
  { c, t, invoke, until, check, TEMP } = L,
  dir = join(TEMP, "หนังผู้ใหญ่"),
  file = join(dir, "TAGP-001 ท่อนจริง.ts"),
  /** เฟรมต่อวินาทีของท่อนหนังจริง */
  FPS = 30,
  POSE = "Lotus",
  shot = (name) => c.shot(join(SHOTS, `${name}.png`)),
  num = (css) =>
    c.evaluate(
      `Number((document.querySelector(${JSON.stringify(css)})?.innerText.match(/[\\d,]+/) ?? ["0"])[0].replace(",", ""))`,
    ),
  span = (id, name, from, to, more = {}) => ({
    id,
    kind: "pose",
    name,
    from,
    to,
    frames: [Math.round(from * FPS), Math.round(to * FPS) - 1],
    liked: false,
    cast: [],
    ...more,
  }),
  save = async (body) => {
    const { rev } = (await invoke("filmtag_open", { path: file, movie: null })).tags;
    return invoke("filmtag_save", { path: file, movie: null, rev, body });
  },
  EMPTY = { spans: [], pins: [], cuts: null, done: false };
let book = null;

try {
  mkdirSync(dir, { recursive: true });
  copyFileSync(FILM, file);
  const { settings } = await invoke("get_settings");
  await invoke("set_settings", {
    patch: { folders: [...settings.folders, dir], adultFolders: [...(settings.adultFolders ?? []), dir] },
  });
  await rescan(invoke);
  await c.evaluate("location.reload()").catch(() => {});
  await until(() => t.has("[data-navlist] .nav").catch(() => false), 20_000);
  await rescan(invoke);
  check("หนังเทสขึ้นชั้น", !!(await L.movieAt(file)));
  book = await invoke("pose_book");

  // ก่อนติดแท็ก
  await t.page("poses");
  check("เมนูท่าพร้อม", await until(() => t.has('[data-poses][data-state="ready"]'), 15_000));
  const card = `[data-ps-card="${POSE}"]`,
    before = await num(`${card} .ps-count`),
    got = await c.evaluate(`Number(document.querySelector("[data-ps-got]").dataset.psGot)`);

  await save({
    ...EMPTY,
    spans: [span("L1", POSE, 60, 120, { liked: true }), span("L2", "Cowgirl", 120, 200), span("L3", POSE, 400, 460)],
    pins: [{ id: "P1", who: "male", how: "face", at: 440, frame: Math.round(440 * FPS), end: null, liked: false }],
    done: true,
  });
  check(
    `ติดแท็กแล้วตัวเลขบนการ์ดเพิ่มสองครั้ง เดิม ${before}`,
    await until(async () => (await num(`${card} .ps-count`)) === before + 2, 5000),
    await num(`${card} .ps-count`),
  );
  const now = await c.evaluate(`Number(document.querySelector("[data-ps-got]").dataset.psGot)`);
  check("เก็บท่าได้เพิ่ม หรือเท่าเดิมถ้าเคยเจอแล้ว", now >= got, [got, now]);
  check(
    "รูปบนการ์ดมาจากหนัง",
    await until(() => t.has(`${card} [data-ps-face="video"] img`), 20_000),
    await c.evaluate(`document.querySelector('${card} [data-ps-face]')?.dataset.psFace`),
  );
  await c.click(card);
  await until(() => t.has("[data-ps-detail]"), 3000);
  await sleep(500);
  check(
    "การ์ดที่กดยังอยู่ในจอหลังแผงกาง",
    await c.evaluate(
      `(() => { const r = document.querySelector('${card}').getBoundingClientRect(); return r.top >= 80 && r.bottom <= innerHeight; })()`,
    ),
  );
  await shot("เมนูท่า");

  // ภาพวาดของท่า ใส่แล้วขึ้น เอาออกแล้วกลับ
  await invoke("pose_edit", {
    edit: { kind: "art", pose: POSE, file: resolve(join(SHOTS, "เมนูท่า.png")) },
    builtin: [POSE],
  });
  const { art } = await invoke("pose_book");
  check(
    "ใส่ภาพวาดแล้วเก็บเป็นสำเนาของโปรแกรม",
    !!art[POSE] && existsSync(art[POSE]) && !art[POSE].includes("ภาพ-จริง"),
    art,
  );

  // คลังภาพของท่านี้
  await c.click("[data-ps-scenes]");
  const scenes = `document.querySelectorAll('[data-gal-item][data-kind="scene"]').length`;
  check(
    "กดดูทุกฉากแล้วคลังภาพขึ้นฉากของท่านี้",
    await until(async () => (await c.evaluate(scenes)) >= before + 2, 20_000),
    await c.evaluate(scenes),
  );
  const covers = `[...document.querySelectorAll('[data-gal-item][data-kind="scene"] img')].filter((i) => i.complete && i.naturalWidth).length`;
  check("หน้าปกของฉากขึ้นครบ", await until(async () => (await c.evaluate(covers)) >= 2, 40_000), await c.evaluate(covers));
  await shot("คลังภาพของท่า");

  await t.page("dashboard");
  await until(() => t.has(".adash-seg"), 8000);
  await c.evaluate(
    `[...document.querySelectorAll(".adash-seg button")].find((b) => b.innerText.trim() === "ท่า").click()`,
  );
  check("แดชบอร์ดมีแถวของท่านี้", await until(() => t.has(`[data-pd-row="${POSE}"]`), 8000));
  await sleep(500);
  await shot("แดชบอร์ดท่า");

  // หน้าดูหนังมีแถวท่า กดแล้วไปช่วงนั้น
  await L.watch(file);
  check(
    "เส้นเวลาหน้าดูหนังมีสามช่วงกับหนึ่งหมุด",
    await until(
      () =>
        c.evaluate(
          `document.querySelectorAll("[data-ws-pose-bar]").length === 3 && document.querySelectorAll("[data-ws-pin]").length === 1`,
        ),
      10_000,
    ),
  );
  await sleep(800);
  await shot("แถวท่าดูหนัง");
  await c.click('[data-ws-pose-bar="Cowgirl"]');
  check(
    "กดช่วงแล้วหนังไปต้นช่วงนั้น",
    await until(async () => Math.abs((await invoke("mpv_state")).t - 120) < 1.5, 15_000),
    await invoke("mpv_state"),
  );
} catch (e) {
  check("ทำจนจบ", false, e.message);
} finally {
  const end = async (name, run) => run().catch((e) => check(name, false, e.message));
  await end("ล้างแท็กของหนังเทส", () => save(EMPTY));
  if (book) {
    await end("คืนภาพวาดของท่า", async () => {
      await invoke("pose_edit", { edit: { kind: "art", pose: POSE, file: book.art[POSE] ?? null }, builtin: [POSE] });
      check("สมุดท่าของพี่กันเท่าเดิม", JSON.stringify(await invoke("pose_book")) === JSON.stringify(book));
    });
  }
  for (const f of existsSync(TAGS) ? readdirSync(TAGS, { withFileTypes: true }) : [])
    if (f.isFile() && readFileSync(join(TAGS, f.name), "utf8").includes("scene-live-poses"))
      rmSync(join(TAGS, f.name), { force: true });
  await L.finish();
}
