// ตัวตรวจแท็บหาหนังซ้ำกับหน้าจำลอง (BUGS ข้อ 1186 · แผน encode ชั้น 6.2) ไม่ต้องเปิดโปรแกรมหรือ vite
// ใช้: node scripts/check-same-movie.mjs [--only=ชื่อฉาก] · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-6.2
import { runScenes } from "./check-scene/run.mjs";
import { dupCases } from "./check-same-movie/red.mjs";
import { dupScenes } from "./check-same-movie/scenes.mjs";

await runScenes({
  script: "scripts/check-same-movie.mjs",
  shots: "test-media/ผลเทส/encode-คืนนี้/ภาพ-6.2",
  scenes: dupScenes,
  cases: dupCases,
});
