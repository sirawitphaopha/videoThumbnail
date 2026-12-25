/* ไอคอนประจำเรื่องของหน้า encode เรื่องเดียวกันใช้ตัวเดียวกันทุกที่ (BUGS ข้อ 1073 พี่กันสั่ง "จุดไหนควรมี icon ใส่ให้หมด ห้ามตกหล่น")
   ค่าที่ยังไม่รู้จัก เช่นชุดหมวดใหม่ ได้ไอคอนกลางของเรื่องนั้น ไม่ว่าง */
import {
  IbCross,
  IbFilm,
  IbFont,
  IbPlay,
  IbResample,
  IbStop,
  IbSwap,
  IbTick,
  IcBitrate,
  IcCheck,
  IcClock,
  IcCopy,
  IcGraph,
  IcLayers,
  IcPalette,
  IcPoster,
  IcRefresh,
  IcSubtitle,
} from "../../components/icons";
import {
  IcArchive,
  IcBox,
  IcCamera,
  IcChapter,
  IcDevice,
  IcDisc,
  IcFilmRoll,
  IcGauge,
  IcGlobe,
  IcMine,
  IcMoon,
  IcNothing,
  IcPower,
  IcRehearse,
  IcSparkle,
  IcWarn,
} from "../../components/icons/encode";
import { IcCodec } from "../../components/icons/guide";
import type { EncodeAfter } from "../../lib/api";
import type { OutField } from "../../lib/encode/describe";
import { MINE } from "../../lib/encode/presets";

type Mark = (p: { size?: number }) => React.ReactElement;
const draw = (M: Mark, size: number) => <M size={size} />;

const FIELD: Record<OutField, Mark> = {
  container: IcBox,
  video: IbFilm,
  bits: IcPalette,
  size: IbResample,
  audio: IcGraph,
  subs: IcSubtitle,
  chapters: IcChapter,
  fonts: IbFont,
  cover: IcPoster,
};
export const fieldMark = (f: OutField, size = 14) => draw(FIELD[f], size);

/** หมวดของชุดตั้งต้นกับชุดของฉัน */
const GROUP: Record<string, Mark> = {
  General: IcFilmRoll,
  Matroska: IcBox,
  Anime: IcSparkle,
  Devices: IcDevice,
  Web: IcGlobe,
  Production: IcCamera,
  Preservation: IcArchive,
  Hardware: IcCodec,
  [MINE]: IcMine,
};
export const groupMark = (group: string | undefined, size = 14) => draw(GROUP[group ?? ""] ?? IcLayers, size);

/** กล่องไฟล์ ของแผ่นและทีวีเป็นแผ่น วิดีโอล้วนเป็นฟิล์ม ที่เหลือเป็นกล่อง */
const BOX: Record<string, Mark> = { ts: IcDisc, m2ts: IcDisc, mxf: IcDisc, raw: IbFilm };
export const boxMark = (id: string, size = 14) => draw(BOX[id] ?? IcBox, size);

const AFTER: Record<EncodeAfter, Mark> = { "": IcNothing, sleep: IcMoon, shutdown: IcPower };
export const afterMark = (kind: EncodeAfter, size = 14) => draw(AFTER[kind], size);

/** คัดลอก แปลง เอาออก */
const MODE = { copy: IcCopy, convert: IbSwap, none: IbCross };
export const modeMark = (mode: keyof typeof MODE, size = 12) => draw(MODE[mode], size);

/** ขั้นที่กำลังทำ คำมาจาก Rust (vencode/meter.rs) */
const PHASE: [string, Mark][] = [
  ["หา crf", IcGauge],
  ["ซ้อม", IcRehearse],
  ["เสียง", IcGraph],
  ["รวม", IcBox],
  ["ตรวจ", IcCheck],
  ["เทียบ", IcCheck],
  ["คาดขนาด", IcBitrate],
  ["ภาพ", IbFilm],
  ["วิดีโอ", IbFilm],
];
export const phaseMark = (phase: string | undefined, size = 13) =>
  draw(PHASE.find(([word]) => phase?.includes(word))?.[1] ?? IcClock, size);

/** หัวหน้าต่างซ้อน ไอคอนหน้าชื่อ */
export const titled = (icon: React.ReactNode, text: string) => (
  <span className="enc-dlgt">
    {icon}
    {text}
  </span>
);
/** สภาพของเรื่องในคิว ใช้ทั้งป้ายในแถวและจำนวนบนหัวคิว */
const STATE = { work: IbPlay, wait: IcClock, done: IbTick, stop: IbStop, fail: IcWarn, read: IcRefresh };
export const stateMark = (state: keyof typeof STATE, size = 12) => draw(STATE[state], size);

/** ตัวเลือกบนปุ่มคู่ปุ่มสาม ไอคอนหน้าคำ */
export const marked = (icon: React.ReactNode, text: string) => (
  <span className="enc-marked">
    {icon}
    {text}
  </span>
);
