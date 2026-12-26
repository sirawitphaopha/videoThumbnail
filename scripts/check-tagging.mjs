// ตัวตรวจหน้าติดแท็กฉากกับหน้าจำลอง (BUGS ข้อ 1229) ไม่ต้องเปิดโปรแกรมหรือ vite
// ใช้: node scripts/check-tagging.mjs [--only=ชื่อฉาก] · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/แท็กฉาก/ภาพ-ตรวจ
import { runScenes } from "./check-scene/run.mjs";
import { redCases } from "./check-tagging/red.mjs";
import { aiScenes } from "./check-tagging/scenes-ai.mjs";
import { cutScenes } from "./check-tagging/scenes-cuts.mjs";
import { edgeScenes } from "./check-tagging/scenes-edge.mjs";
import { mapScenes } from "./check-tagging/scenes-map.mjs";
import { poseScenes } from "./check-tagging/scenes-pose.mjs";

await runScenes({
  script: "scripts/check-tagging.mjs",
  shots: "test-media/ผลเทส/แท็กฉาก/ภาพ-ตรวจ",
  scenes: [...mapScenes, ...edgeScenes, ...poseScenes, ...cutScenes, ...aiScenes],
  cases: redCases,
});
