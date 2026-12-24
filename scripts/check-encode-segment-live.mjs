// แบ่งท่อนในโปรแกรมจริง หยุดกลางท่อนที่สองแล้วทำต่อ เฟรมที่เผาเลขไว้ครบเท่าทำรวดเดียว (แผน encode ชั้น 5.1)
// ใช้: node scripts/check-encode-segment-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1) · ไฟล์เทสสร้างด้วย node scripts/make-test-media.mjs --only=encode
//   ไม่ใส่อะไร คือช่วงแรก ไม่ต้องปิดโปรแกรม · --only=ถามก่อน | หยุดแล้วทำต่อ | ลบท่อน
//   --close ช่วงที่สอง ทำไปถึงกลางท่อนแล้วขึ้นว่าให้ปิดโปรแกรม ตัวตรวจรออยู่เอง ปิดแล้วเปิดใหม่ มันต่อกลับแล้วตรวจให้จนจบ
//   --close --kill ตัวตรวจปิดโปรแกรมโหมดพัฒนาให้เองทันทีแบบไฟดับ รอแค่ให้เปิดใหม่ · ปิดด้วยมือช้าไป เรื่องแปลงเสร็จก่อน
//   --self พิสูจน์ตัวเทียบเฟรมกับไฟล์ที่ต่อถูกและต่อผิด ไม่ต้องเปิดโปรแกรม ครึ่งนาที
// ของพี่กันจำไว้ทุกไบต์แล้วคืนให้ แม้ตัวตรวจล้มกลางทาง (check-encode-live/guard.mjs) · ใช้ที่ชั่วคราวราวหนึ่ง GB
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { kit, row } from "./check-encode-live/kit.mjs";
import { CASES, keptOnDisk, tools } from "./check-encode-segment/live-cases.mjs";
import { longFilm } from "./check-encode-segment/live-media.mjs";
import { selfTest } from "./check-encode-segment/live-self.mjs";
import { SEG } from "./check-encode-segment/names.mjs";
import { encodeMedia } from "./make-test-media/encode-files.mjs";

if (process.argv.includes("--self")) process.exit((await selfTest()) ? 1 : 0);

const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7),
  closing = process.argv.includes("--close"),
  SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-5.1-จริง",
  TEMP = resolve(`test-media/ผลเทส/encode-segment-live-${process.pid}`),
  OUT = join(TEMP, "ไฟล์ที่แปลง"),
  start = Date.now();
