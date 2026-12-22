/* ทางคุยของระบบ encode (src-tauri/src/vencode) · แผน docs/PLAN-2026-12-23-ระบบ-encode.md */

/** ค่าตั้งของระบบ encode ช่อง encode ใน settings.json */
export type EncodeSet = {
  /** โฟลเดอร์เก็บไฟล์ที่แปลง ว่างคือยังไม่เคยเลือก */
  dir: string;
  /** ทำพร้อมกันกี่เรื่อง 1 ถึง 8 */
  jobs: number;
  /** idle ให้โปรแกรมอื่นใช้เครื่องก่อน */
  priority: "idle" | "low" | "normal";
};
export const ENCODE_SET_DEFAULT: EncodeSet = { dir: "", jobs: 1, priority: "idle" };
