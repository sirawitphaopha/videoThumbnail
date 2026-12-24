// ตัวตรวจวิธีตั้งคะแนนให้โปรแกรมหา crf กับหน้าจำลอง เลือกวิธี ลองหา ผลทีละรอบ ผลเก่า ในคิว (แผน encode ชั้น 4.3) ไม่ต้องเปิดโปรแกรม
// ใช้: node scripts/check-encode-score.mjs [--only=ชื่อฉาก] · --red ทำพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-4.3
//   --stand-in ใช้หน้าตัวแทนอย่างง่ายแทนหน้าจริง ไว้พิสูจน์ว่าตัวตรวจเขียวกับของถูก (check-encode-score/stand-in.mjs) ใส่คู่กับ --red ได้
// ตั้ง 85 กับไฟล์จริงแล้ววัดทั้งไฟล์ อยู่ check-encode-score-live.mjs · หาเรื่องที่คุ้มอยู่ check-encode-worth.mjs
import { runScenes } from "./check-encode-score/run.mjs";
import { CASES, redAll } from "./check-encode-score/red.mjs";
import { openStandIn } from "./check-encode-score/stand-in.mjs";

// ตัวพิสูจน์เปิดโปรเซสลูก ตัวแปรแวดล้อมไปถึงลูกเอง · ตั้งก่อนอ่านเครื่องมือของฉาก ที่เก็บภาพขึ้นกับตัวนี้
if (process.argv.includes("--stand-in")) process.env.AIM_STAND_IN = "1";
if (process.argv.includes("--red")) process.exit((await redAll()) ? 1 : 0);

const { BROKEN, SHOTS, openAim, openAimShelf } = await import("./check-encode-score/kit.mjs"),
  { findScenes } = await import("./check-encode-score/scenes-find.mjs"),
  { lookScenes } = await import("./check-encode-score/scenes-look.mjs"),
  { queueScenes } = await import("./check-encode-score/scenes-queue.mjs"),
  { setScenes } = await import("./check-encode-score/scenes-set.mjs");

await runScenes({
  scenes: [...setScenes, ...findScenes, ...queueScenes, ...lookScenes],
  open: { encode: openAim, shelf: openAimShelf },
  cases: CASES,
  shots: BROKEN ? null : SHOTS,
  standIn: process.env.AIM_STAND_IN === "1" ? openStandIn : null,
});
