// ตัวหาของ Dolby Vision กับ HDR10+ บนหน้าจอ (แผน encode ชั้น 5.2) · หน้าจอเปลี่ยนชื่อ แก้ที่นี่ที่เดียว
export const DYN = {
  /** ป้ายในแถวคิว kind dv หรือ plus */
  hint: (id, kind) => `[data-enc-row="${id}"] [data-enc-hint="${kind}"]`,
  anyHint: '[data-enc-hint="dv"], [data-enc-hint="plus"]',
  /** แถว HDR ในแผงขวา */
  hdr: "[data-enc-hdr]",
  say: "[data-dyn-say]",
  line: (fate) => `[data-dyn-line${fate ? `="${fate}"` : ""}]`,
  bits: '[data-enc-out="bits"] [data-enc-new]',
};
export const LIGHT = {
  card: "[data-light]",
  go: "[data-light-go]",
  stop: "[data-light-stop]",
  step: "[data-light-step]",
  why: "[data-light-why]",
  graph: "[data-dv-graph]",
  area: ".light-area",
  kind: (kind) => `[data-light-kind="${kind}"]`,
  line: (name) => `[data-light-line="${name}"]`,
  sum: "[data-light-sum]",
  peak: "[data-light-peak]",
  seen: "[data-light-seen]",
  tick: ".light-tick i",
};
