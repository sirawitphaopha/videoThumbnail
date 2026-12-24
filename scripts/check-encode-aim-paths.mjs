// ตัวตรวจทางย่อยของการตั้งคะแนนกับหาเรื่องที่คุ้ม ที่ check-encode-score.mjs กับ check-encode-worth.mjs ไม่ได้กด (แผน encode ชั้น 4.3) ไม่ต้องเปิดโปรแกรม
// ปิดแล้วเปิดใหม่ หาซ้ำแล้วหยุด สองเรื่องสลับกัน ห้องลองค่า หน้าตั้งค่าละเอียด หนัง HDR จอเตี้ย ช่องว่างตอนเลื่อน ชุดคนละชนิด
// ใช้: node scripts/check-encode-aim-paths.mjs [--only=ชื่อฉาก] · --red ทำพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง
import "./lib/browsers.mjs";
import { chromium } from "playwright";
import { openMirror } from "./check-encode/mirror.mjs";
import { CASES, redAll } from "./check-encode-aim-paths/red.mjs";

if (process.argv.includes("--red")) process.exit((await redAll()) ? 1 : 0);

const { findPaths } = await import("./check-encode-aim-paths/scenes-find.mjs"),
  { shownPaths } = await import("./check-encode-aim-paths/scenes-shown.mjs"),
  { worthPaths } = await import("./check-encode-aim-paths/scenes-worth.mjs"),
  SCENES = { ...findPaths, ...shownPaths, ...worthPaths },
  option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3),
  only = option("only"),
  left = Object.entries(SCENES).filter(([name]) => !only || name.includes(only));
if (!left.length) throw new Error(`ไม่มีฉากชื่อ ${only} · มี ${Object.keys(SCENES).join(" · ")}`);

const start = Date.now(),
  mirror = await openMirror(CASES[option("case")]),
  // Windows สุ่มพอร์ตว่างให้ได้เลขที่ Chromium ห้ามเปิด
  browser = await chromium.launch({ args: [`--explicitly-allowed-ports=${new URL(mirror.url).port}`] });
let pass = 0,
  fail = 0;
async function play([name, [open, seed, run, more]]) {
  const t = await open(browser, mirror.url, { sim: { ...(seed && { seed }), ...more } });
  await run(t).catch((e) => t.check(`ฉาก ${name} ทำไม่จบ`, false, e.message.split("\n").slice(0, 2).join(" ")));
  await t.page.close();
  console.log(`\n── ${name}`);
  for (const { ok, name: what, info } of t.log) {
    if (ok) pass++;
    else fail++;
    console.log(`${ok ? "✓" : "✗"} ${what}${ok ? "" : `  · ${JSON.stringify(info)}`}`);
  }
}
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (left.length) await play(left.shift());
  }),
);
await browser.close();
mirror.close();
console.log(`\nผ่าน ${pass} ไม่ผ่าน ${fail} · ${((Date.now() - start) / 1000).toFixed(0)} วินาที`);
process.exit(fail ? 1 : 0);
