// ตัวตรวจการแบ่งท่อนกับหน้าจำลอง เลือกวิธี เหตุที่แบ่งไม่ได้ แถบหลายช่อง หยุดแล้วทำต่อ ลบท่อน (แผน encode ชั้น 5.1) ไม่ต้องเปิดโปรแกรม
// ใช้: node scripts/check-encode-segment.mjs [--only=ชื่อฉาก] · --red ทำพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-5.1
// Rust จำลองอยู่ check-encode/sim-segment.mjs · แปลงไฟล์จริง หยุดกลางท่อน ปิดเปิดโปรแกรม อยู่ check-encode-segment-live.mjs
import { runScenes } from "./check-encode-score/run.mjs";
import { CASES, redAll } from "./check-encode-segment/red.mjs";

if (process.argv.includes("--red")) process.exit((await redAll()) ? 1 : 0);

const { BROKEN, SHOTS, openSegment } = await import("./check-encode-segment/kit.mjs"),
  { lookScenes } = await import("./check-encode-segment/scenes-look.mjs"),
  { resumeScenes } = await import("./check-encode-segment/scenes-resume.mjs"),
  { runScenes: workScenes } = await import("./check-encode-segment/scenes-run.mjs"),
  { setScenes } = await import("./check-encode-segment/scenes-set.mjs");

await runScenes({
  scenes: [...setScenes, ...workScenes, ...resumeScenes, ...lookScenes],
  open: { segment: openSegment },
  cases: CASES,
  shots: BROKEN ? null : SHOTS,
});
