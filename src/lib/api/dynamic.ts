/* ทางคุยเรื่องข้อมูลความสว่างรายฉาก Dolby Vision กับ HDR10+ (src-tauri/src/vencode/dynamic · แผน encode ชั้น 5.2) */
import { call } from "./core";
import type { EncodeJob } from "./vencode";

export type DynamicKind = "dv" | "plus";
/** convert81 โปรไฟล์ 7 จากแผ่นเป็น 8.1 ที่มีภาพชั้นเดียว · drop ไฟล์ใหม่ไม่มีข้อมูลนี้ */
export type DynamicFate = "keep" | "convert81" | "drop";
/** name เช่น Dolby Vision 7 FEL · why ว่างคือเก็บได้ครบ ไม่มีอะไรต้องบอก */
export type DynamicRow = { kind: DynamicKind; name: string; fate: DynamicFate; why: string };

/** ช่วงหนึ่งบนกราฟ หน่วย nits · min ว่างเมื่อแบบนั้นไม่ได้จดส่วนที่มืดสุด */
export type LightPoint = { at: number; max: number; avg: number; min: number | null };
export type LightCurve = {
  kind: DynamicKind;
  scenes: number;
  points: LightPoint[];
  peak: number;
  /** ฉากที่สว่างสุดอยู่วินาทีไหน */
  peakAt: number;
  average: number;
};
export type Light = { seconds: number; curves: LightCurve[] };

export const dynamicApi = {
  /** แบบละแถว ต้นฉบับไม่มีข้อมูลเลยได้รายการว่าง */
  rows: (job: EncodeJob) => call<DynamicRow[]>("venc_dynamic", { job }),
  /** อ่านทั้งเรื่อง ความคืบหน้ามากับ venc-progress หยุดด้วย venc_stop เลขงานเดียวกัน */
  light: (id: string, path: string) => call<Light>("venc_light", { id, path }),
};
