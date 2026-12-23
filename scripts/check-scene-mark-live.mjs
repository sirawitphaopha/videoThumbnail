// จำฉากจากหน้าดูหนังในโปรแกรมจริง เฟรมที่จำต้องตรงกับเลขที่เผาในภาพ ปิดเปิดโปรแกรมแล้วยังครบ ย้ายไฟล์แล้วตามไป (BUGS ข้อ 1112 · แผน encode ชั้น 2.1 หัวข้อผ่านเมื่อ)
// ใช้: node scripts/check-scene-mark-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1)
//   --leave ทิ้งฉากเทสไว้ในโปรแกรม แล้วปิดเปิดโปรแกรมเอง ตามด้วย --back ตรวจว่ายังครบแล้วลบ
// หนังเทสสามแบบ ปกติ ภาพเริ่มช้าครึ่งวินาที เฟรมเรตแปรผัน · ของพี่กันจำไว้แล้วคืนให้ (check-scene/live.mjs)
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { basename, dirname, join } from "node:path";
import { burned, openLive } from "./check-scene/live.mjs";
import { DIR } from "./lib/settings-guard.mjs";
import { connect } from "./lib/cdp-client.mjs";
import { invoker, sleep } from "./check-encode-live/guard.mjs";
import { readFrames } from "./lib/frame-code.mjs";

const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-2.1-จริง",
  LEFT = join(DIR, "scene-mark-left.json"),
  has = (flag) => process.argv.includes(flag);

if (has("--back")) {
  // โปรแกรมเปิดใหม่แล้ว ฉากต้องเหมือนตอนก่อนปิดทุกช่อง
  const was = JSON.parse(readFileSync(LEFT, "utf8")),
    c = await connect(),
    invoke = invoker(c.evaluate),
    now = (await invoke("scene_list", { movie: null, path: null })).items.filter((s) => was.some((w) => w.id === s.id)),
    // ไฟล์เทสถูกลบและไม่อยู่บนชั้นแล้ว ช่อง here กับเลขเรื่องจึงต่างได้
    flat = (list) =>
      JSON.stringify(list.map((s) => ({ ...s, here: null, movie: null })).sort((a, b) => a.id.localeCompare(b.id))),
    ok = was.length > 0 && flat(now) === flat(was);
  console.log(`${ok ? "✓" : "✗"} ปิดเปิดโปรแกรมแล้วฉากครบทุกช่อง ${now.length} จาก ${was.length}`);
  if (!ok) console.log(flat(was), "\n", flat(now));
  await invoke("scene_remove", { ids: was.map((s) => s.id) });
  rmSync(LEFT, { force: true });
  c.close();
  process.exit(ok ? 0 : 1);
}

/** pairs เลขเฟรมเริ่มกับเฟรมสุดท้าย นับจากเฟรมแรกของไฟล์ · เฟรมเดียว กลางเรื่อง และเฟรมสุดท้ายของไฟล์ */
// prettier-ignore
const FILMS = [
  { key: "main", title: "ไฟล์เทสจำฉาก ปกติ", first: 0, pairs: [[100, 171], [612, 612], [1300, 1439]] },
  { key: "lateVideo", title: "ไฟล์เทสจำฉาก ภาพเริ่มช้า", first: 240, pairs: [[0, 60], [200, 239]] },
  { key: "vfr", title: "ไฟล์เทสจำฉาก เฟรมเรตแปรผัน", first: 240, pairs: [[33, 96]] },
];

const L = await openLive("mark", SHOTS),
  { c, t, until, check, TEMP } = L;

async function mark({ title, first, pairs }, path) {
  const movie = await L.watch(path);
  check(`${title} อยู่บนชั้น`, !!movie);
  for (const [a, b] of pairs) {
    const name = `${title} เฟรม ${a} ถึง ${b}`;
    await L.seek(path, movie, a);
    await c.click("[data-ws-in]");
    await L.seek(path, movie, b);
    await c.click("[data-ws-out]");
    const before = (await L.scenesOf(path)).length;
    await c.click("[data-ws-keep]");
    if (!check(`${name} จำได้`, await until(async () => (await L.scenesOf(path)).length > before, 4000, 60))) continue;
    const scene = (await L.scenesOf(path)).find((s) => s.frames[0] === a && s.frames[1] === b);
    if (
      !check(
        `${name} เลขเฟรมที่จำตรงกับที่ตั้ง`,
        scene,
        (await L.scenesOf(path)).map((s) => s.frames),
      )
    )
      continue;
    // อ่านจากไฟล์หนังตรง ๆ ช่วงเวลาที่จำต้องได้เฟรมชุดนี้พอดี ไม่ขาดไม่เกิน
    const seen = burned(path, scene.from, scene.to, TEMP),
      want = Array.from({ length: b - a + 1 }, (_, i) => first + a + i);
    check(`${name} ช่วงเวลาที่จำได้เฟรมตรงกับเลขในภาพ`, JSON.stringify(seen) === JSON.stringify(want), {
      ได้: [seen[0], seen.at(-1), seen.length],
      ต้องได้: [want[0], want.at(-1), want.length],
    });
    const covered = async () => (await L.scenesOf(path)).find((s) => s.id === scene.id)?.cover;
    if (!check(`${name} หน้าปกเสร็จ`, await until(async () => !!(await covered()), 15000))) continue;
    const { path: file, at } = await covered(),
      [shown] = readFrames(file);
    check(`${name} หน้าปกเป็นเฟรมในฉาก`, shown >= first + a && shown <= first + b, { shown, at });
  }
  await L.seek(path, movie, pairs[0][0]);
  const bars = `document.querySelectorAll("[data-ws-bar]").length`;
  check(`${title} แถบฉากบนเส้นเวลาครบ`, await until(async () => (await c.evaluate(bars)) === pairs.length, 4000, 60));
  await c.shot(join(SHOTS, `${title}.png`));
}

