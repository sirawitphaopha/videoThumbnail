/* ข้อความบนป้ายของไฟล์ที่แปลงเอง (BUGS ข้อ 1105) · ป้ายมาจากคลัง Movie.encode ที่ app/library/encoded.rs ติดให้ */
import type { Movie } from "./api";

/** ชื่อที่ MediaInfo เรียก กับชื่อที่คนเรียก */
const CALLED: Record<string, string> = { HEVC: "H.265", AVC: "H.264", VVC: "H.266" };

/** ชนิดภาพของไฟล์ เช่น H.265 · videoShort เป็นแบบ HEVC 2160p HDR */
export function encodeFormat(m: Pick<Movie, "videoShort">): string {
  const word = m.videoShort?.split(" ")[0] ?? "";
  return CALLED[word] ?? word;
}

/** ค่าย่อบนจอ เลขกับหน่วยอยู่บรรทัดเดียวกัน */
export const lineText = (line: string) => line.replace(/(\d) บิต/g, "$1\u00a0บิต");

export const againText = (again: number) => (again > 1 ? `แปลงซ้ำครั้งที่ ${again}` : "แปลงจากต้นฉบับ");
