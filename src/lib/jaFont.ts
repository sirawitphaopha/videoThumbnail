/* ฟอนต์ของอักษรญี่ปุ่นทั้งโปรแกรม ชื่อนักแสดง ชื่อเรื่อง ค่าย (BUGS ข้อ 1034)
   พี่กันเลือกจากหน้าเทียบ docs/mockups/font-ja-pick.html 22 ธ.ค. 2569 "ชอบ 2 เเต่ก็เอาทั้งหมด เก้บไว้ ให้สามารถกดเปลี่ยนเลือกได้ที่หน้าตั้วค่า"
   ค่าที่เลือกจำในเครื่อง (ms.jaFont) แล้วตั้งเป็นตัวแปร CSS --font-ja ที่ราก ซึ่งอยู่ในรายชื่อฟอนต์กลาง --font กับ --mono
   ตัวฟอนต์กับช่วงอักษรที่คุมอยู่ src/styles/app/fonts-ja.css · อักษรไทยกับโรมันไม่เปลี่ยน */
import { useSyncExternalStore } from "react";

export type JaFontId = "yugothic" | "zenkaku" | "shippori" | "plex" | "zenold";
export const JA_FONTS: [
  { id: JaFontId; label: string; note: string; face: string },
  ...{ id: JaFontId; label: string; note: string; face: string }[],
] = [
  { id: "yugothic", label: "Yu Gothic", note: "โปร่ง เรียบ มากับ Windows", face: "JA Yu Gothic" },
  { id: "zenkaku", label: "Zen Kaku Gothic New", note: "ไม่มีเชิง เส้นสะอาด โค้งนุ่ม", face: "JA Zen Kaku" },
  { id: "plex", label: "IBM Plex Sans JP", note: "ไม่มีเชิง คมชัด เส้นหนากว่า", face: "JA Plex" },
  { id: "shippori", label: "Shippori Mincho", note: "มีเชิงแบบหนังสือเล่ม หรูที่สุด", face: "JA Shippori" },
  { id: "zenold", label: "Zen Old Mincho", note: "มีเชิง หัวเส้นเรียบ ดูเป็นทางการ", face: "JA Zen Old" },
];
export const DEFAULT_JA_FONT: JaFontId = "yugothic";
const KEY = "ms.jaFont";
const BASE = JA_FONTS[0].face;

/** รายชื่อฟอนต์ของแบบนั้น อักษรที่ฟอนต์ไม่มีใช้ Yu Gothic แทน */
export const jaFamily = (face: string) => (face === BASE ? `"${BASE}"` : `"${face}", "${BASE}"`);

const listeners = new Set<() => void>();
export function getJaFont(): JaFontId {
  const v = localStorage.getItem(KEY);
  return JA_FONTS.some((f) => f.id === v) ? (v as JaFontId) : DEFAULT_JA_FONT;
}
const faceOf = (id: JaFontId) => (JA_FONTS.find((f) => f.id === id) ?? JA_FONTS[0]).face;

/** โหลดครบทุกน้ำหนักที่ใช้ กราฟที่วาดเป็นภาพไม่รอฟอนต์เอง */
const loadFace = (face: string) =>
  Promise.allSettled([400, 500, 700].map((w) => document.fonts.load(`${w} 16px "${face}"`, "あ")));

/** ตั้งตัวแปรที่ราก เรียกตอนเปิดหน้าต่าง และทุกครั้งที่เปลี่ยน */
export function applyJaFont() {
  const id = getJaFont();
  document.documentElement.style.setProperty("--font-ja", jaFamily(faceOf(id)));
  document.documentElement.dataset.jaFont = id;
  void loadFace(faceOf(id));
}
export function setJaFont(id: JaFontId) {
  localStorage.setItem(KEY, id);
  // ฟอนต์พร้อมก่อนค่อยสลับ ข้อความไม่กะพริบ
  void loadFace(faceOf(id)).then(() => {
    applyJaFont();
    listeners.forEach((l) => l());
  });
}
// หน้าต่างเว็บใช้ค่าร่วมกับหน้าหลัก เปลี่ยนที่หน้าหลักแล้วตามทันที
window.addEventListener("storage", (e) => {
  if (e.key !== KEY) return;
  applyJaFont();
  listeners.forEach((l) => l());
});
export function useJaFont(): JaFontId {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, getJaFont);
}

/** รายชื่อฟอนต์กลางสำหรับวาดลงภาพ (canvas อ่านตัวแปร CSS เองไม่ได้) */
export const canvasFamily = () => getComputedStyle(document.documentElement).getPropertyValue("--font").trim();
