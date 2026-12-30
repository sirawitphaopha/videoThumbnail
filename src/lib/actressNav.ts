/* ไปหน้านักแสดงจากหน้าอื่น — ส่งชื่อที่เลือกข้ามหน้าได้แม้หน้านักแสดงยังไม่เคยถูกเปิด */
import { PROFILES_CHANGED } from "./actressProfiles";

export const ACTRESS_SELECT_EVENT = "jav-actress-select";

let pending: string | null = null;

export function requestActress(name: string) {
  pending = name;
  window.dispatchEvent(new CustomEvent(ACTRESS_SELECT_EVENT, { detail: name }));
}

export function takePendingActress(): string | null {
  const name = pending;
  pending = null;
  return name;
}

/** ชื่อที่ส่งมารออยู่ ยังไม่หยิบออก */
export const peekPendingActress = () => pending;

/** ชื่อเปลี่ยนแล้ว ประวัติกับรูปอ่านใหม่ หน้านักแสดงตามไปชื่อใหม่ */
export function actressRenamed(name: string) {
  window.dispatchEvent(new Event(PROFILES_CHANGED));
  window.dispatchEvent(new Event("jav-actress-photos-changed"));
  window.dispatchEvent(new CustomEvent(ACTRESS_SELECT_EVENT, { detail: name }));
}
