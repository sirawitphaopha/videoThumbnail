/* ชื่อกับไอคอนของทุกอย่างในหน้าเทียบเฟรม ที่เดียว (แผน encode ชั้น 4.1 · BUGS ข้อ 1073)
   เรื่องที่ระบบ encode มีไอคอนอยู่แล้วใช้ตัวเดียวกัน เช่น ฉากมืด สว่าง ไฟล์ที่แปลง ฉากที่ตัด */
import { IbFilm, IbResample, IbTick, IcClock, IcFile, IcInfo, IcLike } from "../../components/icons";
import { IcDark, IcEncode, IcFilmRoll, IcFound, IcLight, IcMine, IcScene, IcSun } from "../../components/icons/encode";
import type { CompareFacts, CompareKind, CompareSure } from "../../lib/api/compare";
import type { FrameWhy } from "../../lib/compare/timing";
import { fmtSize } from "../../lib/format";
import { ftName } from "../../lib/ftypes";
import { IcBeside, IcFast, IcFlip, IcWipe } from "./compareIcons";
import type { Mode } from "./useShots";

type Mark = (p: { size?: number }) => React.ReactElement;
type Named = { name: string; Mark: Mark };

export const MODES: Record<Mode, Named & { about: string }> = {
  one: { name: "ทีละภาพ", Mark: IcFlip, about: "ดูทีละไฟล์ กดที่ภาพแล้วไฟล์ถัดไปขึ้นที่จุดเดิม" },
  side: { name: "วางข้างกัน", Mark: IcBeside, about: "เห็นทุกไฟล์พร้อมกัน ซูมและเลื่อนไปด้วยกัน" },
  wipe: { name: "เส้นแบ่ง", Mark: IcWipe, about: "สองไฟล์ซ้อนกัน ลากเส้นแบ่งเพื่อเทียบ" },
};
export const KINDS: Record<CompareKind, Named> = {
  original: { name: "ไฟล์ต้นทาง", Mark: IcFilmRoll },
  encoded: { name: "ไฟล์ที่แปลง", Mark: IcEncode },
  cut: { name: "ฉากที่ตัด", Mark: IcScene },
  other: { name: "ไฟล์อื่น", Mark: IcFile },
};
export const SURES: Record<Exclude<CompareSure, "none">, Named> = {
  known: { name: "รู้เฟรมที่ตรงกันจากที่จดไว้", Mark: IbTick },
  matched: { name: "หาเฟรมที่ตรงกันจากหน้าตาภาพ", Mark: IcFound },
  manual: { name: "เลื่อนเฟรมให้ตรงเอง", Mark: IcMine },
};
export const WHYS: Record<FrameWhy, Named> = {
  dark: { name: "ฉากมืด", Mark: IcDark },
  bright: { name: "ฉากสว่าง", Mark: IcLight },
  fast: { name: "เคลื่อนไหวเร็ว", Mark: IcFast },
  like: { name: "กดหัวใจไว้", Mark: IcLike },
  even: { name: "ฉากทั่วไป", Mark: IbFilm },
  own: { name: "เพิ่มเอง", Mark: IcMine },
  "": { name: "จากชุดที่บันทึก", Mark: IcClock },
};

/** ข้อความจาก Rust บอกว่าทำอะไรกับภาพ ไอคอนเลือกตามเรื่อง */
const NOTES: [RegExp, Mark][] = [
  [/HDR/, IcSun],
  [/ขยาย|ย่อ|ขนาด|สูง|กว้าง/, IbResample],
];
export const noteMark = (note: string, size = 13) => {
  const M = NOTES.find(([word]) => word.test(note))?.[1] ?? IcInfo;
  return <M size={size} />;
};

export const frameSize = (s: { width: number; height: number }) => `${s.width} × ${s.height}`;
/** ค่าที่ใช้เข้ารหัส ไม่รู้ก็บอกชนิดภาพกับบิต */
export const lineOf = (f: CompareFacts) =>
  f.line || [f.codec && ftName("video", f.codec), f.bits ? `${f.bits} บิต` : ""].filter(Boolean).join(" ") || "—";
/** ขนาดภาพ ขนาดไฟล์ บิตเรต ค่าที่ไม่รู้ไม่ขึ้น */
export const factsOf = (f: CompareFacts) =>
  [
    f.width ? frameSize(f) : "",
    f.size ? fmtSize(f.size) : "",
    f.kbps ? `${f.kbps.toLocaleString("en-US")} kbps` : "",
  ].filter(Boolean);
export const nameOf = (path: string) => path.split(/[\\/]/).pop() ?? path;
export const count = (n: number) => n.toLocaleString("en-US");
