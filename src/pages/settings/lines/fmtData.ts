/* ข้อมูลของหน้าต่างไฟล์ที่จัดบรรทัดแล้ว (BUGS ข้อ 697 726.1 1060.1) สามฝั่ง Rust หน้าจอ และสคริปต์
   มาจาก fmtStatus.json ที่ scripts/fmt-status.mjs เขียนหลัง just fmt-edit-fix กับ just fmt-ui-fix ทุกครั้ง */
import type { Tip } from "../../../lib/codecAdv";
import { tip } from "../../../lib/tips";
import status from "./fmtStatus.json";

/** f ชื่อไฟล์ · n จำนวนบรรทัด · at วันที่จัด ยังไม่จัดเป็น null */
export type FmtRow = { f: string; n: number; at: string | null };
export type SideId = "rust" | "ui" | "scripts";
export type FmtSide = {
  id: SideId;
  name: string;
  rows: FmtRow[];
  done: number;
  dirOf: (f: string) => string;
  dirNames: Record<string, string>;
  tipTitle: string;
  tip: Tip;
};

const ROOT_DIR = "ไฟล์หลัก";
const firstDir = (f: string) => (f.includes("/") ? f.slice(0, f.indexOf("/")) : ROOT_DIR);
/** หน้าแต่ละหน้าแยกเป็นโฟลเดอร์ของตัวเอง pages/shelf/ShelfGrid.tsx อยู่ pages/shelf */
const uiDir = (f: string) => /^pages\/[^/]+(?=\/)/.exec(f)?.[0] ?? firstDir(f);
/** ตัวตรวจ check-*.mjs อยู่นอกโฟลเดอร์ ส่วนที่แบ่งอยู่ในโฟลเดอร์ชื่อเดียวกัน นับเป็นกลุ่มเดียว · ตัวทดลอง proto-* แยกกลุ่ม */
const scriptDir = (f: string) => /^(check|proto)-/.exec(f)?.[1] ?? /^(hooks|lib|test)\//.exec(f)?.[1] ?? "tools";

const RUST_DIRS = {
  app: "แกนโปรแกรม",
  audio: "เสียง",
  cover: "ปก",
  grab: "แตกเฟรม",
  media: "ข้อมูลไฟล์",
  merge: "รวมไฟล์",
  ocr: "อ่านซับภาพ",
  subtitle: "ซับ",
  video: "ดูหนัง",
  [ROOT_DIR]: "เปิดโปรแกรม",
};
const UI_DIRS = {
  components: "ชิ้นส่วนกลาง",
  lib: "ตัวคำนวณกลาง",
  styles: "CSS หน้าตา",
  browser: "แถบหน้าต่างเว็บ",
  mockups: "มอคอัป",
  "pages/av": "เสียงและซับ",
  "pages/bitrate": "บิตเรต",
  "pages/check": "ตรวจไฟล์",
  "pages/dev": "ทดสอบ",
  "pages/firstrun": "เปิดครั้งแรก",
  "pages/framegrab": "เฟรม",
  "pages/gallery": "คลังภาพ",
  "pages/graph": "กราฟเสียง",
  "pages/link": "จับคู่ปก",
  "pages/mediainfo": "MediaInfo",
  "pages/ocr": "OCR",
  "pages/poster": "ใส่โปสเตอร์",
  "pages/settings": "ตั้งค่า",
  "pages/shelf": "ชั้นหนัง",
  "pages/subtitle": "ซับไตเติล",
  "pages/watch": "ดูหนัง",
  [ROOT_DIR]: "เปิดหน้าจอ",
};
const SCRIPT_DIRS = {
  check: "ตัวตรวจ",
  lib: "ของใช้ร่วม",
  test: "คำสั่งเทส",
  hooks: "ตัวบังคับ",
  proto: "ตัวทดลองดึงข้อมูล",
  tools: "เครื่องมืออื่น",
};

const side = (s: Omit<FmtSide, "done">): FmtSide => ({ ...s, done: s.rows.filter((r) => r.at).length });
export const FMT_SIDES: Record<SideId, FmtSide> = {
  rust: side({
    id: "rust",
    name: "Rust",
    rows: status.rust,
    dirOf: firstDir,
    dirNames: RUST_DIRS,
    tipTitle: "จัดบรรทัดฝั่ง Rust",
    tip: tip("fmtData.RUST_TIP"),
  }),
  ui: side({
    id: "ui",
    name: "TypeScript กับ CSS",
    rows: status.ui,
    dirOf: uiDir,
    dirNames: UI_DIRS,
    tipTitle: "จัดบรรทัดฝั่งหน้าจอ",
    tip: tip("fmtData.UI_TIP"),
  }),
  scripts: side({
    id: "scripts",
    name: "สคริปต์",
    rows: status.scripts,
    dirOf: scriptDir,
    dirNames: SCRIPT_DIRS,
    tipTitle: "จัดบรรทัดฝั่งสคริปต์",
    tip: tip("fmtData.SCRIPT_TIP"),
  }),
};
/** จำนวนไฟล์ที่จัดแล้วทุกฝั่ง ขึ้นบนปุ่มเปิดหน้าต่าง */
export const fmtDone = Object.values(FMT_SIDES).reduce((n, s) => n + s.done, 0);
