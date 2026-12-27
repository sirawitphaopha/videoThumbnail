// เปิดหนังจากแผ่น แบ่งไฟล์ และป้ายสามมิติในโปรแกรมจริง (แผน encode ชั้น 5.3 · BUGS ข้อ 1170)
// ใช้: node scripts/check-encode-disc-live.mjs จากแท็บ Terminal · เปิดโปรแกรมโหมดพัฒนาก่อน (scripts/dev-app.ps1)
// 🔴 แผ่นเป็นของจำลองที่สร้างเอง ไม่ใช่แผ่นที่ขายจริง · ยังไม่มีแผ่น DVD ให้ลอง
// ของพี่กันจำไว้ทุกไบต์แล้วคืนให้ แม้ตัวตรวจล้มกลางทาง (check-encode-live/guard.mjs)
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { DISC } from "./check-encode-disc/names.mjs";
import { kit, probe, row } from "./check-encode-live/kit.mjs";
import { makeBluray, makeIso, mounted } from "./make-test-media/disc-files.mjs";

const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-5.3-จริง",
  TEMP = resolve(`test-media/ผลเทส/encode-disc-live-${process.pid}`),
  OUT = join(TEMP, "ไฟล์ที่แปลง"),
  FOLDER = join(TEMP, "แผ่น 'ลอง'"),
  ISO = join(TEMP, "แผ่น.iso"),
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
const { dropNote, guard, invoker, putBack } = await import("./check-encode-live/guard.mjs"),
  { PORT, connect } = await import("./lib/cdp-client.mjs"),
  c = await connect();
{
  const old = await invoker(c.evaluate)("disc_find", { paths: [] }).catch((e) => e.message);
  if (/not found/i.test(String(old))) quit("โปรแกรมที่เปิดอยู่ยังไม่มีชั้น 5.3");
}
const { note, why } = await guard(c.evaluate, TEMP, PORT);
if (!note) quit(why);
const t = kit(c),
  /** ลากมาวางจนหน้าต่างเปิด หน้าที่เพิ่งโหลดยังไม่ฟังการลาก */
  insert = (path) =>
    t.until(async () => {
      await t.drop([path]);
      return t.until(() => t.has(DISC.dlg), 1500, 100);
    }, 15_000),
  mine = async () => (await t.ours(TEMP)).at(-1);

async function copy(label, path) {
  if (!check(`${label} ลากมาวางแล้วหน้าต่างเลือกเรื่องเปิด`, await insert(path))) return null;
  const read = await t.until(() => t.has(DISC.state("list")), 40_000);
  if (!check(`${label} อ่านแผ่นได้`, read, await t.text(DISC.dlg))) return null;
  const titles = await c.evaluate(
    `[...document.querySelectorAll('${DISC.title()}')].map((e) => [e.dataset.discTitle, e.getAttribute("aria-checked"), e.innerText])`,
  );
  check(
    `${label} มีเรื่องเดียว เลือกไว้ให้ บอกภาษาจากแผ่น`,
    titles.length === 1 && titles[0][0] === "800" && titles[0][1] === "true" && /อังกฤษ.*ญี่ปุ่น/s.test(titles[0][2]),
    titles,
  );
  await c.shot(`${SHOTS}/${label}.png`);
  const before = (await t.ours(TEMP)).length;
  await c.click(DISC.go);
  const done = await t.until(async () => (await t.ours(TEMP)).length > before, 60_000);
  if (!check(`${label} คัดลอกเสร็จแล้วเข้าคิวเอง`, done, await t.text(DISC.dlg))) return null;
  check(`${label} หน้าต่างปิดเอง`, await t.until(async () => !(await t.has(DISC.dlg)), 5000));
  const item = await mine(),
    got = probe(item.job.src);
  check(
    `${label} ไฟล์ที่ได้ครบ เสียงสองภาษา บท และความยาว`,
    got.audio.join() === "ac3 eng,ac3 jpn" && got.chapters === 2 && Math.abs(got.seconds - 70) < 0.5,
    got,
  );
  return item.id;
}

/** ปิดหน้าต่างตอนกำลังอ่านแผ่น โปรแกรมเลิกอ่านและถอดไดรฟ์ (BUGS ข้อ 1271 · AUDIT encode ข้อ 86) */
async function leaveWhileReading() {
  if (!check("ลาก ISO มาวางอีกครั้ง", await insert(ISO))) return;
  const said = () => t.text(DISC.told);
  check("ระหว่างอ่านบอกว่าทำอะไรอยู่", await t.until(async () => /กำลัง/.test(await said()), 5000, 30), await said());
  await c.key("Escape");
  check("ปิดได้ทันที", await t.until(async () => !(await t.has(DISC.dlg)), 2000, 50));
  await t.until(() => mounted(ISO), 6000, 300);
  check("ไดรฟ์ของ ISO ไม่ค้าง", await t.until(() => !mounted(ISO), 20_000, 500));
}

