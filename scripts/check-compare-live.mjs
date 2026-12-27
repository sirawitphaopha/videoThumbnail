// หน้าเทียบเฟรมในโปรแกรมจริง เลขที่เผาในภาพของทุกไฟล์ต้องตรงกันทุกเฟรมที่โปรแกรมเลือก (แผน encode ชั้น 4.1)
// ใช้: node scripts/check-compare-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) · สร้างไฟล์เทสด้วย node scripts/make-test-media.mjs --only=compare
// เลขเฟรมอ่านจากภาพที่โปรแกรมส่งมาและจากจอ ไม่เชื่อเลขที่โปรแกรมบอก · คำตอบที่ถูกอ่านจากไฟล์หนังตรง ๆ (check-compare/live-truth.mjs)
// ของพี่กันจำไว้แล้วคืนให้ (check-scene/live.mjs) · ไฟล์เทสเป็นสำเนาในโฟลเดอร์ชั่วคราว ชุดที่ตัวตรวจบันทึกเอาออกเองตอนจบ
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { enterCompare } from "./check-compare/enter.mjs";
import {
  CUTS,
  factsOf,
  framesOf,
  lightOf,
  makeStranger,
  running,
  wanted,
  worstOff,
} from "./check-compare/live-truth.mjs";
import { screenKit } from "./check-compare/live-screen.mjs";
import { invoker } from "./check-encode-live/guard.mjs";
import { openLive } from "./check-scene/live.mjs";
import { connect } from "./lib/cdp-client.mjs";
import { readFrames } from "./lib/frame-code.mjs";
import { COMPARE_MEDIA, FPS, HEAD, compareMedia } from "./make-test-media/compare-files.mjs";
import { encodeMedia } from "./make-test-media/encode-files.mjs";

const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-4.1-จริง",
  /** เฟรมที่ตัวตรวจถามเอง ขอบหัวเรื่องที่ตัด ฉากนิ่ง ก่อนและหลังตัดฉาก เฟรมสุดท้าย */
  EXTRA = [HEAD, HEAD + 1, 300, 1000, 1001, 1319, 1320, 1439],
  LIKES = [330, 905];

for (const file of [encodeMedia("main"), ...Object.keys(COMPARE_MEDIA).map(compareMedia)])
  if (!existsSync(file)) {
    console.log(`✗ ไม่มีไฟล์เทส ${file} · สร้างด้วย node scripts/make-test-media.mjs --only=compare`);
    process.exit(1);
  }
{
  const c = await connect({ guard: false }),
    ready = await invoker(c.evaluate)("cmp_sets").then(
      () => true,
      (e) => e.message,
    );
  c.close();
  if (ready !== true) {
    console.log(`✗ ยังไม่เริ่ม โปรแกรมที่เปิดอยู่ยังไม่มีคำสั่งของหน้าเทียบเฟรม · ${ready.slice(0, 160)}`);
    process.exit(1);
  }
}

const L = await openLive("compare", SHOTS),
  { c, t, invoke, check, TEMP } = L,
  mine = await invoke("cmp_sets");
/** รอคำสั่งที่ใช้เวลานาน ไม่ตั้งเวลาตายตัว เงียบเกินสามนาทีจึงนับว่าค้าง */
async function waitFor(name, work) {
  let end = null;
  const from = Date.now(),
    answer = work.then(
      (value) => (end = { value }),
      (error) => (end = { error }),
    );
  if (!(await t.finish(TEMP, async () => !!end))) throw new Error(`${name} ค้างเกินสามนาที`);
  await answer;
  if (end.error) throw end.error;
  return { value: end.value, seconds: (Date.now() - from) / 1000 };
}
const refused = (work) =>
  work.then(
    () => "",
    (e) => e.message,
  );