/** เครื่องมือตัวไหนยังอ่านไฟล์นี้อยู่ */
const readers = (path) =>
  spawnSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*${basename(path)}*' } | ForEach-Object { $_.Name + ' ' + $_.CommandLine }`,
    ],
    { encoding: "utf8", windowsHide: true },
  ).stdout.slice(0, 600);

/** เอาโฟลเดอร์ออก ใส่กลับ ย้ายไฟล์ไปโฟลเดอร์อื่น แล้วลบไฟล์ */
async function follow({ title, pairs }, path) {
  const was = await L.scenesOf(path),
    frames = JSON.stringify(was.map((s) => s.frames)),
    same = (list) => list.length === pairs.length && JSON.stringify(list.map((s) => s.frames)) === frames;
  await L.shelve([]);
  check(
    `${title} เอาโฟลเดอร์ออกแล้วฉากยังอยู่`,
    same((await L.all()).filter((s) => s.file.path === path).reverse()) || same(await L.scenesOf(path)),
  );
  await L.shelve([dirname(path)]);
  const back = await L.scenesOf(path),
    id = (await L.movieAt(path))?.id;
  check(
    `${title} ใส่โฟลเดอร์กลับแล้วฉากต่อกับเรื่องเดิม`,
    same(back) && back.every((s) => s.movie === id && s.here),
    back.map((s) => [s.movie, s.here]),
  );
  // หน้าดูหนังเปิดไฟล์ค้างไว้ ออกไปหน้าอื่นก่อนตัวเล่นจึงปล่อยไฟล์
  await t.page("shelf");
  const other = join(TEMP, "ที่ใหม่", `${title}.mkv`);
  mkdirSync(dirname(other), { recursive: true });
  const left = Date.now();
  let holder = "";
  const free = await until(
    () => {
      try {
        renameSync(path, other);
        return true;
      } catch {
        holder ||= readers(path) || "โปรแกรมเอง";
        return false;
      }
    },
    30000,
    250,
  );
  if (!check(`${title} ออกจากหน้าดูหนังแล้วโปรแกรมปล่อยไฟล์`, free, holder)) return;
  console.log(`  ปล่อยใน ${((Date.now() - left) / 1000).toFixed(1)} วินาที ${holder && `ก่อนนั้นถือโดย ${holder}`}`);
  await L.shelve([dirname(other)]);
  const moved = await L.scenesOf(other);
  check(
    `${title} ย้ายไฟล์ไปโฟลเดอร์อื่นแล้วฉากตามไป`,
    same(moved) && moved.every((s) => s.here && s.file.path === other),
    moved.map((s) => s.file.path),
  );
  rmSync(other);
  await L.shelve([]);
  const lost = (await L.all()).filter((s) => was.some((w) => w.id === s.id));
  check(
    `${title} ลบไฟล์แล้วฉากยังอยู่ บอกว่าหาหนังไม่เจอ`,
    lost.length === was.length && lost.every((s) => !s.here),
    lost.map((s) => s.here),
  );
}

try {
  const files = FILMS.map((f) => L.film(f.key, "หนัง", f.title));
  await L.shelve([join(TEMP, "หนัง")]);
  for (const [i, f] of FILMS.entries()) await mark(f, files[i]);
  const saved = (await L.all()).filter(L.ofTest);
  const text = JSON.stringify(L.onDisk());
  check("ทุกฉากลงดิสก์แล้ว", saved.length === 6 && saved.every((s) => text.includes(s.id)), saved.length);
  // เลิกทำจากแถบบอกผล
  const [film] = files;
  const movie = await L.watch(film);
  await L.seek(film, movie, 20);
  await c.click("[data-ws-in]");
  await L.seek(film, movie, 44);
  await c.click("[data-ws-out]");
  await c.click("[data-ws-keep]");
  // แถบของฉากที่จำก่อนหน้าอยู่ได้หกวินาที กดเร็วไปเป็นการเลิกทำของเรื่องก่อน
  await until(async () => (await L.scenesOf(film)).length === 4, 3000, 60);
  await until(() => t.has("[data-ws-undo]"), 3000, 40);
  await sleep(200);
  await c.click("[data-ws-undo]");
  check("เลิกทำแล้วเหลือเท่าเดิม", await until(async () => (await L.scenesOf(film)).length === 3, 3000, 60));
  if (has("--leave")) {
    writeFileSync(LEFT, JSON.stringify((await L.all()).filter(L.ofTest)));
    console.log(`ทิ้งฉากเทสไว้ ${saved.length} ฉาก ปิดเปิดโปรแกรมแล้วรัน --back`);
    L.keepScenes();
  } else await follow(FILMS[0], film);
} catch (e) {
  check("ทำจนจบ", false, e.message);
} finally {
  await L.finish();
}
