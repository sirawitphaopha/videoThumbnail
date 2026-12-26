// ตัวตรวจเมนูท่า และที่ท่าไปโผล่ในคลังภาพ แดชบอร์ด ชั้นผู้ใหญ่ หน้าดูหนัง (BUGS ข้อ 1232) หน้าจำลอง ไม่ต้องเปิดโปรแกรมหรือ vite
// ใช้: node scripts/check-poses.mjs [--only=ชื่อฉาก] · --red ทำหน้าจอพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/แท็กฉาก/ภาพ-ท่า
import { redCases } from "./check-poses/red.mjs";
import { elseScenes } from "./check-poses/scenes-else.mjs";
import { watchScenes } from "./check-poses/scenes-watch.mjs";
import { menuScenes } from "./check-poses/scenes-menu.mjs";
import { runScenes } from "./check-scene/run.mjs";

await runScenes({
  script: "scripts/check-poses.mjs",
  shots: "test-media/ผลเทส/แท็กฉาก/ภาพ-ท่า",
  scenes: [...menuScenes, ...elseScenes, ...watchScenes],
  cases: redCases,
});
