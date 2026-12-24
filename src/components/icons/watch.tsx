/* ไอคอนของหน้าดูหนัง ใช้ในแถบล่างกับเมนูคลิกขวา ย้ายจาก WatchMenu.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 1112 · กฎแบ่งไฟล์ ข้อ 173) */
import { BookmarkPlus, SkipForward, VolumeOff } from "lucide-react";
import type { ReactNode } from "react";
import type { P } from "./svg";
import { make } from "./text";

const svg = (d: ReactNode, size = 15) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {d}
  </svg>
);
/** ลำโพง แบบไอคอนแถบความดัง */
export const IcSpeaker = () =>
  svg(
    <>
      <path d="M11 5 6 9H3v6h3l5 4z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    </>,
  );
/** กล่องซับ */
export const IcSubBox = () =>
  svg(
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7 15h4M13 15h4M7 11h10" />
    </>,
  );
/** บทของหนัง ขีดตั้งบนเส้นเวลา */
export const IcChapter = () =>
  svg(
    <>
      <path d="M3 12h18" />
      <path d="M7 7v10M14 7v10" />
    </>,
  );
/** ความเร็ว หน้าปัด */
export const IcSpeed = () =>
  svg(
    <>
      <path d="M4 16a8 8 0 1 1 16 0" />
      <path d="m12 16 4-5" />
    </>,
  );
/** ไปหน้าอื่น ลูกศรออกจากกล่อง */
export const IcGoto = () =>
  svg(
    <>
      <path d="M14 4h6v6" />
      <path d="M20 4 11 13" />
      <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </>,
  );
/** ตั้งจุดเริ่มของฉาก วงเล็บเปิดกับขีดเฟรม (BUGS ข้อ 175.92 "ไหน icon") */
export const IcMarkIn = ({ size }: P) =>
  svg(
    <>
      <path d="M10 5H6v14h4" />
      <path d="M14 8v8" />
    </>,
    size,
  );
/** ตั้งจุดจบของฉาก ขีดเฟรมกับวงเล็บปิด */
export const IcMarkOut = ({ size }: P) =>
  svg(
    <>
      <path d="M14 5h4v14h-4" />
      <path d="M10 8v8" />
    </>,
    size,
  );
/** ข้ามเพลง ลูกศรถึงขีดท้าย */
export const IcSkipSong = make("M5 5l10 7-10 7zM19 5v14", SkipForward);
/** เรื่องนี้ไม่มีเพลง ลำโพงขีดฆ่า */
export const IcNoSong = make("M11 5 6 9H3v6h3l5 4zM16 9.5l5 5M21 9.5l-5 5", VolumeOff);
/** จำฉาก */
export const IcSceneKeep = make("M6 3h12v18l-6-4.5L6 21zM12 6.5v6M9 9.5h6", BookmarkPlus);
