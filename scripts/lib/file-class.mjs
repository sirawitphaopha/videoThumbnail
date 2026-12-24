// จัดชนิดของไฟล์ทุกไฟล์ในโปรเจกต์ ใช้กับหน้าจำนวนไฟล์ในหน้าตั้งค่า (BUGS ข้อ 1178 · docs/wiki/หน้านับจำนวนไฟล์.md)
// ไฟล์ที่นับบรรทัดได้ใช้กลุ่มเดียวกับหน้าบรรทัดโค้ด (groupOf) ไฟล์อื่น เช่น รูปกับไฟล์ข้อมูล เพิ่มอีกสี่กลุ่มที่นี่
// ชื่อ สี และคำอธิบายของแต่ละชนิดอยู่ฝั่งหน้าจอ src/pages/settings/lines/files/fileKinds.ts
import { GROUPS, groupOf, skipped } from "./line-count.mjs";

const IMAGE = /\.(png|jpe?g|webp|gif|svg|ico|icns)$/i;
const RAW = /\.(json|tsv|csv|txt|ass|srt|obj)$/i;
const LIVE = new Set(GROUPS.filter((g) => g.live).map((g) => g.id));

/** ไฟล์ที่ไม่ใช่โค้ดแต่ติดไปกับโปรแกรม เช่น ไอคอน รูปหน้าขอบคุณ สัญญาของเครื่องมือที่แนบ */
const shipped = (p) => /^(src\/(?!mockups\/)|public\/|src-tauri\/(icons|tools|data)\/)/.test(p);

/** หน้าที่ของไฟล์ · ไม่นับคืน null */
export function roleOf(p) {
  if (skipped(p)) return null;
  const g = groupOf(p);
  if (g) return g;
  if (IMAGE.test(p)) return shipped(p) ? "appimg" : "shot";
  return RAW.test(p) ? "raw" : "conf";
}

/** นามสกุลตัวเล็ก · ชื่อที่มีจุดนำหน้าตัวเดียว เช่น .gitignore เป็น dot · ไม่มีนามสกุลเป็น none */
export function extOf(p) {
  const name = p.slice(p.lastIndexOf("/") + 1);
  const i = name.lastIndexOf(".");
  if (i === 0) return "dot";
  return i < 0 ? "none" : name.slice(i + 1).toLowerCase();
}

/** ชนิดของไฟล์ หน้าที่|นามสกุล|ติดไปกับโปรแกรมไหม · ไม่นับคืน null */
export function classOf(p) {
  const role = roleOf(p);
  if (!role) return null;
  const live = groupOf(p) ? LIVE.has(role) : shipped(p);
  return `${role}|${extOf(p)}|${live ? 1 : 0}`;
}
