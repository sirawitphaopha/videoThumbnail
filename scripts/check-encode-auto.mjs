// ตัวตรวจคิวอัตโนมัติ ตั้งเวลา จุดพัก เฝ้าโฟลเดอร์ คำสั่งเมื่อเสร็จ ชื่อไฟล์ กับหน้าจำลอง (แผน encode ชั้น 5.4 · BUGS ข้อ 1171) ไม่ต้องเปิดโปรแกรม
// ใช้: node scripts/check-encode-auto.mjs [--only=ชื่อฉาก] · --red ทำพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-5.4
// Rust จำลองอยู่ check-encode/sim-auto.mjs · ตัวเฝ้าโฟลเดอร์กับคำสั่งจริงอยู่ในเทส Rust vencode::auto
import { runScenes } from "./check-encode-score/run.mjs";
import { CASES, redAll } from "./check-encode-auto/red.mjs";

if (process.argv.includes("--red")) process.exit((await redAll()) ? 1 : 0);

const { BROKEN, SHOTS, openAuto } = await import("./check-encode-auto/kit.mjs"),
  { scenes } = await import("./check-encode-auto/scenes.mjs");

await runScenes({ scenes, open: { auto: openAuto }, cases: CASES, shots: BROKEN ? null : SHOTS });
