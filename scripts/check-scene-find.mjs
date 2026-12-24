// ตัวตรวจหาฉากจากบทพูดกับเล่นตามแท็กกับหน้าจำลอง (แผน encode ชั้น 2.6) ไม่ต้องเปิดโปรแกรมหรือ vite · กดประโยคแล้วภาพต้องอยู่เฟรมที่ประโยคเริ่ม แท็กหนึ่งเล่นครบทุกฉากไม่ซ้ำ
// ใช้: node scripts/check-scene-find.mjs [--only=ชื่อฉาก] · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-2.6
import { runScenes } from "./check-scene/run.mjs";
import { findCases } from "./check-scene-find/red.mjs";
import { allScenes } from "./check-scene-find/scenes.mjs";

await runScenes({
  script: "scripts/check-scene-find.mjs",
  shots: "test-media/ผลเทส/encode-คืนนี้/ภาพ-2.6",
  scenes: allScenes,
  cases: findCases,
});
