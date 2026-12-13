/* ทะเบียนหมายเหตุ (BUGS ข้อ 490) เขียนไฟล์ JSON ของทะเบียนกลับโฟลเดอร์โปรเจกต์ มีเฉพาะโหมดพัฒนา ตัวติดตั้งของจริงไม่มีคำสั่งนี้ */
import { call } from "./core";

export const tipsApi = {
  /** file ชื่อไฟล์ทะเบียนไม่มีนามสกุล เช่น settings · json ข้อความทั้งไฟล์ */
  save: (file: string, json: string) => call<null>("tips_save", { file, json }),
};

/** ชื่อข้อเมนูคลิกขวา (BUGS ข้อ 491.4) เขียน src/lib/ctxLabels.json ทั้งไฟล์ มีเฉพาะโหมดพัฒนา */
export const ctxLabelsApi = {
  save: (json: string) => call<null>("ctx_labels_save", { json }),
};
