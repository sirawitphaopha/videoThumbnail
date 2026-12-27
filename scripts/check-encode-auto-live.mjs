// คิวอัตโนมัติในโปรแกรมจริง เฝ้าโฟลเดอร์ คำสั่งเมื่อเสร็จ แม่แบบชื่อ ตั้งเวลา จุดพัก และบรรทัดคำสั่ง (แผน encode ชั้น 5.4 · BUGS ข้อ 1171)
// ใช้: node scripts/check-encode-auto-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1)
// ของพี่กันจำไว้ทุกไบต์แล้วคืนให้ แม้ตัวตรวจล้มกลางทาง (check-encode-live/guard.mjs)
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { AUTO } from "./check-encode-auto/names.mjs";
import { kit } from "./check-encode-live/kit.mjs";

const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-5.4-จริง",
  TEMP = resolve(`test-media/ผลเทส/encode-auto-live-${process.pid}`),
  IN = join(TEMP, "เข้าใหม่"),
  OUT = join(TEMP, "ไฟล์ที่แปลง"),
  LOG = join(TEMP, "คำสั่ง.jsonl"),
  /** ชื่อที่เชลล์อ่านเป็นคำสั่งได้ ส่งต่อแล้วต้องเหมือนเดิมทุกตัว */
  HARD = "a & b %PATH% ^ 'ลอง' {title}.mkv",
  APP = resolve("src-tauri/target/debug/medikammer.exe"),
  start = Date.now();
let pass = 0,
  fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++;
  else fail++;
  console.log(
    `${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : `  · ${JSON.stringify(info)?.slice(0, 600)}`}`,
  );
  return !!ok;
};
const quit = (why) => {
  console.log(`✗ ยังไม่เริ่ม ${why}`);
  process.exit(1);
};
const { DATA, dropNote, guard, invoker, putBack, sleep } = await import("./check-encode-live/guard.mjs"),
  { PORT, connect } = await import("./lib/cdp-client.mjs"),
  c = await connect();
if (
  /not found/i.test(
    await invoker(c.evaluate)("venc_auto").then(
      () => "",
      (e) => e.message,
    ),
  )
)
  quit("โปรแกรมที่เปิดอยู่ยังไม่มีชั้น 5.4");
const { note, why } = await guard(c.evaluate, TEMP, PORT);
if (!note) quit(why);
const t = kit(c),
  ours = () => t.ours(TEMP),
  named = async (name) => (await ours()).find((i) => i.job.src.endsWith(name)),
  auto = () => t.invoke("venc_auto"),
  idle = () => t.until(async () => !(await t.queue()).running, 60_000);

/** หนังสามวินาที */
const film = (path) => {
  mkdirSync(dirname(path), { recursive: true });
  const args = [
    "-v",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=s=320x180:r=24:d=3",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    path,
  ];
  const r = spawnSync(join("src-tauri", "tools", "ffmpeg.exe"), args, { encoding: "utf8", windowsHide: true });
  if (r.status !== 0) throw new Error(r.stderr);
  return path;
};
const clear = async () => {
  const ids = (await ours()).map((i) => i.id);
  if (ids.length) await t.invoke("venc_queue_remove", { ids });
};

const spec = structuredClone((await t.invoke("venc_presets")).find((p) => p.id === "matroska-h265-hq").spec);
Object.assign(spec.video, { encoder: "x264", bits: 0, params: { preset: "ultrafast" } });
const recipe = { spec, preset: "", presetName: "ลองคิวอัตโนมัติ" };

async function watch() {
  film(join(IN, "มีอยู่ก่อน.mkv"));
  const folder = { id: "", dir: IN, sub: true, out: "", ...recipe, on: true, start: true, added: 0 };
  await t.invoke("venc_auto_folder", { folder, old: false });
  const whole = readFileSync(film(join(TEMP, "ของกลาง.mkv"))),
    slow = join(IN, "ย่อย", "ทยอยเขียน.mkv"),
    half = whole.length >> 1;
  mkdirSync(dirname(slow), { recursive: true });
  // เขียนครึ่งเดียวแล้วต่อทุกสามวินาที ขนาดไม่เคยนิ่งครบสิบวินาที
  writeFileSync(slow, whole.subarray(0, half));
  const step = Math.ceil((whole.length - half) / 6);
  let early = false;
  for (let i = 0; i < 6; i++) {
    await sleep(3000);
    early ||= !!(await named("ทยอยเขียน.mkv"));
    appendFileSync(slow, whole.subarray(half + i * step, half + (i + 1) * step));
  }
  check("ไฟล์ที่ยังเขียนไม่จบไม่เข้าคิว", !early);
  check("เขียนจบแล้วเข้าคิวเอง รวมโฟลเดอร์ย่อย", await t.until(async () => !!(await named("ทยอยเขียน.mkv")), 60_000, 500));
  check(
    "เริ่มแปลงเองจนเสร็จ",
    await t.until(async () => (await named("ทยอยเขียน.mkv"))?.state === "done", 60_000, 500),
    (await named("ทยอยเขียน.mkv"))?.problem,
  );
  check("ไฟล์ที่มีอยู่ก่อนไม่ถูกใส่", !(await named("มีอยู่ก่อน.mkv")));
  const mine = (await auto()).folders.find((f) => f.dir === IN);
  check("นับว่าใส่ไปหนึ่งไฟล์ และไม่มีเหตุขัดข้อง", mine.added === 1 && !mine.trouble, mine);
  await idle();
  return mine;
}

