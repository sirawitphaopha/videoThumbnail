// ห้องลองค่ากับคะแนนในโปรแกรมจริง ลอง crf ห้าระดับ แล้วแปลงทั้งไฟล์จริงด้วยค่าทั้งห้า ขนาดต้องอยู่ในช่วงที่คาด (แผน encode ชั้น 4.2)
// ใช้: node scripts/check-lab-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) · สร้างไฟล์เทสด้วย node scripts/make-test-media.mjs --only=encode กับ --only=compare
//   --only=ฉาก | ห้าระดับ | ขนาดทั้งไฟล์ | คะแนนทั้งไฟล์ | หยุด | ระดับล้ม | ตัดขอบดำ | HDR | ล้างไฟล์ | บนจอ
//   --engine ใช้ตัวแทนเครื่องยนต์แทนโปรแกรม ไว้พิสูจน์ตัวตรวจเอง (check-lab/live-engine.mjs) · --red ให้ตัวแทนทำผิดทีละแบบแล้วต้องแดง
// ของพี่กันจำไว้ทุกไบต์แล้วคืนให้ แม้ตัวตรวจล้มกลางทาง (check-encode-live/guard.mjs) · หนังที่ใช้เป็นสำเนาในโฟลเดอร์ชั่วคราว
import { appendFileSync, copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { hash, kit } from "./check-encode-live/kit.mjs";
import { factsOf } from "./check-compare/live-truth.mjs";
import { runCases } from "./check-lab/live-cases.mjs";
import { FPS, ffmpeg, smallFilm } from "./check-lab/live-media.mjs";
import { WRONGS, redLive } from "./check-lab/live-red.mjs";
import { LAB } from "./check-lab/names.mjs";
import { COMPARE_MEDIA, HEAD, compareMedia } from "./make-test-media/compare-files.mjs";
import { ENCODE_MEDIA, encodeMedia } from "./make-test-media/encode-files.mjs";

if (process.argv.includes("--red")) process.exit((await redLive()) ? 1 : 0);

const option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3),
  only = option("only"),
  broken = WRONGS[option("case")],
  onEngine = !!broken || process.argv.includes("--engine"),
  SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-4.2-จริง",
  TEMP = resolve(`test-media/ผลเทส/encode-lab-live-${process.pid}`),
  OUT = join(TEMP, "ไฟล์ที่แปลง"),
  film = join(TEMP, "ห้องลองค่า ต้นฉบับ.mkv"),
  start = Date.now();
