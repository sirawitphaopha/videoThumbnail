// ตัวตรวจปุ่มข้ามเพลงเปิดเพลงปิดกับหน้าจำลอง (BUGS ข้อ 1185 · แผน encode ชั้น 6.1) ไม่ต้องเปิดโปรแกรมหรือ vite
// ใช้: node scripts/check-skip-song.mjs [--only=ชื่อฉาก] · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-6.1
import { runScenes } from "./check-scene/run.mjs";
import { skipCases } from "./check-skip-song/red.mjs";
import { skipScenes } from "./check-skip-song/scenes.mjs";

await runScenes({
  script: "scripts/check-skip-song.mjs",
  shots: "test-media/ผลเทส/encode-คืนนี้/ภาพ-6.1",
  scenes: skipScenes,
  cases: skipCases,
});
