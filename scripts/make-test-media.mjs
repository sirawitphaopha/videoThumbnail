// สร้างไฟล์หนังและรูปทดสอบของโปรแกรมชั้นหนังด้วย ffmpeg
// ใช้: node scripts/make-test-media.mjs                 ครบทุกชุด
//      node scripts/make-test-media.mjs --only=encode   เฉพาะชุดของระบบ encode มีแล้วข้าม ใส่ --force สร้างใหม่
//      node scripts/make-test-media.mjs --only=compare  เฉพาะสามไฟล์ของหน้าเทียบเฟรม ทำจากไฟล์เทส 1 นาทีของชุด encode
//      node scripts/make-test-media.mjs --only=join     เฉพาะหกไฟล์ของการตัดและรวมฉาก ทำจากไฟล์เทส 1 นาทีของชุด encode
//      node scripts/make-test-media.mjs --only=dynamic  เฉพาะสี่ไฟล์ Dolby Vision กับ HDR10+ ใช้เทส Rust สร้าง ต้องคอมไพล์ก่อน
//      node scripts/make-test-media.mjs --only=tagging  เฉพาะสองไฟล์ของหน้าติดแท็กฉาก
//      node scripts/make-test-media.mjs --only=world    เฉพาะเก้าไฟล์แบบที่เจอในโลกจริง ทำจากไฟล์เทส 1 นาทีของชุด encode
// ผลอยู่ที่ test-media/สร้าง (ไม่ขึ้น git) รายชื่อไฟล์อยู่ docs/TEST-MEDIA-BLUEPRINT.md
// เรียก ffmpeg ด้วยรายการอาร์กิวเมนต์ตรง ๆ ไม่ผ่านเชลล์ กันเครื่องหมาย \ กับเครื่องหมายคำพูดเพี้ยน
// 🔴 สคริปต์นี้ใช้ -y (เขียนทับไม่ถาม) ได้เพราะเป็นไฟล์ทดสอบที่สร้างใหม่ได้ · ในโปรแกรมห้ามใช้ -y ต้องใช้ -n (TECH-REVIEW ข้อ 3)
// แบ่งเป็นส่วนในโฟลเดอร์ make-test-media/ (BUGS ข้อ 936) part-1 ถึง part-4 คือชุดเดิม · encode คือชุดของระบบ encode (BUGS ข้อ 1068) · compare คือชุดของหน้าเทียบเฟรม · join คือชุดของการตัดและรวมฉาก · dynamic คือชุด Dolby Vision กับ HDR10+
// นำเข้าส่วนไหนส่วนนั้นเริ่มสร้างทันที จึงนำเข้าเฉพาะชุดที่เลือก
const only = process.argv.find((a) => a.startsWith("--only="))?.slice("--only=".length);
const SETS = ["encode", "compare", "join", "dynamic", "tagging", "world"];
if (only && !SETS.includes(only)) {
  console.log(`ไม่รู้จักชุด ${only} เลือกได้ ${SETS.join(" ")}`);
  process.exit(2);
}
if (!only) await import("./make-test-media/part-4.mjs");
for (const set of SETS) if (!only || only === set) await import(`./make-test-media/${set}.mjs`);
console.log(process.exitCode ? "\nมีไฟล์ที่สร้างไม่สำเร็จ" : "\nสร้างครบทุกไฟล์");