const FILES = [
  { key: "main", name: "ต้นฉบับ", from: encodeMedia("main"), offset: 0, list: Array.from({ length: 1440 }, (_, n) => n) },
  ...[
    ["plain", "แปลงธรรมดา"],
    ["head", `ตัดหัว ${HEAD} เฟรม`],
    ["rate", "เฟรมเรตใหม่ 720p"],
  ].map(([key, name]) => ({
    key,
    name,
    from: compareMedia(key),
    offset: COMPARE_MEDIA[key].offset,
    list: COMPARE_MEDIA[key].frames,
  })),
].map((f) => ({ ...f, path: join(TEMP, `ไฟล์เทสเทียบเฟรม ${f.name}.mkv`) }));
const [main] = FILES,
  stranger = join(TEMP, "ไฟล์เทสเทียบเฟรม คนละเรื่อง.mkv");

/** เปิดไฟล์ ข้อมูลตรงกับไฟล์จริง ต้นฉบับเดาถูก แล้วจับคู่ให้ครบ */
async function open() {
  const { files, base, notes } = await invoke("cmp_open", { paths: FILES.map((f) => f.path) });
  check("เปิดได้ครบทุกไฟล์", files.length === FILES.length && !notes.length, { files: files.length, notes });
  check("เดาว่าไฟล์บิตเรตสูงสุดเป็นต้นฉบับ", base === main.path, base);
  for (const f of FILES) {
    const got = files.find((x) => x.path === f.path)?.facts,
      real = factsOf(f.path);
    check(
      `${f.name} ขนาดกับเฟรมเรตตรงกับไฟล์`,
      got?.width === real.width && got.height === real.height && Math.abs(got.fps - real.fps) < 0.02,
      { ได้: got, ต้องเป็น: real },
    );
  }
  for (const f of FILES.slice(1)) {
    const { value: got, seconds } = await waitFor(
      "จับคู่เฟรม",
      invoke("cmp_match", { base, path: f.path, at: 330 / FPS }),
    );
    check(
      `${f.name} หาเจอว่าห่างกัน ${f.offset.toFixed(3)} วินาที`,
      got.sure !== "none" && Math.abs(got.offset - f.offset) < 0.5 / FPS,
      got,
    );
    console.log(`  หาใช้ ${seconds.toFixed(1)} วินาที คะแนน ${got.score}`);
    Object.assign(
      files.find((x) => x.path === f.path),
      { offset: got.offset, sure: got.sure },
    );
  }
  const { value: still } = await waitFor(
    "จับคู่จากฉากนิ่ง",
    invoke("cmp_match", { base, path: FILES[2].path, at: 1080 / FPS }),
  );
  check(
    "เริ่มหาจากฉากนิ่ง ได้ระยะที่ถูก หรือบอกว่าหาไม่เจอ ห้ามเดา",
    still.sure === "none" || Math.abs(still.offset - FILES[2].offset) < 0.5 / FPS,
    still,
  );
  makeStranger(stranger);
  const { value: lost } = await waitFor("จับคู่คนละเรื่อง", invoke("cmp_match", { base, path: stranger, at: 5 }));
  check("คนละเรื่อง บอกว่าหาไม่เจอพร้อมเหตุผล", lost.sure === "none" && /[ก-๙]/.test(lost.why ?? ""), lost);
  return { id: "", name: "ตัวตรวจเทียบเฟรม", made: 0, base, files, frames: [] };
}

