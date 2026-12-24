/* ข้อมูลของหัวข้อบรรทัดโค้ดในหน้าตั้งค่า (BUGS ข้อ 160 · docs/PLAN-2026-11-27-นับบรรทัด.md)
   ตัวเลขมาจาก scripts/line-stats.mjs ที่ npm run dev กับ npm run build สั่งนับก่อนทุกครั้ง ผลอยู่ src/generated/lineStats.json (ไม่ขึ้น git)
   โหมดพัฒนานับใหม่เองตอนแก้ไฟล์หรือ commit (scripts/lib/live-line-stats.mjs · BUGS ข้อ 165) ไฟล์นี้ได้ค่าใหม่ทาง HMR ไม่ต้องโหลดหน้า
   ไฟล์ยังไม่มี (โคลนใหม่ยังไม่ได้สั่งนับ) import.meta.glob คืนว่าง หน้าขึ้นวิธีสั่งนับแทน ไม่พัง */

/** [โค้ดจริง, คอมเมนต์, บรรทัดว่าง, จำนวนไฟล์] */
export type Cnt = [number, number, number, number];
export type GroupId =
  "ui" | "style" | "rust" | "data" | "test" | "check" | "tool" | "care" | "gen" | "media" | "trial" | "mock" | "doc";
/** live อยู่ในโปรแกรมที่ติดตั้ง · code เป็นโค้ดที่เครื่องทำตาม · ตัวโปรแกรมจริงคือกลุ่มที่เป็นทั้งสองอย่าง (BUGS ข้อ 1179) */
export type Group = { id: GroupId; name: string; live: boolean; code: boolean };
/** ยอดไฟล์ของชนิดหนึ่งที่เปลี่ยนจากจุดก่อน [ลำดับใน cls, ไฟล์, ไบต์, บรรทัด] (BUGS ข้อ 1178) */
export type FileDelta = [number, number, number, number];
/** หนึ่ง commit · vm 1 คือ commit ที่ขยับเลขรุ่น */
export type Point = {
  h: string;
  d: string;
  s: string;
  v: string | null;
  vm: 0 | 1;
  n: Partial<Record<GroupId, Cnt>>;
  f?: FileDelta[];
};
/** cls ชนิดของไฟล์ หน้าที่|นามสกุล|อยู่ในโปรแกรมไหม · long ไฟล์โค้ดที่ยาวที่สุดของแต่ละชนิด */
export type LineStats = {
  ok: boolean;
  why?: string;
  generated?: string;
  groups: Group[];
  points: Point[];
  now?: { d: string; v: string | null; n: Partial<Record<GroupId, Cnt>>; f?: FileDelta[] };
  cls?: string[];
  long?: [number, [number, string][]][];
};

const files = import.meta.glob<LineStats>("../../../generated/lineStats.json", { eager: true, import: "default" });
export const STATS: LineStats | null = Object.values(files)[0] ?? null;

/** สีของแต่ละกลุ่ม ชุดสีแปดสีที่ผ่านตัวตรวจสีของสกิลกราฟ (แยกได้ทั้งตาปกติและตาบอดสี) เรียงตามลำดับกลุ่มตายตัว
    ข้อความในโปรแกรมไม่ใช่โค้ด ใช้สีเทากลาง ไม่สร้างสีที่เก้าเอง · สีเขียนในโค้ด ไม่อยู่ไฟล์สไตล์ ตัวแปลงโทนจะได้ไม่เปลี่ยนสี
    สคริปต์ห้ากลุ่มเป็นตระกูลเขียวไล่เข้มไปอ่อน มองแล้วรู้ว่าเป็นพวกเดียวกัน (BUGS ข้อ 1179)
    พื้นมืด (โทนกลางคืน) ใช้ชุดที่ปรับความสว่างให้พื้นมืด */
const LIGHT: Record<GroupId, string> = {
  ui: "#257de0",
  style: "#f47230",
  rust: "#00b894",
  data: "#9a9a9a",
  test: "#f2a600",
  check: "#ee7fac",
  tool: "#00540e",
  care: "#0a7f1f",
  gen: "#3da24a",
  media: "#7cc47f",
  trial: "#b5deb4",
  mock: "#6a4ce2",
  doc: "#ec4647",
};
const DARK: Record<GroupId, string> = {
  ui: "#338ced",
  style: "#e76624",
  rust: "#00a888",
  data: "#8c8c8c",
  test: "#d28e05",
  check: "#e24d8b",
  tool: "#0a7a1c",
  care: "#12a02b",
  gen: "#4fc05c",
  media: "#8bd68f",
  trial: "#c6ecc5",
  mock: "#9887ef",
  doc: "#eb6263",
};
/** ชนิดบรรทัด โค้ดจริง คอมเมนต์ บรรทัดว่าง */
const KIND_LIGHT = ["#257de0", "#f2a600", "#b5b5b5"],
  KIND_DARK = ["#338ced", "#d28e05", "#6e6e6e"];

/** พื้นของหน้าเป็นสีมืดไหม ดูจากสีพื้นของหน้าต่างที่โทนตั้งไว้ */
export function darkBg(): boolean {
  const c = getComputedStyle(document.documentElement).getPropertyValue("--win").trim();
  const m = /^#?([0-9a-f]{6})$/i.exec(c);
  if (!m) return false;
  const n = parseInt(m[1], 16),
    r = n >> 16,
    g = (n >> 8) & 255,
    b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 110;
}
export const groupColor = (id: GroupId, dark: boolean) => (dark ? DARK : LIGHT)[id];
export const kindColor = (k: 0 | 1 | 2, dark: boolean) => (dark ? KIND_DARK : KIND_LIGHT)[k];
/** คำทับศัพท์ใช้ภาษาอังกฤษ (BUGS ข้อ 217 พี่กันสั่ง "อันไหนภาษษอังกิดได้ เอาอังกิด") */
export const KIND_NAMES = ["Code", "Comment", "บรรทัดว่าง"] as const;
/** 0.10.1-3 เก็บแบบ semver แสดงเป็น 0.10.1.3 แบบเดียวกับป้ายรุ่นใต้เมนู (Sidebar.tsx shownVersion) */
export const shownVer = (v: string | null) => (v ? v.replace("-", ".") : "");
