/* กล่องเลือกไฟล์ของ Windows เปิดได้ทีละกล่อง (BUGS ข้อ 1447)
   กล่องใช้เวลาครู่หนึ่งกว่าจะขึ้น กดปุ่มซ้ำช่วงนั้นได้สองกล่องซ้อนกัน · ทุกที่ที่เปิดกล่องเรียกผ่านไฟล์นี้ */
import type { OpenDialogOptions, OpenDialogReturn, SaveDialogOptions } from "@tauri-apps/plugin-dialog";

let up = false;
/** กล่องก่อนหน้ายังไม่ปิด การกดซ้ำได้ผลเหมือนกดยกเลิก */
export async function oneAtATime<T>(ask: () => Promise<T>): Promise<T | null> {
  if (up) return null;
  up = true;
  try {
    return await ask();
  } finally {
    up = false;
  }
}

const plugin = () => import("@tauri-apps/plugin-dialog");
export const open = <T extends OpenDialogOptions>(options: T): Promise<OpenDialogReturn<T> | null> =>
  oneAtATime(async () => (await plugin()).open(options));
export const save = (options: SaveDialogOptions): Promise<string | null> =>
  oneAtATime(async () => (await plugin()).save(options));
