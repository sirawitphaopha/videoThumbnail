// ตัวตรวจหน้าต่างทำภาพเคลื่อนไหวกับหน้าจำลอง (BUGS ข้อ 1113 · แผน encode ชั้น 2.3) ไม่ต้องเปิดโปรแกรมหรือ vite
// ใช้: node scripts/check-anim.mjs [--only=ชื่อฉาก] · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-2.3
import { animCases } from "./check-anim/red.mjs";
import { animScenes } from "./check-anim/scenes.mjs";
import { runScenes } from "./check-scene/run.mjs";

await runScenes({
  script: "scripts/check-anim.mjs",
  shots: "test-media/ผลเทส/encode-คืนนี้/ภาพ-2.3",
  scenes: animScenes,
  cases: animCases,
});
