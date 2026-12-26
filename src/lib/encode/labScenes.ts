/* ฉากที่ใช้ลอง โปรแกรมเลือกให้หรือเปลี่ยนเป็นฉากที่จำไว้ กับชุดที่ส่งไปหน้าเทียบเฟรม (แผน encode ชั้น 4.2) · ฟังก์ชันล้วน */
import type { SavedScene } from "../api";
import type { LabCell, LabScene } from "../api/lab";
import { MOST_FILES, type Frame, type FrameWhy } from "../compare/timing";

/** ฉากละไม่เกินสี่วินาที ยาวกว่านี้รอนานโดยไม่ได้รู้อะไรเพิ่ม */
const LONG = 4;
/** ช่องหนึ่งช่อง given ที่โปรแกรมเลือก · saved ฉากที่จำไว้ซึ่งเลือกมาแทน */
export type SceneSlot = { given: LabScene; saved: SavedScene | null };

const frames = (seconds: number, fps: number) => Math.floor(seconds * fps + 1e-6);
/** ปลายฉากตรงขอบเฟรม เหมือนฉากที่โปรแกรมเลือก */
export function sceneOf({ given, saved }: SceneSlot, fps: number): LabScene {
  if (!saved) return given;
  const { from, to, name } = saved,
    cut = fps > 0 ? from + frames(LONG, fps) / fps : from + LONG;
  return { why: "saved", from, to: Math.min(to, cut), name, note: "" };
}
/** ฉากที่จำไว้ใช้ลองได้ไหม ช่วงที่ตัดออกไปแล้วไม่มีในไฟล์ใหม่ · เผื่อเวลาที่ปัดเศษ */
export const insideCut = ({ from, to }: { from: number; to: number }, cut: [number, number] | null) =>
  !cut || (from >= cut[0] - 0.05 && Math.min(to, from + LONG) <= cut[1] + 0.05);
/** เวลาของเฟรมกลางฉาก ภาพเล็กของฉากกับภาพในตารางจึงเป็นเฟรมเดียวกัน */
export const middleOf = ({ from, to }: LabScene, fps: number) =>
  fps > 0 ? from + Math.round(((to - from) / 2) * fps) / fps : (from + to) / 2;

/** ฉากของเราเรียกชื่อต่างจากหน้าเทียบ ฉากไล่สีกับฉากที่จำไว้ไม่มีชนิดของตัวเองที่นั่น */
const WHY: Record<LabScene["why"], FrameWhy> = { dark: "dark", fast: "fast", flat: "even", saved: "even" };
/** ห้าเฟรมกระจายทั่วฉาก ตัวกลางคือเฟรมในตาราง · ไฟล์ลองมีแค่ช่วงนี้ เฟรมอื่นของเรื่องจึงเทียบไม่ได้ */
export function sceneFrames(s: LabScene, at: number, fps: number): Frame[] {
  const onFrame = (t: number) => (fps > 0 ? Math.round(t * fps) / fps : t),
    long = s.to - s.from;
  return [0.1, 0.3, 0.7, 0.9]
    .map((part) => onFrame(s.from + long * part))
    .concat(at)
    .sort((a, b) => a - b)
    .map((t) => ({ at: t, why: WHY[s.why] }));
}

/** ต้นฉบับ ระดับที่กด และระดับที่ใกล้สุดเท่าที่หน้าเทียบรับได้ เรียงตามค่า */
export function filesToCompare(src: string, cells: LabCell[], value: string, scene: number): string[] {
  const made = cells.filter((c) => c.shots[scene]),
    numeric = made.every((c) => c.value !== "" && !Number.isNaN(Number(c.value))),
    placed = made.map((c, i) => ({ c, place: numeric ? Number(c.value) : i })),
    here = placed.find((x) => x.c.value === value)?.place ?? 0;
  return [
    src,
    ...[...placed]
      .sort((a, b) => Math.abs(a.place - here) - Math.abs(b.place - here) || a.place - b.place)
      .slice(0, MOST_FILES - 1)
      .sort((a, b) => a.place - b.place)
      .map((x) => x.c.shots[scene]!.path),
  ];
}
