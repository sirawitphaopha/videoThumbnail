// ตัวตรวจหน้า encode กับหน้าจำลอง (BUGS ข้อ 1069 · แผน encode ชั้น 1.2) ไม่ต้องเปิดโปรแกรมหรือ vite
// ใช้: node scripts/check-encode.mjs [--only=ชื่อฉาก] · --red ทำโค้ดพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-1.2
// Rust จำลองที่คิวเดินได้จริงอยู่ check-encode/sim.mjs · แต่ละฉากมีหน้าของตัวเอง รันพร้อมกันในเบราว์เซอร์เดียว
// ฉากสุดท้ายเทียบว่าปุ่มทุกปุ่มที่เคยเห็นถูกกดแล้ว ปุ่มใหม่ที่ไม่มีใครกดจะแดงเอง
import { cpus } from "node:os";
import "./lib/browsers.mjs";
import { chromium } from "playwright";
import { known, openScene } from "./check-encode/kit.mjs";
import { openMirror } from "./check-encode/mirror.mjs";
import { CASES, redAll } from "./check-encode/red.mjs";
import { addScenes } from "./check-encode/scenes-add.mjs";
import { lookScenes } from "./check-encode/scenes-look.mjs";
import { presetScenes } from "./check-encode/scenes-preset.mjs";
import { queueScenes } from "./check-encode/scenes-queue.mjs";
import { runScenes } from "./check-encode/scenes-run.mjs";
import { setScenes } from "./check-encode/scenes-set.mjs";
import { trackScenes } from "./check-encode/scenes-track.mjs";

if (process.argv.includes("--red")) {
  process.exit((await redAll()) ? 1 : 0);
}

const option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3),
  only = option("only"),
  every = [...presetScenes, ...setScenes, ...lookScenes, ...runScenes, ...addScenes, ...queueScenes, ...trackScenes],
  scenes = only ? every.filter((s) => s.name.includes(only)) : every;
if (!scenes.length) throw new Error(`ไม่มีฉากชื่อ ${only} · มี ${every.map((s) => s.name).join(" · ")}`);

const start = Date.now(),
  mirror = await openMirror(CASES[option("case")]),
  // Windows สุ่มพอร์ตว่างให้ได้เลขที่ Chromium ห้ามเปิด เช่น 1723
  browser = await chromium.launch({ args: [`--explicitly-allowed-ports=${new URL(mirror.url).port}`] });
let pass = 0,
  fail = 0;
const print = ({ ok, name, info }) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || info === undefined ? "" : `  · ${JSON.stringify(info)}`}`);
};

async function play(scene) {
  const from = Date.now();
  let log;
  try {
    const t = await openScene(browser, mirror.url, scene);
    log = t.log;
    await scene.run(t);
    await t.page.close();
  } catch (e) {
    log = [...(log ?? []), { ok: false, name: `ฉาก ${scene.name} เปิดไม่สำเร็จ`, info: e.message.split("\n")[0] }];
  }
  console.log(`\n── ${scene.name} · ${((Date.now() - from) / 1000).toFixed(1)} วินาที`);
  log.forEach(print);
}

const queue = [...scenes],
  hands = Math.min(8, Math.max(2, cpus().length - 4));
await Promise.all(
  Array.from({ length: hands }, async () => {
    while (queue.length) await play(queue.shift());
  }),
);
await browser.close();
mirror.close();

if (!only) {
  console.log("\n── กดครบทุกปุ่ม");
  const missed = [...known.seen].filter((k) => !known.hit.has(k));
  print({ ok: known.seen.size > 40, name: `เห็นปุ่มกับช่องทั้งหมด ${known.seen.size} อย่าง`, info: [...known.seen] });
  print({ ok: !missed.length, name: "กดแล้วครบทุกอย่างที่เห็น", info: missed });
}
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${((Date.now() - start) / 1000).toFixed(0)} วินาที`);
process.exit(fail ? 1 : 0);
