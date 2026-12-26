/* เมนูท่า ป้ายที่ตั้งเอง ท่าที่เพิ่มเอง และภาพวาดของท่า (src-tauri/src/filmtag/poses.rs · BUGS ข้อ 1232)
   ป้ายที่ตั้งเองเปลี่ยนแค่ที่เห็นบนจอ แท็กที่ติดไว้ยังเป็นชื่อเดิม */
import { call } from "./core";

export type PoseBook = {
  /** ท่าหลัก แล้วป้ายที่ให้แสดงแทน */
  names: Record<string, string>;
  extra: { name: string; means: string }[];
  /** ท่าหลัก แล้วที่อยู่ภาพวาด */
  art: Record<string, string>;
};
/** name ว่างคือกลับไปใช้ชื่อเดิม · file null คือเอาภาพออก */
export type PoseEdit =
  | { kind: "name"; pose: string; name: string }
  | { kind: "add"; name: string; means: string }
  | { kind: "remove"; name: string }
  | { kind: "art"; pose: string; file: string | null };

export const poseBookApi = {
  read: () => call<PoseBook>("pose_book"),
  edit: (edit: PoseEdit, builtin: string[]) => call<PoseBook>("pose_edit", { edit, builtin }),
};
