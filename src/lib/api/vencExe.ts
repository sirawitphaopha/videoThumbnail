/* ทางคุยของตัวเข้ารหัสต้นฉบับที่ผู้ใช้เพิ่มเอง (src-tauri/src/vencode/exe · แผน encode ชั้น 3.2) · ส่งต่อออกไปทาง vencode.ts */
import { call } from "./core";

export type EncoderExe = {
  /** ไม่ซ้ำ ไม่เปลี่ยนแม้ย้ายไฟล์ · ตัวที่แนบเป็นว่างทุกชนิด */
  id: string;
  /** รหัสตัวเข้ารหัสในตาราง x264 x265 svt-av1 aom rav1e */
  codec: string;
  path: string;
  name: string;
  version: string;
  /** ตัวที่คนนอกแก้เพิ่มจากต้นฉบับ */
  mod: boolean;
  /** ค่าที่ตัวนี้มีเพิ่มจากต้นฉบับ */
  adds: string[];
  /** ค่าใน adds ที่เป็นสวิตช์ เปิดหรือปิดอย่างเดียว */
  switches?: string[];
  bytes: number;
  /** เวลาแก้ไฟล์ มิลลิวินาที */
  modified: number;
  /** เวลาที่ลองผ่าน มิลลิวินาทีเป็นข้อความ ว่างคือยังไม่ผ่าน */
  tried: string;
};
/** bundled ตัวที่แนบ · ready ใช้ได้ · gone ไฟล์หาย · changed ไฟล์เปลี่ยนไปหลังลองผ่าน */
export type ExeState = "bundled" | "ready" | "gone" | "changed";
export type ExeItem = {
  exe: EncoderExe;
  state: ExeState;
  /** เหตุที่ใช้ไม่ได้ หรือเหตุที่ชนิดนี้เพิ่มตัวอื่นไม่ได้ */
  why: string;
  /** ค่าที่ตัวที่แนบมีแต่ตัวนี้ไม่มี */
  lacks?: string[];
};

/** เลขงานของการลอง ใช้กับเหตุการณ์ venc-progress และ venc_stop */
export const EXE_JOB = "exe";

export const vencExeApi = {
  /** ตัวที่แนบของทุกชนิด แล้วตามด้วยตัวที่เพิ่ม · ดูแค่ขนาดกับเวลาแก้ไฟล์ ไม่รัน */
  list: () => call<ExeItem[]>("venc_exe_list"),
  /** ลองเข้ารหัสจริงก่อนรับ ไม่ผ่านได้ exe null พร้อมเหตุผล · ที่อยู่เดิมคือลองใหม่ */
  add: (path: string) => call<{ exe: EncoderExe | null; why: string }>("venc_exe_add", { path }),
  /** เอาออกจากรายชื่อ ไม่ลบไฟล์ */
  remove: (id: string) => call<void>("venc_exe_remove", { id }),
};
