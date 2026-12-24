// ตัวตรวจห้องลองค่ากับคะแนนภาพ กับหน้าจำลอง ลองห้าระดับ ผลขึ้นทีละแถว ใช้แล้วลงคิวจริง กราฟคะแนน (แผน encode ชั้น 4.2) ไม่ต้องเปิดโปรแกรม
// ใช้: node scripts/check-lab.mjs [--only=ชื่อฉาก] · --red ทำพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-4.2
//   --stand-in ใช้หน้าตัวแทนอย่างง่ายแทนหน้าจริง ไว้พิสูจน์ว่าตัวตรวจเขียวกับของถูก (check-lab/stand-in.mjs) ใส่คู่กับ --red ได้
// ลอง crf ห้าระดับกับไฟล์จริงแล้วเทียบขนาดทั้งไฟล์ อยู่ check-lab-live.mjs
import { readdirSync, rmSync } from "node:fs";
import { cpus } from "node:os";
import "./lib/browsers.mjs";
import { chromium } from "playwright";
import { openMirror } from "./check-encode/mirror.mjs";
import { openStandIn } from "./check-lab/stand-in.mjs";

// ตัวพิสูจน์เปิดโปรเซสลูก ตัวแปรแวดล้อมไปถึงลูกเอง · ตั้งก่อนอ่านเครื่องมือของฉาก ที่เก็บภาพขึ้นกับตัวนี้
if (process.argv.includes("--stand-in")) process.env.LAB_STAND_IN = "1";
const standIn = process.env.LAB_STAND_IN === "1",
  { CASES, redAll } = await import("./check-lab/red.mjs");
if (process.argv.includes("--red")) process.exit((await redAll()) ? 1 : 0);

const { BROKEN, SHOTS, openRoom } = await import("./check-lab/kit.mjs"),
  { opener } = await import("./check-scene-join/kit.mjs"),
  { stage } = await import("./check-scene/kit.mjs"),
  { pathScenes } = await import("./check-lab/scenes-paths.mjs"),
  { openScoreCompare, openScoreShelf } = await import("./check-lab/score-kit.mjs"),
  { lookScenes } = await import("./check-lab/scenes-look.mjs"),
  { moreScenes } = await import("./check-lab/scenes-more.mjs"),
  { runScenes } = await import("./check-lab/scenes-run.mjs"),
  { scoreScenes } = await import("./check-lab/scenes-score.mjs"),
  { useScenes } = await import("./check-lab/scenes-use.mjs");

const OPEN = {
    room: openRoom,
    compare: openScoreCompare,
    shelf: openScoreShelf,
    // หน้าฉากตัวจริงเปิดหน้าต่างตั้งค่าละเอียดบานเดียวกันโดยไม่มีคิว
    scene: async (browser, url) => {
      const log = [];
      return Object.assign(await stage(browser, url, { open: opener }, { log, shots: null }), { log });
    },
  },
  option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3),
  only = option("only"),
  broken = CASES[option("case")],
  /** พังที่โค้ดของหน้าจริงทำตอนรวมหน้า ที่เหลือทำตอนเปิดหน้า */
  inCode = broken?.file ? broken : undefined,
  every = [...runScenes, ...useScenes, ...moreScenes, ...scoreScenes, ...lookScenes, ...(standIn ? [] : pathScenes)],
  scenes = only ? every.filter((s) => s.name.includes(only)) : every;
if (!scenes.length) throw new Error(`ไม่มีฉากชื่อ ${only} · มี ${every.map((s) => s.name).join(" · ")}`);

// ภาพตอนตกของรอบก่อน อ่านปนกับรอบนี้แล้วเข้าใจผิด
if (!BROKEN) for (const f of readdirSync(SHOTS)) if (f.startsWith("ตก-")) rmSync(`${SHOTS}/${f}`);

const start = Date.now(),
  mirror = await (standIn ? openStandIn() : openMirror(inCode)),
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
    const t = await OPEN[scene.on ?? "room"](browser, mirror.url, scene, inCode ? undefined : broken);
    log = t.log;
    await scene
      .run(t)
      .catch((e) => t.check(`ฉาก ${scene.name} ทำไม่จบ`, false, e.message.split("\n").slice(0, 2).join(" ")));
    if (t.errors) t.check("หน้าไม่ล้ม", !t.errors.length, t.errors);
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
