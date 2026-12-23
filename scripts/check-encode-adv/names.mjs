// ตัวหาของหน้าต่างตั้งค่าละเอียด ชื่อ data-* ตามข้อตกลง 1.4 หัวข้อ 4 กับที่ผู้ช่วยหน้าจอจดไว้ (BUGS ข้อ 1075) · หน้าจอเปลี่ยนชื่อ แก้ที่นี่ที่เดียว
export const WIN = "[data-encadv]";
/** ทั้งหน้าต่างรวมหัวกับแถบปุ่มล่าง */
export const DLG = ".dlg:has([data-encadv])";
export const TABS = ["main", "frame", "rate", "analysis", "misc"];
export const TAB_NAME = {
  main: "Main",
  frame: "Frame-Type",
  rate: "Rate Control",
  analysis: "Analysis",
  misc: "Misc",
};
const one = (name) => `[data-adv-${name}]`;
export const UI = {
  open: "[data-enc-adv]",
  openPreset: "[data-enc-adv-preset]",
  list: one("list"),
  codec: one("codec"),
  gpu: one("gpu"),
  search: `${one("search")} input`,
  find: one("find"),
  step: (n) => `[data-adv-find-step="${n}"]`,
  only: one("only"),
  full: `${one("full")} [role=switch]`,
  tab: (id) => `[data-adv-tab="${id}"]`,
  row: (name) => `[data-adv-f="${name}"]`,
  own: (name) => `[data-adv-own="${name}"]`,
  cmd: one("cmd"),
  run: one("run"),
  chip: (field) => `[data-adv-chip="${field}"]`,
  copy: one("copy"),
  paste: one("paste"),
  from: one("from"),
  extra: `input[data-adv-extra], ${one("extra")} input`,
  resetAll: one("reset-all"),
  save: one("save"),
  cancel: one("cancel"),
  ok: one("ok"),
  stuck: one("stuck"),
  zones: one("zones"),
  zone: one("zone"),
  zoneAdd: one("zone-add"),
  matrix: '[data-enc-dlg="adv-matrix"]',
  matrixOk: one("matrix-ok"),
  fill: (kind) => `[data-adv-fill="${kind}"]`,
  pasteDlg: '[data-enc-dlg="adv-paste"]',
  text: one("text"),
  taken: one("taken"),
  left: one("left"),
  pasteOk: one("paste-ok"),
  leave: '[data-enc-dlg="adv-leave"]',
  leaveGo: one("leave-go"),
  leaveStay: one("leave-stay"),
  saveDlg: '[data-enc-dlg="save"]',
};
/** ข้างในแถว */
export const IN = {
  box: "[data-adv-in]",
  part: (name) => `[data-adv-part="${name}"]`,
  many: (value) => `[data-adv-many="${value}"]`,
  word: (value) => `[data-adv-word="${value}"]`,
  grid: "[data-adv-grid]",
  reset: "[data-adv-reset]",
  unset: "[data-adv-unset]",
  why: "[data-adv-why]",
  default: "[data-adv-default]",
};
