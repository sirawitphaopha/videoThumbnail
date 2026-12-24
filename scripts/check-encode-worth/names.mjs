// ตัวหาของหน้าต่างหาเรื่องที่คุ้ม ชื่อ data-* ตามข้อตกลง 4.3 กับที่จดเพิ่มไว้ต้นไฟล์ 4.3-ตัวตรวจ.md · หน้าจอเปลี่ยนชื่อ แก้ที่นี่ที่เดียว
const one = (name) => `[data-worth-${name}]`;
export const ROOM = "[data-worth]";
/** ทั้งหน้าต่างรวมหัวกับแถบปุ่มล่าง */
export const DLG = `.dlg:has(${ROOM})`;
export const WORTH = {
  open: one("open"),
  state: (state) => `${ROOM}[data-state="${state}"]`,
  lib: (adult) => `[data-worth-lib="${adult ? "adult" : "normal"}"]`,
  row: (movie) => (movie === undefined ? one("row") : `[data-worth-row="${movie}"]`),
  in: (movie, name) => `[data-worth-row="${movie}"] ${one(name)}`,
  sum: one("sum"),
  add: one("add"),
  skipped: one("skipped"),
  skip: (why) => (why === undefined ? one("skip") : `[data-worth-skip="${why}"]`),
  none: one("none"),
  fail: one("fail"),
  close: one("close"),
};
/** คำที่ต้องมีในเหตุผลที่ข้าม */
export const SKIPS = {
  modern: /H\.265|AV1/,
  small: /เล็ก|คืนน้อย|ไม่ได้คืน/,
  bad: /เสีย|อ่านไม่ได้/,
  made: /แปลง/,
  gone: /หาไฟล์|ไม่เจอ|หาย/,
  unknown: /ไม่ครบ|ไม่รู้/,
};
