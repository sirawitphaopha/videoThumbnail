// ตัวตรวจแต่งเสียง เลื่อนเวลาทีละแทร็ก และป้าย Forced กับหน้าจำลอง (แผน encode ชั้น 5.5 · BUGS ข้อ 1175) ไม่ต้องเปิดโปรแกรม
// ใช้: node scripts/check-encode-sound.mjs [--only=ชื่อฉาก] · --red ทำพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-5.5
// เสียงที่ได้จริงกับเวลาที่เลื่อนจริงอยู่ในเทส Rust audio::encode::polish กับ vencode::mux
import { runScenes } from "./check-encode-score/run.mjs";
import { CASES, redAll } from "./check-encode-sound/red.mjs";

if (process.argv.includes("--red")) process.exit((await redAll()) ? 1 : 0);

const { BROKEN, SHOTS, openSound } = await import("./check-encode-sound/kit.mjs"),
  { scenes } = await import("./check-encode-sound/scenes.mjs");

await runScenes({ scenes, open: { sound: openSound }, cases: CASES, shots: BROKEN ? null : SHOTS });
