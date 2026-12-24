// ตัวหาของห้องลองค่ากับคะแนนภาพ ชื่อ data-* ตามข้อตกลง 4.2 กับที่จดเพิ่มไว้ต้นไฟล์ 4.2-ตัวตรวจ.md · หน้าจอเปลี่ยนชื่อ แก้ที่นี่ที่เดียว
const one = (name) => `[data-lab-${name}]`;
export const ROOM = "[data-lab]";
/** ทั้งหน้าต่างรวมหัวกับแถบปุ่มล่าง */
export const DLG = `.dlg:has(${ROOM})`;
export const LAB = {
  /** ปุ่มเปิดห้องของค่าหนึ่ง within คือที่ที่ปุ่มอยู่ */
  open: (field, within = "") => `${within} [data-lab-open="${field}"]`.trim(),
  quality: "[data-enc-quality]",
  state: (state) => `${ROOM}[data-state="${state}"]`,
  field: one("field"),
  values: one("values"),
  scene: (why) => (why ? `[data-lab-scene="${why}"]` : one("scene")),
  /** ปุ่มเปลี่ยนเป็นฉากที่จำไว้ ข้างในฉากนั้น */
  swap: (why) => `[data-lab-scene="${why}"] ${one("swap")}`,
  kind: (kind) => `[data-lab-kind="${kind}"]`,
  row: (value) => (value === undefined ? one("row") : `[data-lab-row="${value}"]`),
  in: (value, name) => `[data-lab-row="${value}"] ${one(name)}`,
  shot: (value, scene) => `[data-lab-row="${value}"] [data-lab-shot="${scene}"]`,
  score: (value, kind) => `[data-lab-row="${value}"] [data-lab-score="${kind}"]`,
  near: one("near"),
  step: one("step"),
  /** เหตุที่ทั้งงานเริ่มไม่ได้ อยู่นอกแถว */
  failed: `${one("why")}:not([data-lab-row] *)`,
  go: one("go"),
  stop: one("stop"),
  close: one("close"),
};
export const SCORE = {
  go: "[data-score-go]",
  stop: "[data-score-stop]",
  kind: (kind) => `[data-score-kind="${kind}"]`,
  graph: (kind) => (kind ? `[data-score-graph="${kind}"]` : "[data-score-graph]"),
  worst: (n) => (n === undefined ? "[data-score-worst]" : `[data-score-worst="${n}"]`),
};
/** ชื่อแบบวัดที่ต้องอยู่ข้างเลขทุกจุด */
export const KIND = { ssimulacra2: "SSIMULACRA2", vmaf: "VMAF", xpsnr: "XPSNR", butteraugli: "Butteraugli" };
export const KINDS = Object.keys(KIND);
