/* ส่วนของหน้า encode ที่หน้าต่างซ้อนใช้จริง (BUGS ข้อ 1135) · หน้าต่างรับแค่นี้ หน้าอื่นที่ไม่มีคิวจึงเปิดหน้าต่างเดียวกันได้โดยไม่ต้องแกล้งเป็นหน้า encode
   ทำภาพเคลื่อนไหวใช้หน้าต่างปรับภาพ ตัดและรวมฉากใช้หน้าต่างตั้งค่าละเอียด */
import type { EncodePg } from "./useEncodePage";

type Say = { acts: Pick<EncodePg["acts"], "toast" | "bad"> };
export type SaveHost = Say;
/** หน้าต่างตั้งค่าละเอียด */
export type AdvHost = Pick<
  EncodePg,
  "target" | "items" | "mine" | "table" | "choose" | "setChosen" | "setOwn" | "setDlg"
> &
  Say;
/** หน้าต่างปรับภาพ */
export type PictureHost = Pick<EncodePg, "target" | "mine" | "setSpec" | "setOwn" | "setDlg"> & Say;
