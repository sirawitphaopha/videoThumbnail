// ตัวหาของการแบ่งท่อนบนหน้าจอ ชื่อ data-* ตามข้อตกลง 5.1 กับที่จดเพิ่มไว้ใน 5.1-หน้าจอ.md · หน้าจอเปลี่ยนชื่อ แก้ที่นี่ที่เดียว
export const SEG = {
  /** หัวข้อความเร็วในแผงขวา */
  sec: "[data-enc-speed]",
  /** วิธีแบ่ง auto on off */
  by: (way) => `[data-enc-seg="${way}"]`,
  say: "[data-seg-say]",
  line: (kind) => `[data-seg-line]${kind ? `[data-kind="${kind}"]` : ""}`,
  grow: "[data-seg-grow]",
  keepNote: "[data-seg-keepnote]",
  hint: (id) => `[data-enc-row="${id}"] [data-enc-hint="seg"]`,
  bar: (id) => `[data-enc-row="${id}"] [data-seg-row]`,
  cell: (id) => `[data-enc-row="${id}"] [data-seg]`,
  count: (id) => `[data-enc-row="${id}"] [data-seg-count]`,
  bad: (id) => `[data-enc-row="${id}"] [data-seg-bad]`,
  resume: (id) => `[data-enc-row="${id}"] [data-seg-resume]`,
  drop: (id) => `[data-enc-row="${id}"] [data-seg-drop]`,
  ask: ".dlg:has([data-enc-dlg=segdrop])",
  dropGo: "[data-seg-drop-go]",
};
export const WAYS = ["auto", "on", "off"];
/** หนังสองชั่วโมงครึ่ง เกินหนึ่งชั่วโมงแบบอัตโนมัติจึงแบ่งให้ */
export const LONG = { bytes: 4.1e9, low: 3.5e9, high: 4.8e9, fps: 24, seconds: 9_000 };
export const SHORT = { ...LONG, seconds: 1_500 };
