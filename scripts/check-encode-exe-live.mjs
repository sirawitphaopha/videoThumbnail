// แปลงไฟล์จริงด้วยตัวเข้ารหัสต้นฉบับทุกตัวใน D:/dev/encoders ในโปรแกรมจริง เทียบเฟรม ป้ายสี เวลาเฟรมแรก และเฟรมเรตแปรผันกับที่ ffmpeg ทำ (แผน encode ชั้น 3.2)
// ใช้: node scripts/check-encode-exe-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) · สร้างไฟล์เทสด้วย node scripts/make-test-media.mjs --only=encode
//   --exes=x265,svt ลองเฉพาะบางตัว ชื่อในตาราง REAL ของ check-encode-exe/live-media.mjs · --encoders=โฟลเดอร์อื่น
//   --engine ใช้ตัวแทนเครื่องยนต์แทนโปรแกรม ไว้พิสูจน์ตัวตรวจเอง (check-encode-exe/live-engine.mjs) · --red ให้ตัวแทนทำผิดทีละแบบแล้วต้องแดง
// ของพี่กันจำไว้ทุกไบต์แล้วคืนให้ แม้ตัวตรวจล้มกลางทาง (check-encode-live/guard.mjs) · exe ที่ลองทำพังเป็นสำเนาในโฟลเดอร์ชั่วคราว ของจริงอ่านอย่างเดียว
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { needed, runCases } from "./check-encode-exe/live-cases.mjs";
import { FILMS, shorten } from "./check-encode-exe/live-media.mjs";
import { WRONGS, redLive } from "./check-encode-exe/live-red.mjs";
import { EX } from "./check-encode-exe/names.mjs";
import { hash, kit, row } from "./check-encode-live/kit.mjs";

if (process.argv.includes("--red")) process.exit((await redLive()) ? 1 : 0);

const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-3.2-จริง",
  TEMP = resolve(`test-media/ผลเทส/encode-exe-live-${process.pid}`),
  // ชื่อหนังญี่ปุ่นทำให้ SVT-AV1 กับ aomenc เปิดไฟล์ผลไม่ได้ ถ้าส่งที่อยู่เต็มให้ exe
  OUT = join(TEMP, "ไฟล์ที่แปลง 日本語"),
  broken = WRONGS[process.argv.find((a) => a.startsWith("--case="))?.slice(7)],
  onEngine = !!broken || process.argv.includes("--engine"),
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
for (const file of needed)
  if (!existsSync(file)) stop(`ไม่มีไฟล์เทส ${file} · สร้างด้วย node scripts/make-test-media.mjs --only=encode`);

/** หัวเรื่องของไฟล์เทสในโฟลเดอร์ชั่วคราว ชื่อของแต่ละงานชี้มาที่ไฟล์นี้ · main ใช้ลองหยุดกลางทาง ต้องยาวพอให้กดหยุดทัน */
function films() {
  mkdirSync(OUT, { recursive: true });
  return Object.fromEntries(
    ["main", ...FILMS].map((key) => {
      const at = join(TEMP, `ต้นฉบับ ${key}.mkv`);
      shorten(key, key === "main" ? 20 : 4, at);
      return [key, at];
    }),
  );
}
async function cases(k) {
  const all = films(),
    before = await Promise.all(Object.values(all).map(hash));
  try {
    await runCases({ ...k, check, TEMP, OUT, films: all });
  } catch (e) {
    check("ทำจนจบ", false, e.message);
  }
  const after = await Promise.all(Object.values(all).map((f) => (existsSync(f) ? hash(f) : null)));
  check("ไฟล์ต้นทางไบต์เท่าเดิมทุกไฟล์", after.join() === before.join());
}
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