let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : `  · ${JSON.stringify(info)}`}`);
  return !!ok;
};
const stop = (why) => {
  console.log(`✗ ยังไม่เริ่ม ${why}`);
  process.exit(1);
};
const over = () => {
  console.log(
    `\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${((Date.now() - start) / 1000).toFixed(0)} วินาที${onEngine ? " · ตัวแทนเครื่องยนต์ ไม่ใช่โปรแกรม" : ` · ภาพ ${SHOTS}`}`,
  );
  process.exit(fail ? 1 : 0);
};
const until = async (fn, ms, every = 100) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, every)))
    if (await fn()) return true;
  return false;
};
for (const file of ["main", "edges", "hdr10"].map(encodeMedia).concat(compareMedia("head")))
  if (!existsSync(file))
    stop(`ไม่มีไฟล์เทส ${file} · สร้างด้วย node scripts/make-test-media.mjs --only=encode กับ --only=compare`);

const { border } = ENCODE_MEDIA.edges,
  edges = factsOf(encodeMedia("edges")),
  media = {
    head: { path: compareMedia("head"), offset: COMPARE_MEDIA.head.offset },
    edges: {
      path: encodeMedia("edges"),
      crop: border,
      width: edges.width - border.left - border.right,
      height: edges.height - border.top - border.bottom,
    },
    hdr10: { path: encodeMedia("hdr10") },
  };

/** heard เหตุการณ์ lab-cell ที่ได้ยิน moved เลขที่เปลี่ยนเมื่องานเดิน finish รอแบบดูว่างานยังเดินไหม */
async function cases({ invoke, heard, moved, finish, extra }) {
  const before = await hash(film);
  /** รอคำสั่งที่ใช้เวลานาน ไม่ตั้งเวลาตายตัว · ไฟล์ลองอยู่ในโฟลเดอร์ของโปรแกรม จึงจดจังหวะลงโฟลเดอร์ของตัวตรวจให้ finish เห็นว่างานยังเดิน */
  const patient = async (name, work) => {
    let end = null,
      last = "";
    work.then(
      (value) => (end = { value }),
      (error) => (end = { error }),
    );
    const done = await finish(async () => {
      const now = String(await moved());
      if (now !== last) appendFileSync(join(TEMP, "จังหวะ.txt"), ".");
      last = now;
      return !!end;
    });
    if (!done) throw new Error(`${name} ค้างเกินสามนาทีโดยไม่คืบหน้า`);
    if (end.error) throw end.error;
    return end.value;
  };
  const w = await runCases({ invoke, check, until, finish, patient, heard, film, media, TEMP, OUT }, only);
  await extra?.(w);
  check("ไฟล์ต้นทางไบต์เท่าเดิม", (await hash(film)) === before);
}

mkdirSync(OUT, { recursive: true });
if (onEngine) {
  const { engine } = await import("./check-lab/live-engine.mjs"),
    fake = engine({ OUT, TEMP, wrong: broken?.wrong });
  try {
    await smallFilm("main", 24, film);
    media.head = { path: join(TEMP, "ตัดหัว.mkv"), offset: HEAD / FPS };
    await ffmpeg([
      ["-ss", HEAD / FPS, "-i", film, "-c:v", "libx264", "-preset", "ultrafast", "-crf", 8, media.head.path],
    ]);
    await cases({ ...fake, moved: async () => (await fake.heard()).length });
  } catch (e) {
    check("ทำจนจบ", false, e.message);
  } finally {
    fake.close();
    rmSync(TEMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
  over();
}

const { dropNote, guard, invoker, putBack } = await import("./check-encode-live/guard.mjs"),
  { PORT, connect } = await import("./lib/cdp-client.mjs"),
  { screen } = await import("./check-lab/live-screen.mjs");
{
  // โปรแกรมที่เปิดอยู่เป็นรุ่นก่อนชั้นนี้ หยุดก่อนแตะอะไร · เลขงานที่ไม่มี หยุดแล้วต้องเงียบ
  const c = await connect({ guard: false }),
    old = await invoker(c.evaluate)("lab_stop", { id: "ไม่มีงานนี้" }).then(
      () => null,
      (e) => e.message,
    );
  c.close();
  if (old) {
    rmSync(TEMP, { recursive: true, force: true });
    stop(`โปรแกรมที่เปิดอยู่ยังไม่มีคำสั่งของห้องลองค่า ${old.slice(0, 160)}`);
  }
}
copyFileSync(encodeMedia("main"), film);
const c = await connect(),
  t = kit(c),
  { note, why } = await guard(c.evaluate, TEMP, PORT);
if (!note) {
  rmSync(TEMP, { recursive: true, force: true });
  stop(why);
}
mkdirSync(SHOTS, { recursive: true });

/** จดเหตุการณ์ที่โปรแกรมส่งไว้ในหน้าจอ · โหลดหน้าใหม่แล้วต้องเรียกอีก */
const listen = () =>
  c.evaluate(`(async () => {
    if (window.__labHeard) return;
    window.__labHeard = { cells: [], steps: 0 };
    const T = window.__TAURI_INTERNALS__,
      on = (event, f) => T.invoke("plugin:event|listen", { event, target: { kind: "Any" }, handler: T.transformCallback(f) });
    await on("lab-cell", (e) => window.__labHeard.cells.push({ at: Date.now(), ...e.payload }));
    await on("venc-progress", () => window.__labHeard.steps++);
  })()`);
const { encode: theirs } = (await t.invoke("get_settings")).settings;
try {
  await t.invoke("set_settings", { patch: { encode: { ...theirs, dir: OUT, jobs: 2, priority: "normal" } } });
  await listen();
  await cases({
    invoke: t.invoke,
    heard: () => c.evaluate("window.__labHeard.cells"),
    moved: () => c.evaluate("window.__labHeard.cells.length + window.__labHeard.steps"),
    finish: (done) => t.finish(TEMP, done),
    extra: (w) => (only && only !== "บนจอ" ? null : screen({ ...w, c, t, SHOTS, listen })),
  });
} catch (e) {
  check("ทำจนจบ", false, e.message);
  await c.shot(`${SHOTS}/ล้ม.png`).catch(() => {});
  // ห้องที่เปิดค้างยังลองต่อเบื้องหลังและถือไฟล์ไว้ ปิดห้องคือสั่งหยุดด้วย
  await c.click(LAB.close).catch(() => {});
} finally {
  await putBack(c.evaluate, note);
  const { settings } = await t.invoke("get_settings");
  check("คืนค่าตั้ง encode ของพี่กันเท่าเดิม", JSON.stringify(settings.encode) === JSON.stringify(theirs), settings.encode);
  check("ลบโฟลเดอร์ชั่วคราวแล้ว", !existsSync(TEMP));
  dropNote(PORT);
  c.close();
}
over();