/** เฟรมที่โปรแกรมเลือก มืดสว่างจริง ไม่ชิดกัน ไม่ใช่ช่วงตัดฉาก */
async function pick(base) {
  const { value: got, seconds } = await waitFor(
      "เลือกเฟรม",
      invoke("cmp_pick", { base, dark: 4, bright: 3, fast: 3, likes: LIKES.map((n) => n / FPS) }),
    ),
    light = await lightOf(main.path),
    frames = got.map(({ at, why }) => ({ n: Math.round(at * FPS), why })),
    of = (why) => frames.filter((f) => f.why === why).map((f) => f.n),
    sorted = frames.map((f) => f.n).sort((a, b) => a - b);
  check(`เลือกเฟรมไม่ถึงสิบวินาที`, seconds < 10, seconds);
  check("มืดสี่ สว่างสาม เร็วสาม", of("dark").length === 4 && of("bright").length === 3 && of("fast").length === 3, frames);
  check("หัวใจได้ครบ", JSON.stringify(of("like").sort()) === JSON.stringify([...LIKES].sort()), of("like"));
  check(
    "เฟรมมืดทุกเฟรมมืดกว่าเฟรมสว่างทุกเฟรม",
    Math.max(...of("dark").map((n) => light[n])) < Math.min(...of("bright").map((n) => light[n])),
    Object.fromEntries(frames.map((f) => [`${f.why} ${f.n}`, Math.round(light[f.n])])),
  );
  const own = sorted.filter((n) => !LIKES.includes(n));
  check(
    "ไม่เอาเฟรมดำสนิท",
    own.every((n) => light[n] > 3),
    own,
  );
  check(
    "ไม่เอาเฟรมที่ตัดฉากพอดี",
    own.every((n) => !CUTS.some((x) => n === x || n === x - 1)),
    own,
  );
  check(
    "ห่างกันไม่ต่ำกว่าสองเปอร์เซ็นต์ของเรื่อง",
    own.slice(1).every((n, i) => n - own[i] >= 1440 * 0.02 - 1),
    own,
  );
  return sorted;
}

/** ภาพของทุกไฟล์ทุกเฟรม อ่านเลขจากภาพเทียบกับไฟล์จริง */
async function shoot(set, frames) {
  const truth = await Promise.all(FILES.map(async (f) => ({ ...f, times: await framesOf(f.path) })));
  const tally = Object.fromEntries(FILES.map((f) => [f.key, { wrong: [], type: [], size: [], notes: [], seen: 0 }]));
  let bad = 0;
  for (const n of frames)
    for (const f of truth) {
      const want = wanted(f, n / FPS),
        name = `เฟรม ${n} ${f.name}`,
        ask = invoke("cmp_frame", { set, at: n / FPS, path: f.path }),
        note = tally[f.key];
      if (!want.length) {
        const why = await refused(ask);
        check(`${name} อยู่นอกช่วงของไฟล์ บอกเป็นภาษาไทย`, /[ก-๙]/.test(why), why);
        continue;
      }
      const { value: shot } = await waitFor(name, ask),
        [burned] = readFrames(shot.file),
        real = f.times[shot.frame];
      note.seen++;
      if (!want.includes(burned)) note.wrong.push([n, burned]);
      if (shot.type && real?.type !== shot.type) note.type.push([n, shot.type, real?.type]);
      const { width, height } = factsOf(shot.file);
      if (width !== 1920 || height !== 1080 || shot.shown.width !== 1920) note.size.push([n, width, height]);
      if (!!shot.notes.length !== (f.key === "rate")) note.notes.push([n, shot.notes]);
      if (f.key === "main" && bad < 9) bad = Math.max(bad, worstOff(shot.file, f.path, n));
    }
  for (const f of FILES) {
    const { wrong, type, size, notes, seen } = tally[f.key];
    check(`${f.name} เลขที่เผาในภาพถูกทุกเฟรม ${seen} เฟรม`, seen > 0 && !wrong.length, wrong.slice(0, 6));
    check(`${f.name} ชนิดเฟรมตรงกับไฟล์`, !type.length, type.slice(0, 6));
    check(`${f.name} ภาพเท่าต้นฉบับทุกเฟรม`, !size.length, size.slice(0, 4));
    check(`${f.name} ปรับขนาดแล้วบอก ไม่ได้ปรับไม่บอก`, !notes.length, notes.slice(0, 3));
  }
  check("ภาพของต้นฉบับตรงกับไฟล์ทุกจุด ต่างไม่เกินสองระดับสี", bad <= 2, bad);
}

