// หน้าติดแท็กฉากในโปรแกรมจริง แผนที่ภาพของหนังสองชั่วโมง กดช่องแล้วภาพตรงเวลา 16 เท่าเงียบ และแท็กลงไฟล์ (BUGS ข้อ 1229)
// ใช้: node scripts/check-tagging-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) · หนังเทสสร้างด้วย make-test-media.mjs --only=tagging
// ใช้หนังห้องสีที่สร้างเอง ไม่เปิดหนังของพี่กัน · คลัง ค่าตั้ง และแท็กของพี่กันจำไว้แล้วคืนให้ (check-scene/live.mjs)
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DATA, sleep } from "./check-encode-live/guard.mjs";
import { openLive, rescan } from "./check-scene/live.mjs";
import { tryAi } from "./check-tagging/live-ai.mjs";
import { cutsOf, lengthOf, taggingMedia } from "./make-test-media/tagging-files.mjs";

const SHOTS = "test-media/ผลเทส/แท็กฉาก/ภาพ-จริง",
  TAGS = join(DATA, "scene-tags");
if (!existsSync(taggingMedia("long"))) {
  console.log("✗ ยังไม่มีหนังเทส รัน node scripts/make-test-media.mjs --only=tagging ก่อน");
  process.exit(1);
}
const L = await openLive("tagging", SHOTS),
  { c, t, invoke, until, check, TEMP } = L,
  dir = join(TEMP, "หนังผู้ใหญ่"),
  file = join(dir, "TAGT-001 สองชั่วโมง.mkv"),
  length = lengthOf("long"),
  count = (css) => c.evaluate(`document.querySelectorAll(${JSON.stringify(css)}).length`),
  player = () => invoke("mpv_state"),
  opened = () => invoke("filmtag_open", { path: file, movie: null }),
  secs = (from) => ((Date.now() - from) / 1000).toFixed(1);

