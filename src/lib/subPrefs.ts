/* ค่าตั้งของหน้าแก้ซับ ตั้งในหน้าตั้งค่าหัวข้อซับไตเติล (BUGS ข้อ 242.2 พี่กันสั่ง "เอามาเลย" ต่อรายการค่าตั้งข้อ 241.9)
   เก็บในเครื่อง (localStorage) แบบค่าตั้งของ OCR · ค่าตั้งต้นเท่าค่าตายตัวเดิม ผู้ใช้ไม่ตั้งอะไรหน้าตาเหมือนเดิมทุกจุด
   ตัวตัดคำไทยกับภาษาของ OCR อยู่ OcrCfg (lib/ocrJob.ts) · ตัวเล่นวิดีโออยู่ค่าตั้งของโปรแกรม (subPlayer) */
import { useSyncExternalStore } from "react";

export type SubPrefs = {
  /** ความยาวบรรทัดสูงสุด ใช้กับคำสั่งตัดบรรทัดยาวตรงรอยคำ (เดิมตายตัว 42) */
  maxLine: number;
  /** ตัวอักษรต่อวินาทีที่ขึ้นแดง (เดิมตายตัว 20 CPS_MAX) */
  cpsMax: number;
  /** ความยาวบรรทัดสั้นสุดกับยาวสุด (มิลลิวินาที) กับช่องว่างขั้นต่ำระหว่างบรรทัด ใช้ในรายการจุดที่ควรแก้ของหน้าข้อความ */
  minDurMs: number;
  maxDurMs: number;
  minGapMs: number;
  /** บันทึกอัตโนมัติทุกกี่วินาที 0 คือปิด (เดิมตายตัว 60) กับจำนวนฉบับที่เก็บต่อไฟล์ (เดิม 10) */
  autosaveSec: number;
  autosaveKeep: number;
  /** รหัสอักษรตอนบันทึกเป็นไฟล์ใหม่ keep ตามไฟล์เดิม */
  saveEnc: "keep" | "utf8bom" | "utf8";
  /** ขนาดตัวหนังสือของช่องแก้ข้อความ (จุด เดิม 16) ตารางย่อตามสัดส่วน 2.5 จุด */
  fontSize: number;
};

export const SUB_PREFS_DEFAULT: SubPrefs = {
  maxLine: 42,
  cpsMax: 20,
  minDurMs: 700,
  maxDurMs: 7000,
  minGapMs: 80,
  autosaveSec: 60,
  autosaveKeep: 10,
  saveEnc: "keep",
  fontSize: 16,
};

const KEY = "movieShelf.subPrefs";
const subs = new Set<() => void>();

function load(): SubPrefs {
  try {
    return { ...SUB_PREFS_DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? "null") };
  } catch {
    return { ...SUB_PREFS_DEFAULT };
  }
}
let prefs: SubPrefs = typeof localStorage === "undefined" ? { ...SUB_PREFS_DEFAULT } : load();

export const getSubPrefs = () => prefs;
export function setSubPrefs(patch: Partial<SubPrefs>) {
  prefs = { ...prefs, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* จำไม่ได้ก็ใช้ค่านี้ไปก่อน */
  }
  subs.forEach((f) => f());
}
export function useSubPrefs(): SubPrefs {
  return useSyncExternalStore((f) => {
    subs.add(f);
    return () => subs.delete(f);
  }, getSubPrefs);
}
