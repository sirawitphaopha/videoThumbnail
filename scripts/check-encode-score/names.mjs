// ตัวหาของวิธีตั้งคะแนน ชื่อ data-* ตามข้อตกลง 4.3 กับที่จดเพิ่มไว้ต้นไฟล์ 4.3-ตัวตรวจ.md · หน้าจอเปลี่ยนชื่อ แก้ที่นี่ที่เดียว
const one = (name) => `[data-enc-${name}]`;
export const QUALITY = "[data-enc-quality]";
export const AIM = {
  /** วิธีคุมคุณภาพ crf หรือ score */
  by: (way) => `[data-enc-by="${way}"]`,
  box: one("score"),
  /** NumBox ใส่ชื่อไว้ที่ช่องกรอกเอง */
  value: `input${one("score-in")}, ${one("score-in")} input`,
  crf: `input${one("crf-in")}, ${one("crf-in")} input`,
  kind: (kind) => `[data-enc-score-kind="${kind}"]`,
  word: one("score-word"),
  go: one("findcrf"),
  stop: one("findcrf-stop"),
  result: one("aim"),
  state: (state) => `[data-enc-aim][data-state="${state}"]`,
  round: (n) => (n === undefined ? one("aim-round") : `[data-enc-aim-round="${n}"]`),
  got: one("aim-got"),
  foundCrf: one("aim-crf"),
  size: one("aim-size"),
  time: one("aim-time"),
  why: one("aim-why"),
  use: one("aim-use"),
  /** crf กับคะแนนของเรื่องที่เสร็จ ในแถวคิวกับในรายละเอียดไฟล์ที่แปลง */
  done: (id) => `[data-enc-row="${id}"] ${one("aimed")}`,
  made: "[data-es-detail] [data-es-aimed]",
};
/** ชื่อแบบวัดที่ต้องอยู่ข้างเลขทุกจุด */
export const KIND = { ssimulacra2: "SSIMULACRA2", vmaf: "VMAF" };
export const KINDS = Object.keys(KIND);
export const FIRST = { ssimulacra2: 85, vmaf: 95 };
/** ความหมายของเลขที่ตั้ง ตั้งแต่เลขนี้ขึ้นไป มากไปน้อย */
export const WORDS = {
  ssimulacra2: [
    [90, "ตาแทบแยกไม่ออก"],
    [85, "ดีมาก"],
    [70, "ดี"],
    [0, "เห็นความต่าง"],
  ],
  vmaf: [
    [95, "ตาแทบแยกไม่ออก"],
    [90, "ดีมาก"],
    [80, "ดี"],
    [0, "เห็นความต่าง"],
  ],
};
export const wordOf = (kind, value) => WORDS[kind].find(([from]) => value >= from)[1];
