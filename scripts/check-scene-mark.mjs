// ตัวตรวจจำฉากจากหน้าดูหนังกับหน้าจำลอง (BUGS ข้อ 1112 · แผน encode ชั้น 2.1) ไม่ต้องเปิดโปรแกรมหรือ vite
// ใช้: node scripts/check-scene-mark.mjs [--only=ชื่อฉาก] · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-2.1
import { markCases } from "./check-scene/red-mark.mjs";
import { runScenes } from "./check-scene/run.mjs";
import { markScenes } from "./check-scene/scenes-mark.mjs";

await runScenes({
  script: "scripts/check-scene-mark.mjs",
  shots: "test-media/ผลเทส/encode-คืนนี้/ภาพ-2.1",
  scenes: markScenes,
  cases: markCases,
});
