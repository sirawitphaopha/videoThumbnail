/* ไอคอนของแผงค้นบทพูดกับเล่นตามแท็ก (BUGS ข้อ 1112 1073) สลับตามชุดไอคอนที่เลือก */
import { ListRestart, ScanText, Shuffle } from "lucide-react";
import { make } from "../../../components/icons/text";

export const IcShuffle = make("M3 7h4l10 10h4M18 14l3 3-3 3M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3", Shuffle);
/** ซับภาพที่ต้องแปลงเป็นตัวหนังสือก่อน */
export const IcOcr = make("M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 9h8M8 12h8M8 15h5", ScanText);
/** ค้นให้กว้างขึ้นเป็นทุกเรื่อง */
export const IcWider = make("M3 6h18M3 11h9M3 16h9M15 14a4 4 0 1 1 1 3M15 11v3h3", ListRestart);
