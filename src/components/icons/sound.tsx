/* ไอคอนของการแต่งเสียง (แผน encode ชั้น 5.5 · BUGS ข้อ 1175) สลับตามชุดไอคอนที่เลือกแบบเดียวกับ icons/encode.tsx */
import { AudioWaveform, FoldVertical, Mic, Waves } from "lucide-react";
import { make } from "./text";

/** ซ่อมยอดคลื่นที่ถูกตัด */
export const IcRepair = make("M3 12h3l3-8 4 16 3-8h5", AudioWaveform);
/** เสียงซ่า */
export const IcHiss = make("M3 7c3-3 6 3 9 0s6 3 9 0M3 12c3-3 6 3 9 0s6 3 9 0M3 17c3-3 6 3 9 0s6 3 9 0", Waves);
export const IcVoice = make("M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3", Mic);
/** ดังกับเบาเข้าหากัน */
export const IcCompress = make("M12 3v6M9 6l3 3 3-3M12 21v-6M9 18l3-3 3 3M4 12h16", FoldVertical);