/** ทอร์เรนต์ที่จองที่เต็มขนาดแล้วหยุดกลางทาง · โหลดต่อจนครบแล้วเข้าคิวเอง (BUGS ข้อ 1271 · AUDIT encode ข้อ 88) */
async function halfDownloaded() {
  const path = join(IN, "โหลดค้าง.mkv"),
    folder = async () => (await auto()).folders.find((f) => f.dir === IN);
  writeFileSync(path, Buffer.concat([randomBytes(2 << 20), Buffer.alloc(1 << 20), randomBytes(1 << 20)]));
  const told = await t.until(async () => /โหลดค้าง\.mkv.*ช่องว่าง/.test((await folder()).trouble ?? ""), 40_000, 500);
  check("ไฟล์ที่ยังโหลดไม่ครบ บอกเหตุที่โฟลเดอร์", told, await folder());
  check("และไม่เข้าคิว", !(await named("โหลดค้าง.mkv")));
  await t.page("encode");
  await c.click(AUTO.open);
  const shown = () => t.text(AUTO.trouble);
  check("หน้าต่างเฝ้าโฟลเดอร์ขึ้นข้อความนั้น", await t.until(async () => /ช่องว่าง/.test(await shown()), 5000), await shown());
  await c.shot(`${SHOTS}/โหลดค้าง.png`);
  await c.key("Escape");
  copyFileSync(join(TEMP, "ของกลาง.mkv"), path);
  check("โหลดครบแล้วเข้าคิวเอง", await t.until(async () => !!(await named("โหลดค้าง.mkv")), 60_000, 500));
  check("เลิกบอกเหตุ", await t.until(async () => !(await folder()).trouble, 20_000, 500), await folder());
  await t.until(async () => (await named("โหลดค้าง.mkv"))?.state === "done", 60_000, 500);
  await idle();
}

/** ไดรฟ์เต็มตอนจดว่าเสร็จ · จำลองด้วยโฟลเดอร์ชื่อเดียวกับไฟล์พักของคิว (AUDIT encode ข้อ 72) */
async function unwritten() {
  const block = join(DATA, "encode-queue.json.tmp"),
    BAR = "[data-enc-unwritten]",
    saved = () => JSON.parse(readFileSync(join(DATA, "encode-queue.json"), "utf8")).items,
    state = () => saved().find((i) => i.job.src.endsWith("จดไม่ลง.mkv"))?.state;
  const id = await add("จดไม่ลง.mkv");
  await t.page("encode");
  check("ปกติไม่มีแถบเตือน", !(await t.has(BAR)));
  await sleep(3500);
  mkdirSync(block);
  try {
    await t.invoke("venc_queue_start", { ids: [id] });
    await t.until(async () => (await named("จดไม่ลง.mkv")).state === "done", 60_000, 300);
    check("จดลงไฟล์ไม่ได้แล้วขึ้นแถบเตือน", await t.until(() => t.has(BAR), 5000));
    check("บนจอเสร็จแต่ในไฟล์ยังไม่ใช่", state() !== "done", state());
    const fits = await c.evaluate(`((e) => e.scrollWidth <= e.clientWidth + 1)(document.querySelector("${BAR}"))`);
    check("แถบเตือนไม่ล้น", fits);
    await c.shot(`${SHOTS}/จดคิวไม่ลง.png`);
    await c.click("[data-enc-write]");
    await sleep(800);
    check("กดจดใหม่ทั้งที่ยังเต็ม แถบยังอยู่", await t.has(BAR));
  } finally {
    rmSync(block, { recursive: true, force: true });
  }
  await c.click("[data-enc-write]");
  check("มีที่แล้วกดจดใหม่ แถบหาย", await t.until(async () => !(await t.has(BAR)), 5000));
  check("ในไฟล์เป็นเสร็จแล้ว", state() === "done", state());
  await idle();
}

