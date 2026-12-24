// ลองหาเพลงเปิดเพลงปิดในโปรแกรมจริง สี่ตอนที่สร้างเอง รู้คำตอบเป็นเลขเฟรม (BUGS ข้อ 1185 · แผน encode ชั้น 6.1 หัวข้อผ่านเมื่อ)
// ใช้: node scripts/check-skip-song-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1)
// ของพี่กันจำไว้แล้วคืนให้ (check-scene/live.mjs) · ที่จำเพลงของโฟลเดอร์เทสลบเองตอนจบ
import { createHash } from "node:crypto";
import { existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { openLive } from "./check-scene/live.mjs";
import { sleep } from "./check-encode-live/guard.mjs";
import { EPISODES, LONG, makeEpisodes, SONG } from "./make-test-media/skip-song.mjs";

const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-6.1-จริง",
  LOCAL = process.env.TEST_LOCAL ?? join(process.env.LOCALAPPDATA ?? "", "com.pkh.medikammer"),
  FPS = 24;
const L = await openLive("skip", SHOTS),
  { c, invoke, until, check, TEMP } = L,
  js = (s) => c.evaluate(s);
/** ไฟล์ที่โปรแกรมจำเพลงของโฟลเดอร์นี้ ชื่อเดียวกับ cache_file ใน Rust */
const memory = (folder) =>
  join(LOCAL, "intro", `${createHash("sha256").update(folder.toLowerCase()).digest("hex").slice(0, 32)}.json`);
let folder = "";

try {
  const films = makeEpisodes(join(TEMP, "ตอน"));
  folder = dirname(films[0]);
  await L.shelve([folder]);
  await js(`(() => { const k = "movieShelf.watchPrefs", p = JSON.parse(localStorage.getItem(k) ?? "{}");
    localStorage.setItem(k, JSON.stringify({ ...p, songs: "button", resume: false })); })()`);
  const songs = (path) => invoke("intro_get", { path, again: false });

  const from = Date.now();
  await L.watch(films[0]);
  const first = await until(async () => (await songs(films[0])).state === "ready", 120_000, 400);
  check(`เปิดตอนแรกแล้วเจอเพลงใน ${((Date.now() - from) / 1000).toFixed(0)} วินาที`, first, await songs(films[0]));
  const every = await until(
    async () => (await Promise.all(films.map(songs))).every((s) => s.state === "ready"),
    240_000,
    1000,
  );
  check("ตอนที่เหลือในโฟลเดอร์หาต่อเองเบื้องหลัง", every);

  for (const [n, { name, op, ed }] of EPISODES.entries()) {
    const got = await songs(films[n]);
    if (op === null) {
      check(`${name} ไม่มีเพลง ไม่จับผิด`, got.op.span === null && got.ed.span === null, got);
      continue;
    }
    for (const [which, at] of Object.entries({ op, ed })) {
      const span = got[which].span ?? [NaN, NaN],
        off = [span[0] - at, span[1] - at - SONG].map((s) => s * FPS);
      check(
        `${name} ${which === "op" ? "เพลงเปิด" : "เพลงปิด"} ตรงทั้งต้นและท้าย คลาดไม่เกินหนึ่งเฟรม`,
        off.every((f) => Math.abs(f) <= 1),
        { ได้: span, ต้องได้: [at, at + SONG], คลาดเฟรม: off },
      );
    }
  }

  // ปุ่มบนจอจริง ตอนที่สอง
  const [, two] = films,
    { op } = EPISODES[1],
    movie = await L.watch(two);
  await L.seek(two, movie, (op - 1) * FPS);
  check("ก่อนถึงเพลง ไม่มีปุ่ม", !(await js(`!!document.querySelector("[data-skip-intro]")`)));
  await L.seek(two, movie, (op + 20) * FPS);
  check("กลางเพลงมีปุ่ม", await until(() => js(`!!document.querySelector("[data-skip-intro]")`), 4000));
  const hole = () =>
    js(
      `(() => { const b = document.querySelector(".wsg-skip").getBoundingClientRect(), v = document.querySelector("[data-wbox]").getBoundingClientRect(); return b.width > 60 && b.bottom < v.bottom; })()`,
    );
  check("ปุ่มอยู่ในกรอบภาพ", await hole());
  await c.shot(join(SHOTS, "ปุ่มบนหนังจริง.png")).catch(() => {});
  await c.click("[data-skip-intro]");
  const want = (op + SONG) * FPS,
    frame = () =>
      js(`(() => { const w = window.__watch(); return w.table.times.findLastIndex((x) => x <= w.posMs + 1); })()`);
  check("กดแล้วไปเฟรมแรกหลังเพลงพอดี", await until(async () => (await frame()) === want, 5000), {
    อยู่: await frame(),
    want,
  });

  // ข้ามให้เองตอนเล่นจริง
  await js(
    `(() => { const k = "movieShelf.watchPrefs"; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), songs: "auto" })); })()`,
  );
  await js("location.reload()").catch(() => {});
  await sleep(4000);
  await until(() => js("!!window.__watchOpen").catch(() => false), 30_000, 500);
  const again = await L.watch(two);
  await L.seek(two, again, (op - 2) * FPS);
  await js(`document.querySelector("[data-wplay]")?.click()`);
  check("เล่นมาถึงเพลงแล้วข้ามให้เอง", await until(async () => (await frame()) >= want, 12_000, 150), await frame());
  check("ไม่เลยเข้าไปในเนื้อเรื่องเกินหนึ่งวินาที", (await frame()) - want < FPS * 2, (await frame()) - want);
  await js(`document.querySelector("[data-wplay]")?.click()`);

  // ตั้งเองแล้วยังอยู่หลังหาใหม่ของตอนอื่น
  const mine = [100.5, 190.25];
  await invoke("intro_set", { path: films[3], which: "op", span: mine });
  check("ช่วงที่ตั้งเองจำไว้", JSON.stringify((await songs(films[3])).op) === JSON.stringify({ span: mine, by: "hand" }));
  check("ที่จำอยู่ในที่เก็บของโปรแกรม ไม่ได้เขียนข้างหนัง", existsSync(memory(folder)));
  check("ความยาวตอนเทสตรงกับที่ตั้งใจ", Math.abs((await js("window.__watch().table.duration")) - LONG) < 1);
} catch (e) {
  check("ทำจนจบ", false, String(e));
} finally {
  await invoke("intro_stop").catch(() => {});
  await sleep(500);
  if (folder) rmSync(memory(folder), { force: true });
  await L.finish();
}
