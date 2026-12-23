// ตัวตรวจชั้นไฟล์ที่แปลงกับหน้าจำลอง (BUGS ข้อ 1105 · แผน encode ชั้น 1.5) ไม่ต้องเปิดโปรแกรมหรือ vite
// ใช้: node scripts/check-encode-shelf.mjs [--only=ชื่อฉาก] · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-1.5
// Rust จำลองใช้ตัวเดียวกับ check-encode (check-encode/sim-shelf.mjs) ปกวาดเองทุกใบ · ชื่อ data-* อยู่ check-encode-shelf/names.mjs
import { cpus } from "node:os";
import "./lib/browsers.mjs";
import { chromium } from "playwright";
import { openMirror } from "./check-encode/mirror.mjs";
import { known, openShelfScene } from "./check-encode-shelf/kit.mjs";
import { CASES, redAll } from "./check-encode-shelf/red.mjs";
import { actScenes } from "./check-encode-shelf/scenes-act.mjs";
import { detailScenes } from "./check-encode-shelf/scenes-detail.mjs";
import { listScenes } from "./check-encode-shelf/scenes-list.mjs";
import { lookScenes } from "./check-encode-shelf/scenes-look.mjs";
import { manyScenes, timedScenes } from "./check-encode-shelf/scenes-many.mjs";
import { settingScenes } from "./check-encode-shelf/scenes-settings.mjs";
import { stateScenes } from "./check-encode-shelf/scenes-state.mjs";

if (process.argv.includes("--red")) process.exit((await redAll()) ? 1 : 0);

const option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3),
  only = option("only"),
  broken = CASES[option("case")],
  pick = (list) => (only ? list.filter((s) => s.name.includes(only)) : list),
  alone = pick(timedScenes),
  together = pick([
    ...lookScenes,
    ...actScenes,
    ...detailScenes,
    ...listScenes,
    ...stateScenes,
    ...manyScenes,
    ...settingScenes,
  ]);
if (!alone.length && !together.length) throw new Error(`ไม่มีฉากชื่อ ${only}`);

const start = Date.now(),
  mirror = await openMirror(broken?.hurt ? undefined : broken),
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
  let log = [];
  try {
    const t = await openShelfScene(browser, mirror.url, scene, broken?.hurt);
    log = t.log;
    await scene.run(t);
    await t.page.close();
  } catch (e) {
    log = [...log, { ok: false, name: `ฉาก ${scene.name} เปิดไม่สำเร็จ`, info: e.message.split("\n")[0] }];
  }
  console.log(`\n── ${scene.name} · ${((Date.now() - from) / 1000).toFixed(1)} วินาที`);
  log.forEach(print);
}

// จับเวลาก่อน ตอนยังไม่มีฉากอื่นใช้เครื่อง
for (const scene of alone) await play(scene);
const queue = [...together],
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
  print({ ok: known.seen.size > 25, name: `เห็นปุ่มกับช่องทั้งหมด ${known.seen.size} อย่าง`, info: [...known.seen] });
  print({ ok: !missed.length, name: "กดแล้วครบทุกอย่างที่เห็น", info: missed });
}
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${((Date.now() - start) / 1000).toFixed(0)} วินาที`);
process.exit(fail ? 1 : 0);
