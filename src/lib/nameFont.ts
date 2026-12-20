/* ฟอนต์ของชื่อโปรแกรม Medikammer บนแถบชื่อ เมนูซ้าย และหน้าอธิบายชื่อ
   พี่กันเลือกจากหน้าเทียบแปดแบบ 7 ธ.ค. 2569 "1 4 5 เราชอบนะ แต่เอา 1 ก่อน ส่วน 4 5 ใส่หน้าตั้งค่า" (BUGS ข้อ 301 · docs/mockups/font-name.html)
   ฟอนต์แนบในโปรแกรมผ่าน @fontsource ทุกตัวสัญญา SIL OFL ไม่ต้องต่อเน็ต · ตัวหนังสือไทยทั้งโปรแกรมยังเป็น Sarabun
   ค่าที่เลือกจำในเครื่อง (ms.nameFont) แล้วตั้งเป็นตัวแปร CSS ที่ราก --name-font --name-weight --name-var */
import { useSyncExternalStore } from "react";

export type NameFontId = "fraunces" | "gloock" | "dmserif" | "roboto" | "sarabun";
export const NAME_FONTS: {
  id: NameFontId;
  label: string;
  note: string;
  family: string;
  weight: number;
  vars: string;
}[] = [
  {
    id: "fraunces",
    label: "Fraunces",
    note: "เซริฟหัวมน มั่นคง ปลายมนอ่อนโยน",
    family: "'Fraunces Variable', Georgia, serif",
    weight: 600,
    vars: "'SOFT' 100, 'WONK' 1",
  },
  {
    id: "gloock",
    label: "Gloock",
    note: "เซริฟหนาคอนทราสต์สูง แข็งแรงที่สุด",
    family: "Gloock, Georgia, serif",
    weight: 400,
    vars: "normal",
  },
  {
    id: "dmserif",
    label: "DM Serif Display",
    note: "เซริฟหัวเรื่อง คลาสสิก อ่อนโยน",
    family: "'DM Serif Display', Georgia, serif",
    weight: 400,
    vars: "normal",
  },
  // สองตัวนี้เป็นฟอนต์ไม่มีเชิง Sarabun คือฟอนต์ของทั้งโปรแกรม (BUGS ข้อ 862.3)
  {
    id: "roboto",
    label: "Roboto",
    note: "ไม่มีเชิง เรียบ อ่านง่าย",
    family: "Roboto, sans-serif",
    weight: 600,
    vars: "normal",
  },
  {
    id: "sarabun",
    label: "Sarabun",
    note: "ไม่มีเชิง ฟอนต์เดียวกับตัวหนังสือทั้งโปรแกรม",
    family: "Sarabun, sans-serif",
    weight: 700,
    vars: "normal",
  },
];
export const DEFAULT_NAME_FONT: NameFontId = "fraunces";
const KEY = "ms.nameFont";

const listeners = new Set<() => void>();
export function getNameFont(): NameFontId {
  const v = localStorage.getItem(KEY);
  return NAME_FONTS.some((f) => f.id === v) ? (v as NameFontId) : DEFAULT_NAME_FONT;
}
/** ตั้งตัวแปร CSS ที่ราก ทุกที่ที่ใช้ชื่อโปรแกรมอ่านตัวแปรนี้ */
export function applyNameFont(id: NameFontId = getNameFont()) {
  const f = NAME_FONTS.find((x) => x.id === id) ?? NAME_FONTS[0];
  const s = document.documentElement.style;
  s.setProperty("--name-font", f.family);
  s.setProperty("--name-weight", String(f.weight));
  s.setProperty("--name-var", f.vars);
  document.documentElement.dataset.nameFont = f.id;
}
export function setNameFont(id: NameFontId) {
  localStorage.setItem(KEY, id);
  applyNameFont(id);
  listeners.forEach((l) => l());
}
export function useNameFont(): NameFontId {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, getNameFont);
}
