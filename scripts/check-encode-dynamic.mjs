// ตัวตรวจ Dolby Vision กับ HDR10+ กับหน้าจำลอง ป้ายในคิว บรรทัดใต้ตัวเลือก HDR และกราฟความสว่างในหน้า MediaInfo (แผน encode ชั้น 5.2) ไม่ต้องเปิดโปรแกรม
// ใช้: node scripts/check-encode-dynamic.mjs [--only=ชื่อฉาก] · --red ทำพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-5.2
// Rust จำลองอยู่ check-encode/sim-dynamic.mjs · แปลงไฟล์จริงแล้วอ่านกลับทุกเฟรมอยู่ check-encode-dynamic-live.mjs กับเทส Rust vencode::dynamic
import { runScenes } from "./check-encode-score/run.mjs";
import { CASES, redAll } from "./check-encode-dynamic/red.mjs";

if (process.argv.includes("--red")) process.exit((await redAll()) ? 1 : 0);

const { BROKEN, SHOTS, openDynamic } = await import("./check-encode-dynamic/kit.mjs"),
  { lightScenes } = await import("./check-encode-dynamic/scenes-light.mjs"),
  { lookScenes } = await import("./check-encode-dynamic/scenes-look.mjs"),
  { queueScenes } = await import("./check-encode-dynamic/scenes-queue.mjs");

await runScenes({
  scenes: [...queueScenes, ...lightScenes, ...lookScenes],
  open: { dynamic: openDynamic },
  cases: CASES,
  shots: BROKEN ? null : SHOTS,
});
