// ตัวหาของหน้าต่างเปิดจากแผ่น (แผน encode ชั้น 5.3) · หน้าจอเปลี่ยนชื่อ แก้ที่นี่ที่เดียว
export const DISC = {
  open: "[data-disc-open]",
  dlg: '[data-enc-dlg="disc"]',
  state: (kind) => `[data-disc-state="${kind}"]`,
  folder: "[data-disc-folder]",
  iso: "[data-disc-iso]",
  title: (id) => `[data-disc-title${id ? `="${id}"` : ""}]`,
  picked: '[data-disc-title][aria-checked="true"]',
  name: "input[data-disc-name]",
  go: "[data-disc-go]",
  stop: "[data-disc-stop]",
  step: "[data-disc-copying]",
  told: "[data-disc-told]",
  bad: "[data-disc-bad]",
  failed: "[data-disc-failed]",
};