let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : `  · ${JSON.stringify(info)}`}`);
  return !!ok;
};
const quit = (why) => {
  console.log(`✗ ยังไม่เริ่ม ${why}`);
  process.exit(1);
};
if (!existsSync(encodeMedia("main"))) quit("ไม่มีไฟล์เทส สร้างด้วย node scripts/make-test-media.mjs --only=encode");
if (only && !CASES[only]) quit(`ไม่มีกรณี ${only} มี ${Object.keys(CASES).join(" ")}`);

const { dropNote, guard, invoker, putBack, sleep } = await import("./check-encode-live/guard.mjs"),
  { PORT, connect } = await import("./lib/cdp-client.mjs"),
  { openSocket } = await import("./lib/cdp-client/socket.mjs");
let c = await connect();
{
  // โปรแกรมที่เปิดอยู่เป็นรุ่นก่อนชั้นนี้ หยุดก่อนแตะอะไร
  const old = await invoker(c.evaluate)("venc_segments", {}).catch((e) => e.message);
  if (/not found|ไม่มีคำสั่ง/i.test(String(old))) quit("โปรแกรมที่เปิดอยู่ยังไม่มีคำสั่งแบ่งท่อน");
}
const { note, why } = await guard(c.evaluate, TEMP, PORT);
if (!note) quit(why);

/** จดท่อนครั้งแรกกับครั้งล่าสุดของแต่ละเรื่องไว้ในหน้าจอ · โหลดหน้าใหม่แล้วต้องเรียกอีก */
const listen = () =>
  c.evaluate(`(async () => {
    if (window.__segHeard) return;
    const seen = (window.__segHeard = {}), T = window.__TAURI_INTERNALS__;
    await T.invoke("plugin:event|listen", { event: "venc-progress", target: { kind: "Any" }, handler: T.transformCallback((e) => {
      const { id, step } = e.payload;
      if (!step.segments) return;
      seen[id] = { first: seen[id]?.first ?? step.segments, last: step.segments };
    }) });
  })()`);
/** ตัวช่วยที่ผูกกับโปรแกรมที่เปิดอยู่ตอนนี้ ปิดแล้วเปิดใหม่ต้องทำใหม่ */
const bind = async () => {
  const t = kit(c);
  await listen();
  const heard = async (id) => (await c.evaluate(`window.__segHeard[${JSON.stringify(id)}]`)) ?? {};
  /** ดูว่าแถวบนจอมีของที่ต้องมี แล้วถ่ายเก็บ */
  const look = async (name, id) => {
    await t.page("encode");
    // คิวของพี่กันยาวได้ แถวไกลจอเป็นกล่องเปล่า
    await c.evaluate(`document.querySelector(${JSON.stringify(row(id))})?.scrollIntoView({ block: "center" })`);
    const want = name === "กำลังทำ" ? SEG.cell(id) : SEG.resume(id);
    check(`${name} แถวบนจอขึ้นเรื่องท่อน`, await t.until(() => t.has(want), 5000), await t.text(row(id)));
    await c.shot(`${SHOTS}/${name}.png`);
  };
  return tools({
    ...t,
    check,
    heard,
    look,
    TEMP,
    OUT,
    film,
    count,
    forget: (id) => c.evaluate(`void delete window.__segHeard[${JSON.stringify(id)}]`),
    finish: () => t.finish(TEMP),
    once: () => (onceDone ??= onceFile()),
  });
};
let w = null,
  film = join(TEMP, "ต้นฉบับ.mkv"),
  count = 0,
  onceDone = null;
/** ไฟล์ที่ทำรวดเดียว ทำครั้งเดียวใช้เทียบทุกกรณี */
async function onceFile() {
  const id = await w.add("ทำรวดเดียว", "off", "slow"),
    done = await w.run(id);
  check("ปิดแบ่งท่อน ไม่มีท่อนในความคืบหน้า", !(await w.heard(id)).last, (await w.heard(id)).last);
  if (done.state !== "done") throw new Error(`ทำรวดเดียวไม่สำเร็จ ${JSON.stringify(done.problem)}`);
  return done.result.path;
}

/** ปิดกะทันหันเฉพาะตัวโหมดพัฒนา ตัวที่ติดตั้งไว้ใช้จริงไม่ถูกแตะ */
function killDev() {
  const find = `Get-CimInstance Win32_Process -Filter "Name='medikammer.exe'" | Where-Object { $_.CommandLine -match 'target.debug' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`;
  spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", find], { windowsHide: true });
}

/** ปิดโปรแกรมกลางท่อนแล้วเปิดใหม่ · ไม่ใส่ --kill ตัวตรวจไม่ปิดเอง รอคนทำ */
async function closeAndOpen() {
  const once = await w.once(),
    id = await w.add("ปิดโปรแกรม", "on", "slow"),
    rows = await w.middle(id),
    done = rows.filter((r) => r.state === "done").length,
    // หาหน้าต่างของเราจริง ๆ ไม่ใช่แค่ถามพอร์ต โครมของพี่กันเปิดพอร์ตเดียวกันอยู่
    alive = () =>
      openSocket().then(
        (s) => (s.close(), true),
        () => false,
      );
  if (process.argv.includes("--kill")) killDev();
  console.log("\n🔴 ปิดโปรแกรมได้เลย แล้วเปิดใหม่ ตัวตรวจรออยู่ ไม่เกินสิบห้านาที");
  if (!(await w.until(async () => !(await alive()), 900_000, 200))) throw new Error("รอแล้วโปรแกรมไม่ปิด");
  const [closed] = keptOnDisk(OUT);
  console.log("  โปรแกรมปิดแล้ว รอเปิดใหม่");
  if (!(await w.until(alive, 900_000, 500))) throw new Error("รอแล้วโปรแกรมไม่เปิด");
  for (let i = 0; i < 30; i++) {
    c = await connect().catch(() => null);
    if (c) break;
    await sleep(1000);
  }
  w = await bind();
  const now = await w.item(id);
  check("เปิดใหม่แล้วเรื่องยังอยู่ในคิว ไม่เริ่มเอง", now?.state === "wait", now?.state);
  const { segments, disk } = await w.keptRight("เปิดใหม่", id, done);
  const same = Object.entries(closed?.files ?? {}).filter(([n, was]) => disk?.files[n] === was).length;
  check("ไฟล์ของท่อนที่เสร็จไม่ถูกแตะระหว่างปิดเปิด", same >= done, { เท่าเดิม: same, ต้องได้: done });
  await w.look("เปิดใหม่", id);
  await w.resume("ทำต่อหลังเปิดใหม่", id, segments, once);
}

const { encode: theirs } = (await invoker(c.evaluate)("get_settings")).settings;
try {
  mkdirSync(OUT, { recursive: true });
  mkdirSync(SHOTS, { recursive: true });
  count = await longFilm(film);
  w = await bind();
  await w.invoke("set_settings", { patch: { encode: { ...theirs, dir: OUT, jobs: 1, priority: "normal" } } });
  const cases = closing ? { ปิดแล้วเปิดโปรแกรม: closeAndOpen } : CASES;
  for (const [name, run] of Object.entries(cases).filter(([n]) => !only || n === only)) {
    console.log(`\n── ${name}`);
    await run(w).catch(async (e) => {
      check(`${name} ทำจนจบ`, false, e.message.slice(0, 400));
      await c.shot(`${SHOTS}/ตก-${name}.png`).catch(() => {});
      await w.invoke("venc_queue_stop", {}).catch(() => {});
      await w.finish().catch(() => {});
    });
  }
} catch (e) {
  check("ทำจนจบ", false, e.message);
} finally {
  await putBack(c.evaluate, note);
  const { settings } = await invoker(c.evaluate)("get_settings");
  check("คืนค่าตั้ง encode ของพี่กันเท่าเดิม", JSON.stringify(settings.encode) === JSON.stringify(theirs), settings.encode);
  rmSync(TEMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  check("ลบโฟลเดอร์ชั่วคราวแล้ว", !existsSync(TEMP));
  dropNote(PORT);
  c.close();
}
const seconds = ((Date.now() - start) / 1000).toFixed(0);
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${seconds} วินาที · ภาพ ${SHOTS}`);
process.exit(fail ? 1 : 0);