async function command(folder) {
  const script = join(TEMP, "จด.mjs");
  writeFileSync(
    script,
    `import { appendFileSync } from "node:fs"; appendFileSync(${JSON.stringify(LOG)}, JSON.stringify(process.argv.slice(2)) + "\\n");`,
  );
  const each = { on: true, tool: process.execPath, args: [script, "{file}", "{source}", "{title}"], when: "each" };
  const refused = await t.invoke("venc_auto_command", { command: each, seen: null }).then(
    () => "",
    (e) => e.message,
  );
  check("เปิดคำสั่งโดยไม่ได้ยืนยันไม่ได้", /ยืนยัน/.test(refused), refused);
  const { line } = await t.invoke("venc_auto_shown", { command: each });
  await t.invoke("venc_auto_command", { command: each, seen: line });
  copyFileSync(join(TEMP, "ของกลาง.mkv"), join(IN, HARD));
  check(
    "แปลงไฟล์ชื่อยากเสร็จ",
    await t.until(async () => (await named(HARD))?.state === "done", 90_000, 500),
    await named(HARD),
  );
  const item = await named(HARD);
  await t.until(() => existsSync(LOG), 10_000);
  const said = existsSync(LOG)
    ? readFileSync(LOG, "utf8")
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l))
    : [];
  check(
    "โปรแกรมที่เรียกได้ชื่อไฟล์ตรงทุกตัวอักษร",
    JSON.stringify(said) === JSON.stringify([[item.result.path, item.job.src, item.title]]),
    said,
  );
  const bad = { ...each, args: ["-e", "process.exit(3)"] };
  await t.invoke("venc_auto_command", {
    command: bad,
    seen: (await t.invoke("venc_auto_shown", { command: bad })).line,
  });
  await idle();
  copyFileSync(join(TEMP, "ของกลาง.mkv"), join(IN, "คำสั่งล้ม.mkv"));
  await t.until(async () => (await named("คำสั่งล้ม.mkv"))?.state === "done", 90_000, 500);
  const after = await named("คำสั่งล้ม.mkv");
  check(
    "คำสั่งล้มแล้วไฟล์ใหม่ยังอยู่ และบอกเหตุ",
    after?.state === "done" && existsSync(after.result.path) && after.result.notes.some((n) => n.includes("รหัส 3")),
    after?.result?.notes,
  );
  await t.invoke("venc_auto_command", { command: { ...bad, on: false }, seen: null });
  await idle();
  // ปิดเฝ้าก่อนไปต่อ ไฟล์ของข้อถัดไปไม่เกี่ยวกับโฟลเดอร์นี้
  const { trouble, ...rest } = folder;
  await t.invoke("venc_auto_folder", { folder: { ...rest, on: false }, old: false });
  return trouble;
}

const add = async (name) => {
  const before = (await ours()).length,
    path = join(TEMP, name);
  copyFileSync(join(TEMP, "ของกลาง.mkv"), path);
  await t.invoke("venc_queue_add", { files: [{ path }], ...recipe });
  await t.until(async () => (await ours()).length > before && !!(await named(name))?.source, 20_000);
  return (await named(name)).id;
};

async function timing() {
  await clear();
  const ids = [await add("หนึ่ง.mkv"), await add("สอง.mkv"), await add("สาม.mkv")];
  await t.invoke("venc_queue_halt", { id: ids[0], on: true });
  const at = Date.now() + 5000;
  await t.invoke("venc_queue_at", { at });
  await t.page("encode");
  check("แถบล่างบอกเวลาที่ตั้ง", await t.until(() => t.has(AUTO.at), 3000));
  await c.shot(`${SHOTS}/ตั้งเวลา.png`);
  check("ยังไม่ถึงเวลาไม่เริ่ม", !(await t.queue()).running && Date.now() < at);
  check(
    "ถึงเวลาแล้วเริ่มเอง",
    await t.until(async () => (await named("หนึ่ง.mkv")).state !== "wait", 15_000),
    Date.now() - at,
  );
  check(
    "จบเรื่องที่มีจุดพักแล้วคิวหยุด",
    (await t.until(async () => (await named("หนึ่ง.mkv")).state === "done", 40_000)) && (await idle()),
  );
  await sleep(1500);
  const states = await Promise.all(["สอง.mkv", "สาม.mkv"].map(async (n) => (await named(n)).state));
  check("เรื่องหลังจุดพักยังรออยู่", states.join() === "wait,wait", states);
}

