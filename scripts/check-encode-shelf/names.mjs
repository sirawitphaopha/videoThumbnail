// ชื่อ data-* ของชั้นไฟล์ที่แปลง ตามข้อตกลง 1.5 หัวข้อ 3 (BUGS ข้อ 1105) · หน้าจอเปลี่ยนชื่อ แก้ที่นี่ที่เดียว
export const ES = {
  page: (adult = false) => `[data-encshelf="${adult ? "adult" : "normal"}"]`,
  card: (id) => (id ? `[data-es-card="${id}"]` : "[data-es-card]"),
  /** loading failed broken empty none list */
  state: (name, adult = false) => `${ES.page(adult)}[data-state="${name}"]`,
  total: "[data-es-total]",
  saved: "[data-es-saved]",
  found: "[data-es-found]",
  /** ปุ่มในหน้าที่กรองแล้วไม่เหลือ ล้างคำค้นหรือดูทั้งหมด */
  widen: "[data-es-clear]",
  /** หัวคอลัมน์ของตาราง */
  head: (name) => `[data-es-list] .c-${name} button`,
  view: (name) => `[data-es-view="${name}"]`,
  orient: (name) => `[data-es-orient="${name}"]`,
  size: "[data-es-size]",
  list: "[data-es-list]",
  search: "[data-es-search]",
  sort: "[data-es-sort]",
  filter: "[data-es-filter]",
  detail: "[data-es-detail]",
  ready: "[data-es-detail][data-ready]",
  close: "[data-es-detail] [data-es-close]",
  retry: "[data-es-detail] [data-es-morefail] button",
  changed: (name) => `[data-es-detail] [data-es-changed="${name}"]`,
  row: (field) => `[data-es-detail] [data-es-row${field ? `="${field}"` : ""}]`,
  cmd: "[data-es-detail] [data-es-cmd]",
  /** ใบตรวจเทียบต้นฉบับ แถวของรายการนี้ */
  proof: (key) => `[data-es-detail] [data-es-proof-row${key ? `="${key}"` : ""}]`,
  copy: "[data-es-detail] [data-es-copy]",
  act: (name) => `[data-es-act="${name}"]`,
  /** ตัวดูรูปเต็มจอ */
  viewer: 'body > div[style*="--z-viewer"]',
  /** เมนูคลิกขวากลางของโปรแกรม */
  menu: "[data-ctxmenu]",
  /** หน้าต่างถามก่อน trash หรือ forget กับปุ่มทำต่อและปุ่มเลิก */
  ask: (kind) => `[data-enc-dlg="es-${kind}"]`,
  go: (kind) => `[data-es-${kind}-go]`,
  stay: "[data-es-stay]",
  item: (name) => `[data-ctxmenu] [data-mm="${name}"]`,
};
/** ปุ่มที่ต้องมีทั้งในแผงและเมนูคลิกขวา */
export const ACTS = ["play", "folder", "shelf", "use", "again", "bitrate", "info", "forget", "trash"];
/** ปุ่มที่ต้องใช้ไฟล์ที่แปลง ไฟล์ไม่อยู่แล้วกดไม่ได้ */
export const NEEDS_FILE = ["play", "folder", "shelf", "bitrate", "info", "trash"];
/** สัดส่วนช่องปกที่ยอมให้มี ตรงกับ src/lib/coverRatio.ts */
export const SLOTS = { normal: [2 / 3, 16 / 9], adult: [0.705, 800 / 538] };
/** แถวปกขนาดเต็มที่เก็บไว้ ในหน้าตั้งค่า (FullCovers.tsx) */
export const COVERS = {
  row: "[data-fullcover]",
  stat: "[data-fullcover-stat]",
  trouble: "[data-fullcover-trouble]",
  folder: "[data-fullcover-open]",
  unused: "[data-fullcover-unused]",
  all: "[data-fullcover-all]",
  go: "[data-fullcover-go]",
};
