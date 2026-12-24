// ตัวหาของชั้น 3.2 ชื่อ data-* ตามข้อตกลง 3.2 หัวข้อ 3 กับที่จดเพิ่มไว้ต้นไฟล์ 3.2-ตัวตรวจ.md · หน้าจอเปลี่ยนชื่อ แก้ที่นี่ที่เดียว
import { UI } from "../check-encode-adv/names.mjs";

const one = (name) => `[data-ex-${name}]`;
export const EX = {
  nav: '[data-nav="settings"]',
  section: "vencoders",
  list: one("list"),
  kind: (codec) => `[data-ex-codec="${codec}"]`,
  /** ตัวที่แนบเป็น id ว่างทุกชนิด จึงต้องหาในกลุ่มของชนิดนั้น */
  row: (id, codec) => `${codec ? `[data-ex-codec="${codec}"] ` : ""}[data-ex="${id}"]`,
  name: one("name"),
  version: one("version"),
  path: one("path"),
  badge: one("kind"),
  adds: one("adds"),
  why: one("why"),
  default: one("default"),
  remove: one("remove"),
  /** มีหน้าต่างถามก่อนเอาออกหรือไม่ก็ได้ */
  removeGo: one("remove-go"),
  open: one("open"),
  retry: one("retry"),
  add: one("add"),
  trying: one("trying"),
  stop: one("stop"),
  /** เหตุผลของการเพิ่มครั้งล่าสุด อยู่นอกแถว */
  failed: `${one("why")}:not([data-ex] *)`,
  failedClose: one("why-close"),
  pick: "[data-adv-exe]",
  /** ปุ่มสลับของค่าหนึ่ง */
  swap: (name) => `${UI.row(name)} [data-adv-switch]`,
  made: "[data-enc-encoder]",
};
/** ชนิดที่เพิ่ม exe ได้ */
export const KINDS = ["x264", "x265", "svt-av1", "aom", "rav1e"];
