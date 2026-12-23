// ตัวตรวจหน้าฉากแบบโปรแกรมตัดต่อกับหน้าจำลอง (BUGS ข้อ 1112 · แผน encode ชั้น 2.2) ไม่ต้องเปิดโปรแกรมหรือ vite
// ใช้: node scripts/check-scene-page.mjs [--only=ชื่อฉาก] · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-2.2
import { pageCases } from "./check-scene/red-page.mjs";
import { runScenes } from "./check-scene/run.mjs";
import { pageScenes } from "./check-scene/scenes-page.mjs";

await runScenes({
  script: "scripts/check-scene-page.mjs",
  shots: "test-media/ผลเทส/encode-คืนนี้/ภาพ-2.2",
  scenes: pageScenes,
  cases: pageCases,
});