/** ขอซ้อนกันเร็ว ๆ ตัวสุดท้ายต้องได้ภาพของตัวเอง ไม่มีโปรเซสค้าง */
async function rush(set) {
  const before = running(),
    asks = Array.from({ length: 12 }, (_, i) =>
      invoke("cmp_frame", { set, at: (500 + i * 40) / FPS, path: main.path }),
    );
  const all = await Promise.allSettled(asks),
    last = all.at(-1);
  check("ขอซ้อนสิบสองครั้ง ตัวสุดท้ายได้ภาพถูก", last.value && readFrames(last.value.file)[0] === 940, last.reason?.message);
  check(
    "ตัวที่ได้ภาพมา ได้ภาพของตัวเองทุกตัว",
    all.every((r, i) => !r.value || readFrames(r.value.file)[0] === 500 + i * 40),
  );
  check("ไม่เหลือ ffmpeg ค้าง", await t.until(() => running() <= before, 15000, 300), [before, running()]);
}

/** ลำดับบนแถบของเฟรมที่มีครบทุกไฟล์ ไม่เกินสี่เฟรมกระจายทั้งเรื่อง · ไฟล์ที่ตัดหัวไม่มีเฟรมต้นเรื่อง */
async function shared(s) {
  await t.until(() => c.evaluate(`document.querySelectorAll("[data-cmp-frame]").length > 4`), 60000, 100);
  const total = await c.evaluate(`document.querySelectorAll("[data-cmp-frame]").length`),
    list = [];
  for (let i = 0; i < total; i++) {
    await s.frame(i);
    if ((await s.read(join(TEMP, `หา-${i}.png`))).number >= HEAD) list.push(i);
  }
  return list.filter((_, k) => k % Math.ceil(list.length / 4) === 0);
}

/** บนจอ กดทุกเฟรมทุกไฟล์ เลขที่อ่านจากจอต้องตรงกัน และภาพอยู่ที่เดิม */
async function screen(frames) {
  const s = screenKit({ c, t, TEMP });
  await c.evaluate(
    `(${enterCompare})(${JSON.stringify({ files: FILES.map(({ path }) => ({ path })), at: frames.find((n) => n >= HEAD) / FPS })})`,
  );
  check("หน้าเทียบขึ้นพร้อมภาพแรก", await t.finish(TEMP, s.ready), await c.evaluate("document.title"));
  check("จับคู่ครบทุกไฟล์บนจอ", await t.finish(TEMP, s.linked), await s.sures());
  await c.shot(join(SHOTS, "เปิดหน้าเทียบ.png"));
  const places = await shared(s);
  check("มีเฟรมให้เทียบครบทุกไฟล์อย่างน้อยสามเฟรม", places.length >= 3, places);
  for (const zoom of ["fit", "real"]) {
    const picture = await s.zoom(zoom);
    if (zoom === "real") check("ขนาดจริง ภาพกว้าง 1920 จุดของจอพอดี", Math.abs(picture.w - 1920) < 0.5, picture.w);
    for (const i of places) {
      await s.frame(i);
      const seen = [];
      for (let n = 1; n <= FILES.length; n++) {
        await s.file(n);
        seen.push(await s.read(join(TEMP, `จอ-${zoom}-${i}-${n}.png`)));
      }
      const [first] = seen,
        name = `${zoom === "fit" ? "พอดีจอ" : "ขนาดจริง"} เฟรมที่ ${i + 1}`;
      check(
        `${name} เลขบนจอตรงกันทุกไฟล์`,
        first.number !== null && seen.every((x) => x.number === first.number),
        seen.map((x) => x.number),
      );
      check(
        `${name} สลับสี่ไฟล์แล้วแถบเลขอยู่ที่เดิม`,
        first.edges.length > 1 &&
          seen.every(
            (x) =>
              x.edges.length === first.edges.length && x.edges.every((e, k) => Math.abs(e - first.edges[k]) < 0.25),
          ),
        seen.map((x) => x.edges.slice(0, 3)),
      );
    }
    await c.shot(join(SHOTS, `${zoom}.png`));
  }
  await t.page("shelf");
}

