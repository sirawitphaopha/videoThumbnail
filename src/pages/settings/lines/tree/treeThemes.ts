/* ธีมของหน้าผังไฟล์ (BUGS ข้อ 1181 · docs/wiki/ผังไฟล์.md) สีเขียนในโค้ดไม่อยู่ไฟล์สไตล์ ตัวแปลงโทนจะได้ไม่เปลี่ยนสี
   แบบตามโปรแกรมใช้ตัวแปรสีของโทนที่เลือก แบบอื่นเป็นสีของโปรแกรมต้นทาง ไม่ตามโทน
   ไฟล์นี้เก็บแบบของธีมหนึ่งธีมกับรายการรวม ตัวธีมอยู่ themes/ แยกตามหมวด */
import { BASICS } from "./themes/basics";
import { EDITORS } from "./themes/editors";
import { WINDOWS } from "./themes/windows";
import type { TreeFontId } from "./treeFonts";

/** ชนิดไฟล์ที่ธีมแยกสีให้ */
export type Slot = "tsx" | "css" | "rs" | "ts" | "script" | "data" | "doc" | "img";
export type Theme = {
  id: string;
  name: string;
  group: "ของโปรแกรมนี้" | "Markdown และเว็บ" | "Terminal" | "ตัวเขียนโค้ด" | "หน้าต่างไฟล์" | "เรโทร";
  about: string;
  /** กิ่ง · line เส้นโค้งมีข้อต่อ · text ตัวอักษรวาดเส้น · dot เส้นประแบบ Windows · guide เส้นตั้งบอกระดับ · none ไม่มีเส้น */
  guide: "line" | "text" | "dot" | "guide" | "none";
  /** เครื่องหมายพับ · none กดที่ชื่อโฟลเดอร์เอา */
  fold: "chevron" | "box" | "none";
  icon: "line" | "solid" | "none";
  font: TreeFontId;
  /** หัวกับท้ายของกรอบ */
  bar?: "mac" | "finder" | "cmd" | "win" | "xp" | "github" | "explorer" | "project" | "commander";
  foot?: "vim" | "keys";
  lineNo?: "abs" | "rel";
  /** ชื่อโฟลเดอร์มี / ต่อท้าย */ slash?: boolean;
  /** คำอธิบายขึ้นต้นด้วย # */ hash?: boolean;
  /** กรอบเหลี่ยม */ sharp?: boolean;
  /** แถวสลับพื้น */ stripe?: string;
  glow?: boolean;
  c: {
    bg: string;
    ink: string;
    dir: string;
    dim: string;
    num: string;
    rail: string;
    cur: string;
    curInk?: string;
    folder?: string;
  };
  /** สีไอคอนตามชนิดไฟล์ · ไม่มีไอคอนไม่ต้องใส่ */ files?: Record<Slot, string>;
  /** กิ่งใช้สีพาสเทลตามหน้าที่ของไฟล์ สีเดียวกับกราฟของสองหน้าแรก */ byRole?: boolean;
  /** สีกิ่งตามระดับความลึก วนซ้ำ */ levels?: string[];
};

/** เรียงตามหมวดที่ขึ้นในช่องเลือก */
export const THEMES: Theme[] = [...BASICS, ...EDITORS, ...WINDOWS];

export const themeOf = (id: string): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];
