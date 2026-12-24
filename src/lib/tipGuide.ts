/* ปุ่มไปอ่านต่อในคู่มือ ท้ายกล่อง ⓘ (แผน encode ชั้น 3.1 · BUGS ข้อ 1133)
   กล่อง ⓘ ไม่รู้จักคู่มือเล่มไหน หน้าที่มีคู่มือเป็นคนบอกว่ากล่องนี้อยู่หัวข้อไหน */
import { createContext } from "react";
import type { Tip } from "./codecAdv";

export type TipGuide = {
  /** คำบนปุ่ม */
  label: string;
  /** เปิดคู่มือตรงหัวข้อของกล่องนี้ · null คือคู่มือไม่มีเรื่องนี้ กล่องไม่ขึ้นปุ่ม */
  open: (tip: Tip) => (() => void) | null;
};
export const TipGuideCtx = createContext<TipGuide | null>(null);