/** ไฟล์แท็กบนดิสก์ของหนังเทส · ในโฟลเดอร์มีโฟลเดอร์ย่อยของ AI ด้วย */
const ours = (mark = JSON.stringify(TEMP).slice(1, -1)) =>
  existsSync(TAGS)
    ? readdirSync(TAGS, { withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => join(TAGS, f.name))
        .filter((f) => readFileSync(f, "utf8").includes(mark))
    : [];
/** เอาแท็กของหนังเทสออกจากโปรแกรมก่อน แล้วค่อยลบไฟล์ · รวมของที่ค้างจากรอบที่ล้มกลางทาง */
async function wipe() {
  const left = (await invoke("filmtag_all")).films.filter((x) => x.file.path.includes("scene-live-"));
  for (const {
    movie,
    file: { path },
  } of left) {
    // รอบที่ล้มไปแล้ว หนังเทสถูกลบ เปิดมาล้างไม่ได้ ลบไฟล์แล้วของในโปรแกรมหายเองตอนปิดเปิด
    const got = await invoke("filmtag_open", { path, movie }).catch(() => null);
    if (!got) continue;
    const { rev } = got.tags;
    await invoke("filmtag_save", { path, movie, rev, body: { spans: [], pins: [], cuts: null, done: false } });
  }
  for (const f of ours("scene-live-")) rmSync(f, { force: true });
}

try {
  await wipe();
  mkdirSync(dir, { recursive: true });
  copyFileSync(taggingMedia("long"), file);
  const { settings } = await invoke("get_settings");
  await invoke("set_settings", {
    patch: { folders: [...settings.folders, dir], adultFolders: [...(settings.adultFolders ?? []), dir] },
  });
  await rescan(invoke);
  // หน้าจอถือค่าตั้งเดิมอยู่ ยังไม่รู้ว่าโฟลเดอร์นี้เป็นคลังผู้ใหญ่
  await c.evaluate("location.reload()").catch(() => {});
  await until(() => t.has("[data-navlist] .nav").catch(() => false), 20_000);
  await rescan(invoke);
  const movie = await L.movieAt(file);
  check("หนังเทสขึ้นชั้น", !!movie);

  check("เข้าหน้าติดแท็ก", await t.page("tagging"));
  const card = `button[data-tg-film="${movie.id}"]`;
  // คลังจริงเกือบพันเรื่อง หน้านี้วาดเฉพาะแถวใกล้จอ
  await until(() => t.has("[data-tg-pickbar] input"), 5000, 60);
  await c.click("[data-tg-pickbar] input");
  await c.type("TAGT-001");
  check("อยู่ในรายชื่อ", await until(() => t.has(card), 5000, 60));
  const begun = Date.now();
  await c.click(card);
  const first = await until(() => t.has("[data-tg-map] [data-tg-pic]"), 20_000, 40);
  check(`เห็นภาพแรกใน ${secs(begun)} วินาที`, first && Date.now() - begun < 10_000);
  const whole = await until(async () => (await t.has("[data-tg-map]")) && !(await t.has("[data-tg-share]")), 180_000);
  check(`ครบทั้งเรื่องใน ${secs(begun)} วินาที`, whole);
  const map = await invoke("filmtag_map", { path: file }),
    times = map.sheets.flatMap((s) => s.times);
  check(
    "ภาพครบตั้งแต่ต้นจนจบ ไม่มีช่วงโหว่",
    map.done &&
      times[0] < 1 &&
      times.at(-1) > length - 12 &&
      times.every((x, i) => !i || (x > times[i - 1] && x - times[i - 1] < 8)),
    [times.length, times[0], times.at(-1)],
  );
  const sure = map.cuts.filter((x) => x.sure).map((x) => x.at);
  check(
    "แบ่งซีนให้เองตรงห้องที่เปลี่ยน",
    cutsOf("long").every((at) => sure.some((x) => Math.abs(x - at) < 20)) && sure.length <= cutsOf("long").length + 1,
    [cutsOf("long"), sure],
  );
  await sleep(400);
  await c.shot(join(SHOTS, "แผนที่ทั้งเรื่อง.png"));
  const again = Date.now();
  await invoke("filmtag_map", { path: file });
  check("เปิดซ้ำใช้ของเดิม", Date.now() - again < 500, Date.now() - again);

  await tryAi(L, { file, shot: (name) => c.shot(join(SHOTS, `${name}.png`)) });

  // กดช่องแล้วตัวเล่นไปถูกเวลา
  const cell = await c.evaluate(`Number(document.querySelectorAll("[data-tg-cell]")[17].dataset.tgCell)`);
  await c.click(`[data-tg-cell="${cell}"]`);
  check("กดช่องแล้วจอเล่นขึ้น", await until(() => t.has("[data-tg-dock]"), 5000, 60));
  check(
    "ตัวเล่นอยู่ตรงเวลาของช่อง",
    await until(async () => {
      const p = await player();
      return !p.seeking && Math.abs(p.t - cell) < 0.1;
    }, 60_000),
    [await player(), cell],
  );
  check(
    "ช่องที่กดเป็นช่องที่เลือก",
    await until(
      async () => (await c.evaluate(`Number(document.querySelector(".tg-cell.on")?.dataset.tgCell)`)) === cell,
      5000,
    ),
  );
  await sleep(600);
  await c.shot(join(SHOTS, "จอเล่น.png"));

  // 16 เท่า วัดว่าเดินจริงเท่าไหร่
  await c.click('[data-tg-fast="16"]');
  await c.click('[data-sp-play="play"]');
  await sleep(1200);
  const a = await player(),
    from = Date.now();
  await sleep(3000);
  const b = await player(),
    speed = (b.t - a.t) / ((Date.now() - from) / 1000);
  check(`16 เท่าเดินได้จริง ${speed.toFixed(1)} เท่า`, speed > 12, [a, b]);
  await c.click('[data-sp-play="pause"]');
  await c.click('[data-tg-fast="16"]');

  // ลากช่วงด้วยเมาส์จริงแล้วติดท่า เฟรมกับเวลาในไฟล์ต้องตรงกัน (BUGS ข้อ 1230)
  check("เส้นเวลาพร้อม", await until(() => t.has("[data-tg-dock] [data-sp-strip][data-from]"), 60_000));
  await c.evaluate(
    `[...document.querySelectorAll("[data-tg-dock] button")].find((b) => b.innerText.includes("หนึ่งนาที")).click()`,
  );
  await sleep(500);
  const strip = await c.evaluate(
    `(() => { const r = document.querySelector("[data-tg-dock] [data-sp-strip]").getBoundingClientRect(); return [r.left, r.top, r.width] })()`,
  );
  await c.drag(strip[0] + strip[2] * 0.3, strip[1] + 36, strip[0] + strip[2] * 0.6, strip[1] + 36);
  await sleep(300);
  await c.click('[data-tg-poses] [data-tg-pose="Cowgirl"]');
  const spanned = await until(async () => (await opened()).tags.spans.length === 1, 5000),
    [span] = (await opened()).tags.spans;
  check("ลากแล้วติดท่าลงไฟล์", spanned && span.name === "Cowgirl", span);
  check(
    "เวลากับเฟรมของช่วงตรงกัน",
    Math.abs(span.from - span.frames[0] / 24) < 0.002 && Math.abs(span.to - (span.frames[1] + 1) / 24) < 0.002,
    span,
  );
  await c.shot(join(SHOTS, "ติดท่า.png"));
  const seen = await player();
  await c.click('[data-tg-finish="add"]');
  await sleep(200);
  await c.click('[data-tg-pinhow="inside"]');
  await until(async () => (await opened()).tags.pins.length === 1, 5000);
  const [pin] = (await opened()).tags.pins;
  check("ปักหมุดตรงภาพที่เห็น", !!pin && Math.abs(pin.at - seen.t) < 0.05, [pin, seen]);
  await c.click(`[data-tg-pinat="${pin.id}"]`);
  await sleep(300);
  await c.click('[data-tg-pindo="play"]');
  check(
    "ดูหมุดแล้วเริ่มก่อน 30 วินาที",
    await until(async () => {
      const p = await player(),
        from = Math.max(0, pin.at - 30);
      return !p.paused && !p.seeking && p.t >= from - 0.05 && p.t < from + 4;
    }, 15_000),
    [await player(), pin.at],
  );
  await sleep(1500);
  await c.click('[data-tg-finish="end"]');
  await until(async () => (await opened()).tags.pins[0].end !== null, 5000);
  const stopped = await player(),
    { end } = (await opened()).tags.pins[0];
  check("จบตรงนี้ จุดจบเป็นภาพที่หยุด", stopped.paused && Math.abs(end - stopped.t) < 0.15, [end, stopped]);
  await c.click('[data-tg-step="undo"]');
  check("เลิกทำแล้วจุดจบหายจากไฟล์", await until(async () => (await opened()).tags.pins[0].end === null, 5000));
  await c.click("[data-tg-close]");
  check("ปิดจอเล่นได้", await until(async () => !(await t.has("[data-tg-dock]")), 3000));

  // แท็กลงไฟล์ และรุ่นที่เก่ากว่าทับไม่ได้
  await c.click("[data-tg-done]");
  check("กดติดครบแล้วลงไฟล์", await until(async () => (await opened()).tags.done, 5000));
  check("มีไฟล์ของเรื่องนี้หนึ่งไฟล์", ours().filter((f) => f.endsWith(".json")).length === 1, ours());
  const now = (await opened()).tags,
    body = { spans: [], pins: [], cuts: cutsOf("long"), done: false };
  const old = await invoke("filmtag_save", { path: file, movie: movie.id, rev: now.rev - 1, body }).catch((e) =>
    String(e),
  );
  check("รุ่นเก่ากว่าทับไม่ได้", /stale/.test(String(old)), old);
  await invoke("filmtag_save", { path: file, movie: movie.id, rev: now.rev, body });
  check("แก้จากที่อื่นแล้วหน้านี้แบ่งหกซีน", await until(async () => (await count("[data-tg-head]")) >= 2, 5000));
  await sleep(300);
  await c.shot(join(SHOTS, "แบ่งซีน.png"));
  const hurt = await invoke("filmtag_save", {
    path: file,
    movie: movie.id,
    rev: now.rev + 1,
    body: { ...body, cuts: null },
  });
  check("คืนค่าว่าง", hurt.cuts === null);
} catch (e) {
  check("ทำจนจบ", false, e.message);
} finally {
  // โปรแกรมยังถือเล่มว่างไว้ แต่เล่มว่างไม่ขึ้นรายการไหน ลบไฟล์แล้วไม่เขียนกลับ
  // กวาดไม่ได้ก็ยังต้องคืนคลังให้ครบ
  await wipe().catch((e) => check("กวาดแท็กของหนังเทส", false, e.message));
  check("ไม่เหลือแท็กของหนังเทส", !ours("scene-live-").length);
  await L.finish();
}
