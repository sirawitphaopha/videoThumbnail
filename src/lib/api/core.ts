/* ทางเดียวที่หน้าจอคุยกับฝั่ง Rust ตัวเรียกคำสั่ง call กับ inApp
   แยกจาก src/lib/api.ts ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 6.1) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน · ไฟล์อื่น import ผ่าน src/lib/api (index.ts ส่งต่อทุกชื่อ) */
import { invoke, isTauri } from "@tauri-apps/api/core";
import { mock } from "../mock";
import { logCmdFail } from "../uilog";

export const inApp = isTauri();

export async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!inApp) return mock<T>(cmd, args);
  // คำสั่งที่พังจดลงบันทึกการใช้งานพร้อมข้อความผิดพลาด (BUGS ข้อ 241.7) แล้วส่งต่อให้ผู้เรียกเหมือนเดิม
  try { return await invoke<T>(cmd, args); } catch (e) { logCmdFail(cmd, e); throw e; }
}