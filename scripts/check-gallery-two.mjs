// ตัวตรวจคลังภาพสองคลังกับหน้าจำลอง (BUGS ข้อ 1113 · แผน encode ชั้น 2.4) ไม่ต้องเปิดโปรแกรมหรือ vite
// ใช้: node scripts/check-gallery-two.mjs [--only=ชื่อฉาก] · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-2.4
import { galleryCases } from "./check-gallery-two/red.mjs";
import { galleryScenes } from "./check-gallery-two/scenes.mjs";
import { runScenes } from "./check-scene/run.mjs";

await runScenes({
  script: "scripts/check-gallery-two.mjs",
  shots: "test-media/ผลเทส/encode-คืนนี้/ภาพ-2.4",
  scenes: galleryScenes,
  cases: galleryCases,
});