if (onEngine) {
  const { engine } = await import("./check-encode-exe/live-engine.mjs");
  mkdirSync(OUT, { recursive: true });
  const fake = engine({ OUT, wrong: broken?.wrong });
  try {
    await cases({ ...fake, until });
  } finally {
    fake.close();
    rmSync(TEMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
  over();
}

const { dropNote, guard, invoker, putBack } = await import("./check-encode-live/guard.mjs"),
  { PORT, connect } = await import("./lib/cdp-client.mjs");
{
  // โปรแกรมที่เปิดอยู่เป็นรุ่นก่อนชั้นนี้ หยุดก่อนแตะอะไร
  const c = await connect({ guard: false }),
    old = await invoker(c.evaluate)("venc_exe_list").then(
      (list) => (Array.isArray(list) ? null : "ตอบไม่เป็นรายการ"),
      (e) => e.message,
    );
  c.close();
  if (old) stop(`โปรแกรมที่เปิดอยู่ยังไม่มีคำสั่งเลือกตัวเข้ารหัส ${old.slice(0, 160)}`);
}
const c = await connect(),
  t = kit(c);
const { note, why } = await guard(c.evaluate, TEMP, PORT);
if (!note) stop(why);
mkdirSync(SHOTS, { recursive: true });

/** บนจอ แถวในหน้าตั้งค่ากับชื่อและรุ่นในผลที่เสร็จ */
async function screen(done) {
  // ทำเครื่องหมายหน้าเก่าไว้ ไม่งั้นเห็นเมนูของหน้าเก่าแล้วกดก่อนหน้าใหม่ขึ้น
  await c.evaluate("((window.__old = true), location.reload())").catch(() => {});
  const fresh = `!window.__old && !!document.querySelector("[data-navlist] .nav")`,
    button = `[data-setnav="${EX.section}"]`;
  await t.until(() => c.evaluate(fresh).catch(() => false), 15_000);
  await t.page("settings");
  if (!check("หน้าตั้งค่ามีหัวข้อตัวเข้ารหัส", await t.until(() => t.has(button), 5000))) return;
  await c.click(button);
  const plain = async (css) => (await t.text(css)).replace(/[\u200b\u2060\u00ad]/g, "").replace(/\s+/g, " ");
  const seen = await t.until(() => t.has(EX.list), 8000);
  check("หัวข้อตัวเข้ารหัสเปิดได้", seen);
  for (const { exe } of new Map(done.map((j) => [j.exe.exe.id, j.exe])).values()) {
    const css = EX.row(exe.id),
      said = (await t.until(() => t.has(css), 3000)) ? await plain(css) : "ไม่มีแถว";
    check(`${exe.name} แถวบนจอบอกชื่อกับรุ่น`, said.includes(exe.name) && said.includes(exe.version), said);
  }
  await c.shot(`${SHOTS}/หน้าตั้งค่า.png`);
  await t.page("encode");
  const [first] = done;
  if (!first) return;
  await t.until(() => t.has(row(first.id)), 5000);
  await t.only([first.id]);
  const { exe } = first.exe;
  const right = async () => {
    const said = await plain(EX.made);
    return said.includes(exe.name) && said.includes(exe.version);
  };
  check("ผลที่เสร็จบอกตัวและรุ่นบนจอ", await t.until(right, 4000), await plain(EX.made));
  const drawn = `[...document.querySelectorAll(".encthumb")].slice(0, 3).every((x) => x.querySelector("img")?.naturalWidth > 0)`;
  check("ภาพจากหนังหน้าแถวขึ้นจริง", await t.until(() => c.evaluate(drawn), 20_000));
  await c.shot(`${SHOTS}/ผลที่เสร็จ.png`);
}

const { settings } = await t.invoke("get_settings"),
  theirs = settings.encode;
try {
  await t.invoke("set_settings", { patch: { encode: { ...theirs, dir: OUT, jobs: 2, priority: "normal" } } });
  await cases({ invoke: t.invoke, until, finish: () => t.finish(TEMP), screen });
} finally {
  // ล้มกลางทาง ตัวที่ตัวตรวจเพิ่มต้องไม่ค้างในรายชื่อของพี่กัน
  const had = new Set((theirs.exes ?? []).map((e) => e.id));
  for (const { exe } of await t.invoke("venc_exe_list").catch(() => []))
    if (exe.id && !had.has(exe.id)) await t.invoke("venc_exe_remove", { id: exe.id }).catch(() => {});
  await putBack(c.evaluate, note);
  const now = (await t.invoke("get_settings")).settings.encode;
  check("คืนค่าตั้ง encode กับรายชื่อตัวเข้ารหัสของพี่กันเท่าเดิม", JSON.stringify(now) === JSON.stringify(theirs), now);
  check("ลบโฟลเดอร์ชั่วคราวแล้ว", !existsSync(TEMP));
  dropNote(PORT);
  c.close();
}
over();