async function naming() {
  const { settings } = await t.invoke("get_settings");
  await t.invoke("set_settings", { patch: { encode: { ...settings.encode, nameRule: "{codec}\\{name} {res}" } } });
  const id = (await named("สอง.mkv")).id;
  await t.invoke("venc_queue_start", { ids: [id] });
  await t.until(async () => (await named("สอง.mkv")).state === "done", 40_000);
  const { result, problem } = await named("สอง.mkv");
  check(
    "ชื่อกับโฟลเดอร์ตามแม่แบบ",
    /\\ไฟล์ที่แปลง\\[^\\]+\\สอง 180p\.mkv$/.test(result?.path ?? "") && existsSync(result.path),
    result?.path ?? problem,
  );
  await idle();
}

async function line() {
  const path = join(TEMP, "จากบรรทัดคำสั่ง.mkv"),
    to = join(TEMP, "ที่อื่น");
  copyFileSync(join(TEMP, "ของกลาง.mkv"), path);
  const run = spawn(APP, ["--encode", path, "--preset", "h.265 hq", "--out", to], {
    windowsHide: true,
    stdio: "ignore",
  });
  const code = await Promise.race([new Promise((r) => run.on("exit", r)), sleep(20_000).then(() => "ไม่จบ")]);
  check("ตัวที่สองส่งต่อแล้วปิดตัวเอง", code === 0, code);
  check("เรื่องเข้าคิวของตัวที่เปิดอยู่", await t.until(async () => !!(await named("จากบรรทัดคำสั่ง.mkv")), 20_000));
  const item = await named("จากบรรทัดคำสั่ง.mkv");
  check(
    "ใช้ชุดกับที่เก็บตามที่สั่ง และไม่เริ่มเอง",
    item?.presetName === "H.265 HQ" && item.job.outDir === to && item.state === "wait",
    item && [item.presetName, item.job.outDir, item.state],
  );
}

async function look() {
  await c.click(AUTO.open);
  check("หน้าต่างคิวอัตโนมัติเปิดและเห็นโฟลเดอร์ที่ตั้ง", await t.until(() => t.has(AUTO.row), 5000));
  await c.shot(`${SHOTS}/เฝ้าโฟลเดอร์.png`);
  await c.evaluate(
    `[...document.querySelectorAll('${AUTO.dlg} .seg button')].find((b) => /เมื่อเสร็จ/.test(b.innerText)).click()`,
  );
  await t.until(() => t.has(AUTO.line), 5000);
  await c.shot(`${SHOTS}/เมื่อเสร็จ.png`);
  await c.key("Escape");
}

const { encode: theirs } = (await t.invoke("get_settings")).settings;
try {
  for (const d of [SHOTS, OUT, IN]) mkdirSync(d, { recursive: true });
  await t.invoke("set_settings", {
    patch: { encode: { ...theirs, dir: OUT, jobs: 1, priority: "normal", nameRule: "" } },
  });
  await c.evaluate("((window.__old = true), location.reload())").catch(() => {});
  await t.until(
    () => c.evaluate('!window.__old && !!document.querySelector("[data-navlist] .nav")').catch(() => false),
    20_000,
  );
  check("เข้าหน้า encode", await t.until(() => t.page("encode").catch(() => false), 40_000));
  const folder = await watch();
  await halfDownloaded();
  await command(folder);
  await unwritten();
  await timing();
  await naming();
  await line();
  await look();
} catch (e) {
  check("ทำไม่จบ", false, e.message);
  await c.shot(`${SHOTS}/ตก.png`).catch(() => {});
  await t.invoke("venc_queue_stop", {}).catch(() => {});
} finally {
  await putBack(c.evaluate, note);
  const { settings } = await t.invoke("get_settings"),
    now = await auto();
  check("คืนค่าตั้ง encode ของพี่กันเท่าเดิม", JSON.stringify(settings.encode) === JSON.stringify(theirs), settings.encode);
  check("คืนโฟลเดอร์ที่เฝ้ากับคำสั่งเท่าเดิม", JSON.stringify(now) === JSON.stringify(note.auto), now);
  rmSync(TEMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  dropNote(PORT);
  c.close();
}
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${Math.round((Date.now() - start) / 1000)} วินาที`);
process.exit(fail ? 1 : 0);
