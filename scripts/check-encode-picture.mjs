// ตัวตรวจหน้าต่างปรับภาพของหน้า encode กับหน้าจำลอง (BUGS ข้อ 1074 · แผน encode ชั้น 1.3) ไม่ต้องเปิดโปรแกรมหรือ vite
// ใช้: node scripts/check-encode-picture.mjs [--only=ชื่อฉาก] · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-1.3
// Rust จำลองใช้ตัวเดียวกับ check-encode (check-encode/sim.mjs) ภาพหลังวาดจากค่าที่หน้าจอส่งจริง · ชื่อช่องกับชื่อ data-* อยู่ check-encode-picture/names.mjs
import { cpus } from "node:os";
import "./lib/browsers.mjs";
import { chromium } from "playwright";
import { openMirror } from "./check-encode/mirror.mjs";
import { known, openPicture } from "./check-encode-picture/kit.mjs";
import { CASES, redAll } from "./check-encode-picture/red.mjs";
import { cropScenes } from "./check-encode-picture/scenes-crop.mjs";
import { fieldScenes } from "./check-encode-picture/scenes-fields.mjs";
import { foundScenes } from "./check-encode-picture/scenes-found.mjs";
import { imageScenes } from "./check-encode-picture/scenes-image.mjs";
import { lookScenes } from "./check-encode-picture/scenes-look.mjs";

if (process.argv.includes("--red")) process.exit((await redAll()) ? 1 : 0);

const option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3),
  only = option("only"),
  broken = CASES[option("case")],
  every = [...lookScenes, ...fieldScenes, ...cropScenes, ...foundScenes, ...imageScenes],
  scenes = only ? every.filter((s) => s.name.includes(only)) : every;
if (!scenes.length) throw new Error(`ไม่มีฉากชื่อ ${only} · มี ${every.map((s) => s.name).join(" · ")}`);

const start = Date.now(),
  mirror = await openMirror(broken?.css && { css: broken.css }),
  // Windows สุ่มพอร์ตว่างให้ได้เลขที่ Chromium ห้ามเปิด เช่น 1723 นาน ๆ ครั้งหน้าจะเปิดไม่ได้ทั้งชุด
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
    const t = await openPicture(browser, mirror.url, scene, broken?.hurt);
    log = t.log;
    await scene
      .run(t)
      .catch((e) => t.check(`ฉาก ${scene.name} ทำไม่จบ`, false, e.message.split("\n").slice(0, 2).join(" ")));
    await t.page.close();
  } catch (e) {
    log = [...log, { ok: false, name: `ฉาก ${scene.name} เปิดไม่สำเร็จ`, info: e.message.split("\n")[0] }];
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
  print({ ok: known.seen.size > 60, name: `เห็นปุ่มกับช่องในหน้าต่าง ${known.seen.size} อย่าง`, info: [...known.seen] });
  print({ ok: !missed.length, name: "กดแล้วครบทุกอย่างที่เห็น", info: missed });
}
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${((Date.now() - start) / 1000).toFixed(0)} วินาที`);
process.exit(fail ? 1 : 0);
