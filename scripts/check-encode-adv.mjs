// ตัวตรวจหน้าต่างตั้งค่าละเอียดของหน้า encode กับหน้าจำลอง (BUGS ข้อ 1061.5 1075 · แผน encode ชั้น 1.4) ไม่ต้องเปิดโปรแกรมหรือ vite
// ใช้: node scripts/check-encode-adv.mjs [--only=ชื่อฉาก] · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-1.4
// แก้ทุกช่องของทุกตัวเข้ารหัสจริงบนจอ แล้วเทียบกับคำสั่งที่ Rust จำลองต่อจากงานนั้น · ค่าไปถึงไฟล์จริงไหมอยู่ check-encode-adv-live.mjs · ffmpeg รับทุกค่าไหมอยู่ check-encode-values.mjs
import { readdirSync, rmSync } from "node:fs";
import { cpus } from "node:os";
import "./lib/browsers.mjs";
import { chromium } from "playwright";
import { openMirror } from "./check-encode/mirror.mjs";
import { SHOTS, known, openAdv } from "./check-encode-adv/kit.mjs";
import { CASES, redAll } from "./check-encode-adv/red.mjs";
import { editScenes } from "./check-encode-adv/scenes-edit.mjs";
import { findScenes } from "./check-encode-adv/scenes-find.mjs";
import { keepScenes } from "./check-encode-adv/scenes-keep.mjs";
import { lookScenes } from "./check-encode-adv/scenes-look.mjs";
import { moreScenes } from "./check-encode-adv/scenes-more.mjs";
import { ownScenes } from "./check-encode-adv/scenes-own.mjs";
import { pasteScenes } from "./check-encode-adv/scenes-paste.mjs";
import { wrongScenes } from "./check-encode-adv/scenes-wrong.mjs";

if (process.argv.includes("--red")) process.exit((await redAll()) ? 1 : 0);

const option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3),
  only = option("only"),
  every = [
    ...lookScenes,
    ...editScenes,
    ...wrongScenes,
    ...findScenes,
    ...pasteScenes,
    ...keepScenes,
    ...moreScenes,
    ...ownScenes,
  ],
  scenes = only ? every.filter((s) => s.name.includes(only)) : every;
if (!scenes.length) throw new Error(`ไม่มีฉากชื่อ ${only} · มี ${every.map((s) => s.name).join(" · ")}`);

// ภาพตอนตกของรอบก่อน อ่านปนกับรอบนี้แล้วเข้าใจผิด
if (!option("case")) for (const f of readdirSync(SHOTS)) if (f.startsWith("ตก-")) rmSync(`${SHOTS}/${f}`);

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
  let log = [];
  try {
    const t = await openAdv(browser, mirror.url, scene);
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

// ฉากใหญ่เริ่มก่อน ไม่งั้นท้ายรอบเหลือหน้าเดียวทำฉากยาวอยู่คนเดียว
const queue = scenes.toSorted((a, b) => b.weight - a.weight),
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
  print({ ok: known.seen.size > 40, name: `เห็นปุ่มกับช่องในหน้าต่าง ${known.seen.size} อย่าง`, info: [...known.seen] });
  print({ ok: !missed.length, name: "กดแล้วครบทุกอย่างที่เห็น", info: missed });
}
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${((Date.now() - start) / 1000).toFixed(0)} วินาที`);
process.exit(fail ? 1 : 0);
