/* ฟังความคืบหน้ากับผลของงานลองหรืองานวัดคะแนนหนึ่งงาน (แผน encode ชั้น 4.2)
   ฟังเองแทนการใช้ที่เก็บของคิว (queue.ts) เพราะที่นั่นเก็บเฉพาะเรื่องในคิว และหน้าเทียบเปิดได้โดยยังไม่เคยเปิดหน้า encode */
import { listen } from "@tauri-apps/api/event";
import { inApp, type EncodeProgress } from "../api";
import type { LabCell } from "../api/lab";

export type JobStep = EncodeProgress["step"];
type Ears = { step: (s: JobStep) => void; cell?: (c: LabCell) => void };

let serial = 0;
/** เลขงานไม่ซ้ำข้ามการโหลดหน้าใหม่ ผลของงานก่อนที่มาช้าจึงไม่ปน */
export const newJobId = (name: string) => `${name}-${Date.now()}-${++serial}`;

/** ฟังก่อนสั่งงานเสมอ ไม่งั้นผลแรกหาย · คืนตัวเลิกฟัง */
export async function hearJob(id: string, { step, cell }: Ears): Promise<() => void> {
  if (!inApp) return () => {};
  const offs = await Promise.all([
    listen<EncodeProgress>("venc-progress", ({ payload }) => payload.id === id && step(payload.step)),
    ...(cell
      ? [
          listen<{ id: string; cell: LabCell }>("lab-cell", ({ payload }) => {
            if (payload.id === id) cell(payload.cell);
          }),
        ]
      : []),
  ]);
  return () => offs.forEach((off) => off());
}