/** เฟรมเรตแปรผัน ภาพต้องขึ้นก่อนโดยไม่เดาเลขเฟรม แล้วเลขที่ถูกตามมาบนจอ (AUDIT encode ข้อ 96)
    ห้าวินาทีแรก 24 เฟรมต่อวินาที หลังจากนั้น 16 วินาทีที่ 10 จึงเป็นเฟรมที่ 200 ของไฟล์นี้ */
async function uneven() {
  const path = join(TEMP, "ไฟล์เทสเทียบเฟรม แปรผัน.mkv"),
    how = "-c:v libx264 -preset ultrafast -crf 18 -an -fps_mode passthrough -enc_time_base 1:1000",
    keep = "settb=1/1000,setpts=if(lt(N\\,120)\\,N\\,120+(N-120)*1.5)/24/TB";
  const args = ["-v", "error", "-y", "-t", "20", "-i", main.path, "-vf", keep, ...how.split(" "), path];
  execFileSync("src-tauri/tools/ffmpeg.exe", args, { windowsHide: true });
  const { files, base } = await invoke("cmp_open", { paths: [main.path, path] }),
    set = { id: "", name: "", made: 0, base, files, frames: [] },
    { value: shot } = await waitFor("ภาพของไฟล์แปรผัน", invoke("cmp_frame", { set, at: 240 / FPS, path }));
  check("แปรผัน ภาพถูกเฟรมและไม่เดาเลข", readFrames(shot.file)[0] === 200 && shot.frame === null, shot.frame);
  const real = await invoke("cmp_number", { path, pts: shot.pts });
  check("แปรผัน เลขเฟรมที่ตามมาถูก", real === 200, real);
  const open = { files: [{ path: main.path }, { path }], at: 96 / FPS };
  await c.evaluate(`(${enterCompare})(${JSON.stringify(open)})`);
  const numbers = `[...document.querySelectorAll("[data-cmp-no]")].map((x) => x.dataset.cmpNo).join()`,
    came = await t.until(async () => (await c.evaluate(numbers)) === "96,96", 60000, 100);
  check("แปรผัน เลขขึ้นบนการ์ดของแต่ละไฟล์", came !== false, await c.evaluate(numbers));
  await c.shot(join(SHOTS, "แปรผัน.png"));
  await t.page("shelf");
}

try {
  mkdirSync(TEMP, { recursive: true });
  for (const f of FILES) copyFileSync(f.from, f.path);
  const set = await open(),
    picked = await pick(set.base),
    frames = [...new Set([10, ...picked, ...EXTRA])].sort((a, b) => a - b);
  await shoot(set, frames);
  await rush(set);
  await screen(picked);
  await uneven();
  const saved = await invoke("cmp_set_save", { set: { ...set, frames: picked.map((n) => n / FPS) } }),
    back = (await invoke("cmp_sets")).items.find((s) => s.id === saved.id);
  check("บันทึกชุดแล้วอ่านกลับมาครบ", back?.files.length === 4 && back.frames.length === picked.length, back?.files.length);
  // ไฟล์หายกลางทาง ไฟล์อื่นต้องยังดูได้
  rmSync(FILES[1].path);
  const why = await refused(invoke("cmp_frame", { set, at: 700 / FPS, path: FILES[1].path }));
  check("ไฟล์หายกลางทาง บอกเหตุผลเป็นภาษาไทย", /[ก-๙]/.test(why), why);
  const { value: other } = await waitFor("ไฟล์ที่เหลือ", invoke("cmp_frame", { set, at: 700 / FPS, path: FILES[2].path }));
  check("ไฟล์อื่นยังได้ภาพถูก", readFrames(other.file)[0] === 700, other.frame);
} catch (e) {
  check("ทำจนจบ", false, e.message);
} finally {
  const had = new Set(mine.items.map((s) => s.id));
  for (const s of (await invoke("cmp_sets")).items)
    if (!had.has(s.id) && s.files.every((f) => f.path.startsWith(TEMP))) await invoke("cmp_set_remove", { id: s.id });
  check("ชุดเทียบของพี่กันเท่าเดิม", JSON.stringify(await invoke("cmp_sets")) === JSON.stringify(mine));
  await L.finish();
}