/** ชื่อที่ใช้ไม่ได้ต้องรู้ทันที ไม่ใช่หลังคัดลอกเสร็จ */
async function badName() {
  const pick = { path: FOLDER, title: 800, seconds: 70, dir: OUT, name: `${"ก".repeat(60)}: ตอนแรก` },
    from = Date.now();
  const why = await t.invoke("disc_copy", { id: "disc-ชื่อ", pick }).then(
    () => "",
    (e) => e.message,
  );
  check("ชื่อที่ Windows ไม่รับบอกก่อนคัดลอก", /ชื่อ/.test(why) && Date.now() - from < 3000, [why, Date.now() - from]);
}

/** ขนาดของทุกแบบเท่าต้นฉบับ แบ่งไฟล์แล้วต่อความยาวต้องครบ และป้ายต้องอยู่ทุกไฟล์ */
async function encode(id) {
  await t.until(async () => !!(await mine())?.source, 20_000);
  const spec = structuredClone((await mine()).job.spec);
  Object.assign(spec, { container: "mkv", splitMb: 10 });
  Object.assign(spec.video, { encoder: "x264", bits: 0, params: { preset: "ultrafast" } });
  Object.assign(spec.video.rate, { mode: "bitrate", kbps: 3000, passes: 1 });
  await t.invoke("venc_queue_set", { ids: [id], spec, view: "sbs" });
  await t.only([id]);
  const said = () => t.text('[data-enc-out="view"]');
  check("แผงขวาบอกป้ายที่ตั้ง", await t.until(async () => /ซ้ายขวา/.test(await said()), 5000), await said());
  await c.shot(`${SHOTS}/แผงขวา.png`);
  await t.invoke("venc_queue_start", { ids: [id] });
  check("แปลงจบ", await t.finish(TEMP));
  const item = (await t.ours(TEMP)).find((i) => i.id === id);
  if (!check("แปลงสำเร็จ", item.state === "done", item.problem)) return;
  const files = [item.result, ...(item.result.rest ?? [])];
  check("ได้มากกว่าหนึ่งไฟล์ ไม่มีไฟล์ไหนเกิน 10 MB", files.length > 1 && files.every((f) => f.size <= 10e6), files);
  const seconds = files.map((f) => probe(f.path).seconds);
  check("ความยาวรวมครบ", Math.abs(seconds.reduce((a, b) => a + b, 0) - 70) < 1, seconds);
  const views = await Promise.all(files.map(async (f) => (await t.invoke("venc_source", { path: f.path })).video.view));
  check(
    "ป้ายสามมิติอยู่ทุกไฟล์",
    views.every((v) => v === "sbs"),
    views,
  );
  const pieces = `${row(id)} [data-enc-pieces]`;
  check("แถวบอกจำนวนไฟล์", (await t.text(pieces)).includes(`${files.length} ไฟล์`), await t.text(pieces));
  await c.shot(`${SHOTS}/แบ่งไฟล์เสร็จ.png`);
}

const { encode: theirs } = (await t.invoke("get_settings")).settings;
try {
  for (const d of [SHOTS, OUT, FOLDER]) mkdirSync(d, { recursive: true });
  makeBluray(FOLDER);
  makeIso(FOLDER, ISO);
  await t.invoke("set_settings", { patch: { encode: { ...theirs, dir: OUT, jobs: 1, priority: "normal" } } });
  // หน้าที่เปิดอยู่จำที่เก็บไฟล์เดิมไว้ ค่าที่ตั้งตรงถึง Rust ต้องโหลดหน้าใหม่ถึงเห็น
  await c.evaluate("((window.__old = true), location.reload())").catch(() => {});
  await t.until(
    () => c.evaluate('!window.__old && !!document.querySelector("[data-navlist] .nav")').catch(() => false),
    20_000,
  );
  check("เข้าหน้า encode", await t.until(() => t.page("encode").catch(() => false), 40_000));
  const id = await copy("โฟลเดอร์แผ่น", FOLDER);
  if (id) await encode(id);
  await copy("ไฟล์ ISO", ISO);
  check("ถอดไดรฟ์ของ ISO คืนแล้ว", await t.until(() => !mounted(ISO), 10_000, 1000));
  await leaveWhileReading();
  await badName();
  const left = readdirSync(OUT, { recursive: true }).filter((f) => String(f).includes("partial"));
  check("ไม่เหลือไฟล์ทำค้าง", !left.length, left);
} catch (e) {
  check("ทำไม่จบ", false, e.message);
  await c.shot(`${SHOTS}/ตก.png`).catch(() => {});
  await t.invoke("venc_queue_stop", {}).catch(() => {});
  await t.finish(TEMP).catch(() => {});
} finally {
  await putBack(c.evaluate, note);
  const { settings } = await t.invoke("get_settings");
  check("คืนค่าตั้ง encode ของพี่กันเท่าเดิม", JSON.stringify(settings.encode) === JSON.stringify(theirs), settings.encode);
  rmSync(TEMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  dropNote(PORT);
  c.close();
}
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${Math.round((Date.now() - start) / 1000)} วินาที`);
process.exit(fail ? 1 : 0);
