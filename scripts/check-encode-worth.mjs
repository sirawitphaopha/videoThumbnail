// ตัวตรวจหาเรื่องที่คุ้มจะแปลง กับหน้าจำลอง 941 แถว ติ๊กแล้วใส่คิว สองคลัง (แผน encode ชั้น 4.3) ไม่ต้องเปิดโปรแกรม
// ใช้: node scripts/check-encode-worth.mjs [--only=ชื่อฉาก] · --red ทำพังทีละแบบแล้วต้องแดง ไม่แตะไฟล์จริง · ภาพลง test-media/ผลเทส/encode-คืนนี้/ภาพ-4.3 ขึ้นต้นด้วย คุ้ม
//   --stand-in ใช้หน้าตัวแทนอย่างง่ายแทนหน้าจริง (check-encode-worth/stand-in-worth.mjs) ใส่คู่กับ --red ได้ · คลังจริงของโปรแกรมอยู่ check-encode-worth-live.mjs
import { runScenes } from "./check-encode-score/run.mjs";
import { standInAim } from "./check-encode-score/stand-in-aim.mjs";
import { openStandIn } from "./check-encode-score/stand-in.mjs";
import { CASES, redAll } from "./check-encode-worth/red.mjs";
import { WORTH_STYLE, standInWorth } from "./check-encode-worth/stand-in-worth.mjs";

// ตัวพิสูจน์เปิดโปรเซสลูก ตัวแปรแวดล้อมไปถึงลูกเอง · ตั้งก่อนอ่านเครื่องมือของฉาก ที่เก็บภาพขึ้นกับตัวนี้
if (process.argv.includes("--stand-in")) process.env.AIM_STAND_IN = "1";
if (process.argv.includes("--red")) process.exit((await redAll()) ? 1 : 0);

const { BROKEN, SHOTS, openWorth } = await import("./check-encode-worth/kit.mjs"),
  { addScenes } = await import("./check-encode-worth/scenes-add.mjs"),
  { listScenes } = await import("./check-encode-worth/scenes-list.mjs");

await runScenes({
  scenes: [...listScenes, ...addScenes],
  open: { encode: openWorth },
  cases: CASES,
  // ใช้โฟลเดอร์ภาพร่วมกับ check-encode-score ล้างเฉพาะภาพตอนตกของตัวนี้
  shots: BROKEN ? null : SHOTS,
  mark: "คุ้ม-",
  standIn:
    process.env.AIM_STAND_IN === "1"
      ? () => openStandIn({ parts: [standInAim, standInWorth], style: WORTH_STYLE })
      : null,
});
