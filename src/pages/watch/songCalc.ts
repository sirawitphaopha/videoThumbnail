/* ตัวคิดของปุ่มข้ามเพลง (แผน encode ชั้น 6.1 · BUGS ข้อ 1185) ฟังก์ชันล้วน ไม่แตะหน้าจอ
   Rust นับวินาทีในไฟล์ เส้นเวลานับมิลลิวินาทีจากเฟรมแรก */
import type { SongKind, Songs, VidTable } from "../../lib/api";
import { firstMs } from "../../lib/watchJob";
import { spanText } from "./sceneMarkCalc";
import type { SongRows } from "./WatchMenu";

export const SONG_NAME: Record<SongKind, string> = { op: "เพลงเปิด", ed: "เพลงปิด" };

/** เพลงบนเส้นเวลา to คือเฟรมแรกหลังเพลง */
export type OnLine = { which: SongKind; from: number; to: number };

export function onLine(songs: Songs | null, table: VidTable | null): OnLine[] {
  if (!songs) return [];
  const at = (sec: number) => firstMs(table, sec - (table?.start ?? 0));
  return (["op", "ed"] as const).flatMap((which) => {
    const span = songs[which]?.span;
    return span ? [{ which, from: at(span[0]), to: at(span[1]) }] : [];
  });
}

/** เหลือน้อยกว่านี้ไม่ขึ้นปุ่ม กดไม่ทัน */
const TOO_LATE = 1500;
/** เพลงที่ข้ามได้ตอนนี้ */
export const songAt = (all: OnLine[], ms: number) => all.find((s) => ms >= s.from - 1 && ms < s.to - TOO_LATE) ?? null;

/** หนังเพิ่งเล่นมาถึงต้นเพลง ข้ามให้เองเฉพาะตอนนี้ · ผู้ใช้เลื่อนไปกลางเพลงเองคืออยากฟัง */
const JUST = 1500;
export const justBegan = (song: OnLine, ms: number) => ms >= song.from - 1 && ms < song.from + JUST;

/** เวลาบนเส้นกลับเป็นวินาทีในไฟล์ที่ Rust ใช้ */
export const inFile = (table: VidTable, ms: number) => (ms + table.base) / 1000;

/** ข้อความในเมนูคลิกขวา แต่ละเพลงอยู่ตรงไหนหรือทำไมยังไม่มี */
export function songRows(songs: Songs | null, lines: OnLine[], ready: boolean): SongRows {
  const blank = songs ? { working: "กำลังหา", failed: "หาไม่ได้", alone: "", ready: "ไม่มี" }[songs.state] : "";
  const text = (which: SongKind) => {
    const at = lines.find((s) => s.which === which);
    if (at) return spanText(at.from, at.to);
    return songs?.[which] ? "ไม่มี" : blank;
  };
  const why = {
    working: "กำลังหาอยู่ รอสักครู่",
    alone: "โฟลเดอร์นี้ไม่มีตอนอื่นให้เทียบเสียง ตั้งช่วงเองได้",
    ready: null,
    failed: null,
  };
  return {
    op: text("op"),
    ed: text("ed"),
    editWhy: ready ? null : "ข้อนี้ยังไม่พร้อม รอสักครู่",
    againWhy: songs ? why[songs.state] : "ปิดการหาเพลงไว้ในหน้าตั้งค่า การเล่นวิดีโอ",
  };
}

/** เหตุผลที่ยังบันทึกไม่ได้ */
export function songWhy(from: number | null, to: number | null): string | null {
  if (from === null || to === null) return `ตั้งจุด${from === null ? "เริ่ม" : "จบ"}ของเพลงก่อน จึงจะบันทึกได้`;
  if (to - from < 1000) return "จุดจบต้องอยู่หลังจุดเริ่มอย่างน้อยหนึ่งวินาที";
  return null;
}
