// ตัวตรวจหน้าเทียบเฟรมกับหน้าจำลอง (แผน encode ชั้น 4.1) ไม่ต้องเปิดโปรแกรมหรือ vite · สลับภาพแล้วจุดเดิมต้องไม่ขยับแม้จุดเดียว วัดจากจุดภาพที่ถ่ายจริง
// ใช้: node scripts/check-compare.mjs [--only=ชื่อฉาก] · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-4.1
import { SHOTS } from "./check-compare/dense.mjs";
import { enterScenes } from "./check-compare/scenes-enter.mjs";
import { fileScenes } from "./check-compare/scenes-files.mjs";
import { flipScenes } from "./check-compare/scenes-flip.mjs";
import { frameScenes } from "./check-compare/scenes-frames.mjs";
import { compareCases } from "./check-compare/red.mjs";
import { gaugeScenes } from "./check-compare/scenes-gauge.mjs";
import { lookScenes } from "./check-compare/scenes-look.mjs";
import { modeScenes } from "./check-compare/scenes-modes.mjs";
import { setScenes } from "./check-compare/scenes-sets.mjs";
import { runScenes } from "./check-scene/run.mjs";

await runScenes({
  script: "scripts/check-compare.mjs",
  shots: SHOTS,
  scenes: [
    ...gaugeScenes,
    ...flipScenes,
    ...modeScenes,
    ...frameScenes,
    ...fileScenes,
    ...setScenes,
    ...lookScenes,
    ...enterScenes,
  ],
  cases: compareCases,
});
