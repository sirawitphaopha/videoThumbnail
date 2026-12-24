// ตั้งคะแนนให้หา crf ในโปรแกรมจริง ตั้ง 85 แล้วแปลงทั้งไฟล์ในคิว วัดทั้งไฟล์ได้ไม่ต่ำกว่า 84 (แผน encode ชั้น 4.3)
// ใช้: node scripts/check-encode-score-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) · สร้างไฟล์เทสด้วย node scripts/make-test-media.mjs --only=encode
//   --only=หา crf | ในคิว | วัดทั้งไฟล์ | ขนาดที่คาด | ทำไม่ได้ | ช่วงที่ตัด | หยุด | วิธีอื่น | บนจอ
//   --engine ใช้ตัวแทนเครื่องยนต์แทนโปรแกรม ไว้พิสูจน์ตัวตรวจเอง (check-encode-score/live-engine.mjs) · --red ให้ตัวแทนทำผิดทีละแบบแล้วต้องแดง
// ของพี่กันจำไว้ทุกไบต์แล้วคืนให้ แม้ตัวตรวจล้มกลางทาง (check-encode-live/guard.mjs) · หนังที่ใช้เป็นสำเนาในโฟลเดอร์ชั่วคราว
import { appendFileSync, copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { hash, kit } from "./check-encode-live/kit.mjs";
import { runCases } from "./check-encode-score/live-cases.mjs";
import { WRONGS, redLive } from "./check-encode-score/live-red.mjs";
import { smallFilm } from "./check-lab/live-media.mjs";
import { encodeMedia } from "./make-test-media/encode-files.mjs";

if (process.argv.includes("--red")) process.exit((await redLive()) ? 1 : 0);

const option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3),
  only = option("only"),
  broken = WRONGS[option("case")],
  onEngine = !!broken || process.argv.includes("--engine"),
  SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-4.3-จริง",
  TEMP = resolve(`test-media/ผลเทส/encode-score-live-${process.pid}`),
  OUT = join(TEMP, "ไฟล์ที่แปลง"),
  film = join(TEMP, "ตั้งคะแนน ต้นฉบับ.mkv"),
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
  rmSync(TEMP, { recursive: true, force: true });
  console.log(`✗ ยังไม่เริ่ม ${why}`);
  process.exit(1);
};
const over = () => {
  const seconds = ((Date.now() - start) / 1000).toFixed(0);
  console.log(
    `\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${seconds} วินาที${onEngine ? " · ตัวแทนเครื่องยนต์ ไม่ใช่โปรแกรม" : ` · ภาพ ${SHOTS}`}`,
  );
  process.exit(fail ? 1 : 0);
};
const until = async (fn, ms, every = 100) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, every)))
    if (await fn()) return true;
  return false;
};
if (!existsSync(encodeMedia("main"))) stop("ไม่มีไฟล์เทส · สร้างด้วย node scripts/make-test-media.mjs --only=encode");

/** heard เหตุการณ์ crf-round กับ venc-progress ที่ได้ยิน · finish รอแบบดูว่างานยังเดินไหม */
async function cases({ invoke, heard, finish, extra }) {
  const before = await hash(film);
  /** รอคำสั่งที่ใช้เวลานาน ไม่ตั้งเวลาตายตัว · ไฟล์ลองอยู่ในโฟลเดอร์ของโปรแกรม จึงจดจังหวะลงโฟลเดอร์ของตัวตรวจให้ finish เห็นว่างานยังเดิน */
  const moving = async (done) => {
    let last = -1;
    return finish(async () => {
      const now = (await heard()).length;
      if (now !== last) appendFileSync(join(TEMP, "จังหวะ.txt"), ".");
      last = now;
      return done();
    });
  };
  const patient = async (name, work) => {
    let end = null;
    work.then(
      (value) => (end = { value }),
      (error) => (end = { error }),
    );
    if (!(await moving(() => !!end))) throw new Error(`${name} ค้างเกินสามนาทีโดยไม่คืบหน้า`);
    if (end.error) throw end.error;
    return end.value;
  };
  const queueDone = () => moving(async () => !(await invoke("venc_queue")).running),
    w = await runCases({ invoke, check, until, finish: queueDone, patient, heard, film, TEMP }, only);
  await extra?.(w);
  check("ไฟล์ต้นทางไบต์เท่าเดิม", (await hash(film)) === before);
}

mkdirSync(OUT, { recursive: true });
if (onEngine) {
  const { engine } = await import("./check-encode-score/live-engine.mjs"),
    fake = engine({ OUT, TEMP, wrong: broken?.wrong });
  try {
    await smallFilm("main", 24, film);
    await cases(fake);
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
  { screen } = await import("./check-encode-score/live-screen.mjs");
{
  // โปรแกรมที่เปิดอยู่เป็นรุ่นก่อนชั้นนี้ หยุดก่อนแตะอะไร · คำสั่งนี้อ่านอย่างเดียว
  const c = await connect({ guard: false }),
    old = await invoker(c.evaluate)("venc_worth", { adult: false }).then(
      () => null,
      (e) => e.message,
    );
  c.close();
  if (old && /not found|ไม่มีคำสั่ง/i.test(old)) stop(`โปรแกรมที่เปิดอยู่ยังไม่มีคำสั่งของชั้น 4.3 ${old.slice(0, 160)}`);
}
copyFileSync(encodeMedia("main"), film);
const c = await connect(),
  t = kit(c),
  { note, why } = await guard(c.evaluate, TEMP, PORT);
if (!note) stop(why);
mkdirSync(SHOTS, { recursive: true });

/** จดเหตุการณ์ที่โปรแกรมส่งไว้ในหน้าจอ · โหลดหน้าใหม่แล้วต้องเรียกอีก */
const listen = () =>
  c.evaluate(`(async () => {
    if (window.__aimHeard) return;
    window.__aimHeard = [];
    const T = window.__TAURI_INTERNALS__;
    for (const event of ["crf-round", "venc-progress"])
      await T.invoke("plugin:event|listen", { event, target: { kind: "Any" }, handler: T.transformCallback((e) => window.__aimHeard.push({ event, at: Date.now(), ...e.payload })) });
  })()`);
const { encode: theirs } = (await t.invoke("get_settings")).settings;
try {
  // ทีละเรื่อง ลำดับของเหตุการณ์จึงบอกได้ว่าเรื่องไหนหาตอนไหน
  await t.invoke("set_settings", { patch: { encode: { ...theirs, dir: OUT, jobs: 1, priority: "normal" } } });
  await listen();
  await cases({
    invoke: t.invoke,
    heard: () => c.evaluate("window.__aimHeard ?? []"),
    finish: (done) => t.finish(TEMP, done),
    extra: (w) => (only && only !== "บนจอ" ? null : screen({ ...w, c, t, SHOTS, listen })),
  });
} catch (e) {
  check("ทำจนจบ", false, e.message);
  await c.shot(`${SHOTS}/ล้ม.png`).catch(() => {});
} finally {
  await putBack(c.evaluate, note);
  const { settings } = await t.invoke("get_settings");
  check("คืนค่าตั้ง encode ของพี่กันเท่าเดิม", JSON.stringify(settings.encode) === JSON.stringify(theirs), settings.encode);
  check("ลบโฟลเดอร์ชั่วคราวแล้ว", !existsSync(TEMP));
  dropNote(PORT);
  c.close();
}
over();
