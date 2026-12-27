/* ทางคุยของคิวอัตโนมัติ (src-tauri/src/vencode/auto · แผน encode ชั้น 5.4) · เปลี่ยนแล้วส่งเหตุการณ์ venc-auto ทั้งก้อน */
import { call } from "./core";
import type { VideoEncodeSpec } from "./vencode";

export type WatchFolder = {
  /** ว่างคือยังไม่ได้บันทึก */
  id: string;
  dir: string;
  sub: boolean;
  /** ที่เก็บไฟล์ใหม่ ว่างคือที่ตั้งไว้ของหน้า encode */
  out: string;
  preset: string;
  presetName: string;
  spec: VideoEncodeSpec;
  on: boolean;
  /** ใส่คิวแล้วเริ่มทำเอง */
  start: boolean;
  /** ใส่คิวไปแล้วกี่ไฟล์ */
  added: number;
};
export type AfterCommand = {
  on: boolean;
  tool: string;
  args: string[];
  when: "each" | "all";
  /** ขนาดกับเวลาแก้ของโปรแกรมตอนยืนยัน Rust จดเอง หน้าจอไม่ต้องส่ง */
  stamp?: [number, number] | null;
};
export type EncodeAuto = {
  folders: (WatchFolder & { trouble: string | null })[];
  command: AfterCommand;
};
/** line คือคำสั่งเต็มที่จะรันจริง · slots คือช่องที่ใส่ได้กับแบบที่เลือก */
export type CommandShown = { line: string; problem: string | null; slots: string[] };

export const autoApi = {
  get: () => call<EncodeAuto>("venc_auto"),
  /** old คือใส่ไฟล์ที่มีอยู่แล้วเข้าคิวด้วย */
  folder: (folder: WatchFolder, old: boolean) => call<void>("venc_auto_folder", { folder, old }),
  removeFolder: (id: string) => call<void>("venc_auto_folder_remove", { id }),
  shown: (command: AfterCommand) => call<CommandShown>("venc_auto_shown", { command }),
  /** seen คือคำสั่งเต็มที่ผู้ใช้เพิ่งกดยืนยัน */
  command: (command: AfterCommand, seen?: string) => call<void>("venc_auto_command", { command, seen }),
  nameCheck: (rule: string) => call<string | null>("venc_name_check", { rule }),
};
