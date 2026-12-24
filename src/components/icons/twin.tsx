/* ไอคอนของแท็บหนังซ้ำในหน้าตรวจไฟล์ (แผน encode ชั้น 6.2 · BUGS ข้อ 1186) */
import { CopyCheck, CopyX, Files } from "lucide-react";
import { make } from "./text";

/** หนังซ้ำ กรอบสองใบซ้อนกัน */
export const IcTwins = make("M8 3h11v14H8zM5 7H4v14h11v-1", Files);
/** เป็นเรื่องเดียวกัน กรอบซ้อนมีเครื่องหมายถูก */
export const IcSame = make("M8 3h12v12H8zM11 9l2 2 4-4M5 8H4v12h12v-1", CopyCheck);
/** คนละเรื่อง กรอบซ้อนมีกากบาท */
export const IcTwoFilms = make("M8 3h12v12H8zM12 7l4 4M16 7l-4 4M5 8H4v12h12v-1", CopyX);
