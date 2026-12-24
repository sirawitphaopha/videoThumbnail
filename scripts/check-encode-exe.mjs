// ตัวตรวจการเลือกตัวเข้ารหัสต้นฉบับกับหน้าจำลอง หัวข้อในหน้าตั้งค่า ช่องเลือกตัวในหน้าต่างตั้งค่าละเอียด และเรื่องในคิว (แผน encode ชั้น 3.2) ไม่ต้องเปิดโปรแกรม
// ใช้: node scripts/check-encode-exe.mjs [--only=ชื่อฉาก] · --red ทำพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-3.2
//   --stand-in ใช้หน้าตัวแทนอย่างง่ายแทนหน้าจริง ไว้พิสูจน์ว่าตัวตรวจเขียวกับของถูก (check-encode-exe/stand-in.mjs) ใส่คู่กับ --red ได้
// แปลงไฟล์ด้วย exe จริงแล้วเทียบเฟรม ป้ายสี และเวลา อยู่ check-encode-exe-live.mjs
import { readdirSync, rmSync } from "node:fs";
import { cpus } from "node:os";
import "./lib/browsers.mjs";
import { chromium } from "playwright";
import { openMirror } from "./check-encode/mirror.mjs";
import { SHOTS, openExe } from "./check-encode-exe/kit.mjs";
import { CASES, redAll } from "./check-encode-exe/red.mjs";
import { advScenes } from "./check-encode-exe/scenes-adv.mjs";
import { listScenes } from "./check-encode-exe/scenes-list.mjs";
import { lookScenes } from "./check-encode-exe/scenes-look.mjs";
import { queueScenes } from "./check-encode-exe/scenes-queue.mjs";
import { openStandIn } from "./check-encode-exe/stand-in.mjs";

// ตัวพิสูจน์เปิดโปรเซสลูก ตัวแปรแวดล้อมไปถึงลูกเอง
if (process.argv.includes("--stand-in")) process.env.EXE_STAND_IN = "1";
const standIn = process.env.EXE_STAND_IN === "1";
if (process.argv.includes("--red")) process.exit((await redAll()) ? 1 : 0);

const option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3),
  only = option("only"),
  broken = CASES[option("case")],
  every = [...listScenes, ...advScenes, ...queueScenes, ...lookScenes],
  scenes = only ? every.filter((s) => s.name.includes(only)) : every;
if (!scenes.length) throw new Error(`ไม่มีฉากชื่อ ${only} · มี ${every.map((s) => s.name).join(" · ")}`);

// ภาพตอนตกของรอบก่อน อ่านปนกับรอบนี้แล้วเข้าใจผิด
if (!broken) for (const f of readdirSync(SHOTS)) if (f.startsWith("ตก-")) rmSync(`${SHOTS}/${f}`);

const start = Date.now(),
  mirror = await (standIn ? openStandIn() : openMirror()),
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
    const t = await openExe(browser, mirror.url, scene, broken);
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
console.log(
  `\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${((Date.now() - start) / 1000).toFixed(0)} วินาที${standIn ? " · หน้าตัวแทน ไม่ใช่หน้าจริง" : ""}`,
);
process.exit(fail ? 1 : 0);
