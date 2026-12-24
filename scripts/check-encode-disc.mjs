// ตัวตรวจเปิดหนังจากแผ่น แบ่งไฟล์ตามขนาด และป้ายสามมิติกับ 360 องศา กับหน้าจำลอง (แผน encode ชั้น 5.3 · BUGS ข้อ 1170) ไม่ต้องเปิดโปรแกรม
// ใช้: node scripts/check-encode-disc.mjs [--only=ชื่อฉาก] · --red ทำพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-5.3
// Rust จำลองอยู่ check-encode/sim-disc.mjs · แผ่นจำลองกับไฟล์จริงอยู่ในเทส Rust vencode::disc vencode::split vencode::view
import { runScenes } from "./check-encode-score/run.mjs";
import { CASES, redAll } from "./check-encode-disc/red.mjs";

if (process.argv.includes("--red")) process.exit((await redAll()) ? 1 : 0);

const { BROKEN, SHOTS, openDisc } = await import("./check-encode-disc/kit.mjs"),
  { scenes } = await import("./check-encode-disc/scenes.mjs");

await runScenes({ scenes, open: { disc: openDisc }, cases: CASES, shots: BROKEN ? null : SHOTS });
