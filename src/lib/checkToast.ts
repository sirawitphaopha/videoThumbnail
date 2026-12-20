/* แถบบอกผลตอนตรวจไฟล์เสร็จ แยกจาก check.tsx ให้เทสได้
   ผลทุกเรื่องอยู่ในหน้าตรวจไฟล์แล้ว แถบสีเหลืองจึงหายเองใน 5 วินาที (BUGS ข้อ 868 พี่กัน "ปุ่มนี้ค้าง" เดิมรอกดปิด)
   มีไฟล์เสียหายจริงยังไม่หายเอง ต้องกดปิด */
import type { CheckFinished } from "./api";

export type FinishToast = { kind: "ok" | "bad" | "warn" | "info"; title: string; detail?: string; ms?: number };

const WARN_MS = 5000;

export function finishToast(r: CheckFinished): FinishToast {
  const counts = [
    r.ok && `สมบูรณ์ ${r.ok}`,
    r.bad && `เสียหาย ${r.bad}`,
    r.changed && `ถูกเปลี่ยน ${r.changed}`,
    r.partial && `ตรวจได้บางส่วน ${r.partial}`,
    r.failed && `ตรวจไม่ได้ ${r.failed}`,
  ]
    .filter(Boolean)
    .join(", ");
  const done = `ตรวจ ${r.total} เรื่องเสร็จ`;
  if (r.cancelled)
    return {
      kind: "info",
      ms: 6000,
      title: `หยุดตรวจแล้ว ตรวจไป ${r.done} จาก ${r.total} เรื่อง`,
      detail: counts || undefined,
    };
  if (r.bad) return { kind: "bad", title: `${done} มีเรื่องที่มีปัญหา`, detail: counts };
  if (r.changed || r.failed) return { kind: "warn", ms: WARN_MS, title: `${done} มีเรื่องที่มีปัญหา`, detail: counts };
  // ไฟล์ที่ตรวจแบบเร็วบอกไม่ได้ว่าครบ ไม่ใช่ปัญหา แต่ชวนตรวจละเอียด (AUDIT ข้อ 28)
  if (r.partial) return { kind: "warn", ms: WARN_MS, title: `${done} มีเรื่องที่ควรตรวจละเอียด`, detail: counts };
  return { kind: "ok", title: `${done} ไฟล์สมบูรณ์ทุกเรื่อง` };
}
