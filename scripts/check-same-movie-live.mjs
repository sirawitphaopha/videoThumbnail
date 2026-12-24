// ลองหาหนังซ้ำในโปรแกรมจริง เพิ่มห้าเรื่องที่สร้างเองขึ้นชั้น ในห้าเรื่องต้องได้คู่เดียว (BUGS ข้อ 1186 · แผน encode ชั้น 6.2 หัวข้อผ่านเมื่อ)
// ใช้: node scripts/check-same-movie-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1)
// ไม่ถอดโฟลเดอร์ของพี่กันออกจากชั้น หนังในคลังทั่วไปจึงถูกอ่านด้วย อ่านอย่างเดียว ไม่บอกชื่อ · คู่ที่บอกว่าไม่ใช่ สำรองแล้วคืน
import { copyFileSync, existsSync, renameSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { openLive } from "./check-scene/live.mjs";
import { sleep } from "./check-encode-live/guard.mjs";
import { makeMovies } from "./make-test-media/same-movie.mjs";

const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-6.2-จริง",
  LOCAL = process.env.TEST_LOCAL ?? join(process.env.LOCALAPPDATA ?? "", "com.pkh.medikammer"),
  APART = join(LOCAL, "lookalike", "not-same.json"),
  KEPT = `${APART}.ก่อนตรวจ`;
if (existsSync(APART)) copyFileSync(APART, KEPT);
const L = await openLive("same", SHOTS),
  { c, invoke, until, check, TEMP } = L,
  js = (s) => c.evaluate(s);

try {
  const films = makeMovies(join(TEMP, "หนัง")),
    sizes = Object.values(films).map((f) => [f, statSync(f).size, statSync(f).mtimeMs]);
  await L.shelve([dirname(films.big)]);
  const lib = (await invoke("get_library")).movies.filter((m) => m.path.startsWith(TEMP));
  check("ห้าเรื่องที่สร้างอยู่บนชั้น", lib.length === 5, lib.length);
  const id = Object.fromEntries(Object.entries(films).map(([k, path]) => [k, lib.find((m) => m.path === path)?.id]));

  await L.t.page("check");
  await c.click('[data-dup-tab="dup"]');
  await until(() => js(`!!document.querySelector("[data-dup-start]:not([aria-disabled])")`), 10_000);
  await c.shot(join(SHOTS, "ก่อนหา.png"));
  const from = Date.now();
  await c.click("[data-dup-start]");
  const state = () => invoke("dup_state", { adult: false });
  const { total } = await state();
  const done = await until(async () => ((s) => !s.running && s.done === s.total)(await state()), 1_800_000, 1000);
  check(`ไล่ครบ ${total} เรื่องใน ${((Date.now() - from) / 1000).toFixed(0)} วินาที`, done);
  const mine = (x) => lib.some((m) => m.id === x),
    now = await state(),
    pairs = now.pairs.filter((p) => p.ids.every(mine));
  check("อ่านภาพห้าเรื่องที่สร้างได้หมด", !now.failed.some((f) => mine(f.id)), now.failed.length);
  check("หนังจริงไม่ถูกจับคู่กับเรื่องที่สร้าง", !now.pairs.some((p) => p.ids.filter(mine).length === 1));
  const want = [id.big, id.small].sort().join();
  check(
    "เจอคู่เดียว คือเรื่องเดียวกันคนละขนาดคนละขอบดำ ไม่จับสองตอนที่เพลงเปิดเดียวกัน",
    pairs.length === 1 && [...pairs[0].ids].sort().join() === want,
    pairs.map((p) => p.ids.map((x) => lib.find((m) => m.id === x)?.name)),
  );
  const [pair] = pairs,
    shift = pair && (pair.ids[0] === id.small ? pair.at[0] - pair.at[1] : pair.at[1] - pair.at[0]);
  check("ภาพที่ให้เทียบเป็นช่วงเดียวกัน ชดเชยโลโก้สิบวินาทีแล้ว", Math.abs(shift - 10) <= 1.5, shift);
  const card = `[data-dup-pair="${pair?.ids.join("|")}"]`;
  await js(`document.querySelector(${JSON.stringify(card)})?.scrollIntoView({ block: "center" })`);
  const pictures = `[...document.querySelectorAll(${JSON.stringify(`${card} img`)})].filter((i) => i.naturalWidth).length`;
  check("ภาพของสองไฟล์ขึ้นบนจอ", await until(async () => (await js(pictures)) === 2, 20_000), await js(pictures));
  await c.shot(join(SHOTS, "เจอคู่.png"));

  await c.click(`${card} [data-dup-not]`);
  check(
    "บอกว่าไม่ใช่แล้วคู่หาย",
    await until(async () => !(await js(`!!document.querySelector(${JSON.stringify(card)})`)), 5000),
  );
  check(
    "จำลงไฟล์แล้ว",
    (await state()).pairs.find((p) => p.ids.join() === pair.ids.join())?.apart === true && existsSync(APART),
  );
  await invoke("dup_not", { a: pair.ids[0], b: pair.ids[1], apart: false });
  await c.click("[data-dup-start]").catch(() => {});
  await sleep(600);
  check("กดหาซ้ำไม่อ่านใหม่", (await state()).done === total && !(await state()).running);
  check(
    "ไฟล์หนังไม่ถูกแตะ",
    sizes.every(([f, size, at]) => statSync(f).size === size && statSync(f).mtimeMs === at),
  );
} catch (e) {
  check("ทำจนจบ", false, String(e));
} finally {
  await invoke("dup_stop").catch(() => {});
  if (existsSync(KEPT)) renameSync(KEPT, APART);
  else rmSync(APART, { force: true });
  await L.finish();
}
