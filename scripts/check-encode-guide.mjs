// ตัวตรวจคู่มือ encode กับหน้าจำลอง (BUGS ข้อ 1133 · แผน encode ชั้น 3.1) ไม่ต้องเปิดโปรแกรมหรือ vite
// ใช้: node scripts/check-encode-guide.mjs [--only=ชื่อฉาก] · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-3.1
// จำนวนหัวข้อเทียบกับไฟล์ข้อมูลโดยตรง ไม่ผ่านโค้ดของหน้า
import { guideCases } from "./check-encode-guide/red.mjs";
import { guideScenes } from "./check-encode-guide/scenes.mjs";
import { runScenes } from "./check-scene/run.mjs";

await runScenes({
  script: "scripts/check-encode-guide.mjs",
  shots: "test-media/ผลเทส/encode-คืนนี้/ภาพ-3.1",
  scenes: guideScenes,
  cases: guideCases,
});
