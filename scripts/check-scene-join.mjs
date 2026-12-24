// ตัวตรวจตัดและรวมฉากกับหน้าจำลอง (แผน encode ชั้น 2.5) ไม่ต้องเปิดโปรแกรมหรือ vite · จำนวนเฟรมที่บอกบนจอต้องเท่ากับที่จะได้ในไฟล์
// ใช้: node scripts/check-scene-join.mjs [--only=ชื่อฉาก] · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-2.5
import { runScenes } from "./check-scene/run.mjs";
import { joinCases } from "./check-scene-join/red.mjs";
import { allScenes } from "./check-scene-join/scenes.mjs";

await runScenes({
  script: "scripts/check-scene-join.mjs",
  shots: "test-media/ผลเทส/encode-คืนนี้/ภาพ-2.5",
  scenes: allScenes,
  cases: joinCases,
});
