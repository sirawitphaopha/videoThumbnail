/* ไอคอนของหน้าดูหนัง ใช้ในแถบล่างกับเมนูคลิกขวา ย้ายจาก WatchMenu.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 1112 · กฎแบ่งไฟล์ ข้อ 173) */
import { FastForward, Rewind } from "lucide-react";
import { make } from "./text";
import { BookmarkPlus, SkipForward, VolumeOff } from "lucide-react";
import type { ReactNode } from "react";
import type { P } from "./svg";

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

/** ช้าลงกับเร็วขึ้น สามเหลี่ยมซ้อนแบบแถบปุ่มของ MPC-HC (BUGS ข้อ 1263) */
export const IcSlower = make("M20 5l-8 7 8 7zM12 5l-8 7 8 7z", Rewind);
export const IcFaster = make("M4 5l8 7-8 7zM12 5l8 7-8 7z", FastForward);
/** ข้ามเป็นวินาที ลูกศรวนพร้อมตัวเลขว่าไปกี่วินาที แยกจากปุ่มเร่งความเร็วได้ทันที (BUGS ข้อ 1258) */
export const IcSkip = ({ dir, sec }: { dir: 1 | -1; sec: number }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
    <g
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      transform={dir < 0 ? "translate(24 0) scale(-1 1)" : undefined}
    >
      <path d="M12 4a8.5 8.5 0 1 0 8.5 8.5" />
      <path d="m11.5 1 3.2 3-3.2 3" />
    </g>
    <text x="12" y="16" textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor" stroke="none">
      {sec}
    </text>
  </svg>
);
