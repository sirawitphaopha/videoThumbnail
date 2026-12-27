/* ทางเดียวที่หน้าจอคุยกับฝั่ง Rust ตัวเรียกคำสั่ง call กับ inApp
   แยกจาก src/lib/api.ts ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 6.1) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน · ไฟล์อื่น import ผ่าน src/lib/api (index.ts ส่งต่อทุกชื่อ) */
import { invoke, isTauri } from "@tauri-apps/api/core";
import { mock } from "../mock";
import { logCmdFail } from "../uilog";

export const inApp = isTauri();

/* ตัวนับคำสั่งให้ตัวตรวจ เฉพาะรุ่นทดสอบ (BUGS ข้อ 361) · ตัวตรวจตั้ง window.__cmdCount = {} แล้วอ่านว่าคำสั่งไหนถูกส่งกี่ครั้ง
   เดิมตัวตรวจครอบ window.__TAURI_INTERNALS__.invoke แต่ Tauri ล็อกไว้ เขียนทับไม่ได้ (writable false configurable false) การครอบไม่เกิดผล
   ตัวนับได้ศูนย์ทุกครั้ง ข้อตรวจที่ผ่านเพราะนับได้ศูนย์จึงโกหก (check-sub-ocr-switch check-switch-reload) · นับที่นี่ทางเดียวที่หน้าจอส่งคำสั่ง */
const cmdCount = (cmd: string) => {
  const w = window as unknown as { __cmdCount?: Record<string, number> };
  if (w.__cmdCount) w.__cmdCount[cmd] = (w.__cmdCount[cmd] ?? 0) + 1;
};

export async function call<T>(cmd: string, args?: Record<string, unknown> | Uint8Array): Promise<T> {
  if (import.meta.env.DEV) cmdCount(cmd);
  if (!inApp) return mock<T>(cmd, args instanceof Uint8Array ? undefined : args);
  // คำสั่งที่พังจดลงบันทึกการใช้งานพร้อมข้อความผิดพลาด (BUGS ข้อ 241.7) แล้วส่งต่อให้ผู้เรียกเหมือนเดิม
  try {
    return await invoke<T>(cmd, args);
  } catch (e) {
    logCmdFail(cmd, e);
    throw e;
  }
}
