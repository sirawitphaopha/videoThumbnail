/* ตัวคิดของหน้าฉาก ฟังก์ชันล้วน (BUGS ข้อ 1112) · ช่วงบนเส้นเวลาเป็นเลขเฟรม [a, b) ไม่รวม b · เวลาที่ส่ง Rust เป็นวินาทีในไฟล์ */
import type { SavedScene, SceneChange, VidTable } from "../../lib/api";
import type { Frames } from "../../lib/scene/strip";
import type { Framerate } from "../../lib/vidFrames";
import { fileSec } from "../../lib/watchJob";

/** ของที่อยู่บนเส้นเวลา ฉากที่จำไว้ หรือช่วงของหน้าติดแท็ก · tint สีของบล็อก ไม่ใส่ใช้สีเน้น */
export type LineItem = Pick<SavedScene, "id" | "frames" | "from" | "to" | "name"> & { tint?: string };

/** ดูดเข้าอะไรอยู่ จุดเปลี่ยนฉาก เส้นตำแหน่ง ปลายฉากข้างเคียง */
export type SnapKind = "cut" | "head" | "scene";
/** ของที่ดูดได้ทุกจุด เรียงแล้ว กับชนิดของแต่ละจุด · จุดเดียวกันหลายชนิด บอกจุดเปลี่ยนฉากก่อน · mine ช่วงที่กำลังลาก ไม่ดูดเข้าตัวเอง */
export function targetsOf(
  items: readonly Pick<LineItem, "id" | "frames">[],
  mine: string | undefined,
  cuts: readonly number[],
) {
  const kinds = new Map<number, SnapKind>();
  for (const s of items) if (s.id !== mine) kinds.set(s.frames[0], "scene").set(s.frames[1] + 1, "scene");
  for (const c of cuts) kinds.set(c, "cut");
  return { kinds, list: [...kinds.keys()].sort((a, b) => a - b) };
}

export const framesOf = (s: Pick<SavedScene, "frames">): Frames => ({ a: s.frames[0], b: s.frames[1] + 1 });

/** ช่องที่ Rust เก็บของช่วงนี้ · to คือเวลาเริ่มของเฟรมถัดจากเฟรมสุดท้าย */
export const timesOf = (r: Frames, fr: Framerate, table: VidTable | null) => ({
  from: fileSec(table, fr.timeAt(r.a)),
  to: fileSec(table, fr.timeAt(r.b)),
  frames: [r.a, r.b - 1] as [number, number],
});

export const spanMsOf = (r: Frames, fr: Framerate) => fr.timeAt(r.b) - fr.timeAt(r.a);

export const has = (r: Frames, frame: number) => frame >= r.a && frame < r.b;

/** ฉากที่เฟรมนี้อยู่ ไม่มีเอาฉากที่ใกล้สุด · หลายฉากซ้อนกันเอาฉากสั้นสุด เจาะจงกว่า */
export function sceneNear(list: SavedScene[], frame: number): SavedScene | null {
  const away = (s: SavedScene) => Math.max(s.frames[0] - frame, frame - s.frames[1], 0),
    long = (s: SavedScene) => s.frames[1] - s.frames[0];
  return list.reduce<SavedScene | null>(
    (best, s) => (!best || away(s) < away(best) || (away(s) === away(best) && long(s) < long(best)) ? s : best),
    null,
  );
}

/** จำนวนเฟรมทั้งเรื่องโดยประมาณ ใช้วางบล็อกฉากระหว่างตารางเฟรมยังไม่มาหรือหาหนังไม่เจอ */
export function guessCount(list: SavedScene[], seconds: number): number {
  const s = list.find((x) => x.to > 0);
  return s ? Math.max(s.frames[1] + 1, Math.round(((s.frames[1] + 1) / s.to) * seconds)) : 0;
}

/** ค่าเดิมของช่องที่กำลังจะแก้ ใช้ตอนเลิกทำ · เปลี่ยนช่วงแล้วปกที่ผู้ใช้เลือกอาจหลุด จำไว้คืนด้วย */
export function beforeOf(s: SavedScene, to: SceneChange): SceneChange {
  const { coverAt, ...rest } = to,
    old: SceneChange = Object.fromEntries(Object.keys(rest).map((k) => [k, s[k as keyof typeof rest]]));
  if (coverAt !== undefined || (rest.frames && s.cover && !s.cover.auto))
    old.coverAt = s.cover && !s.cover.auto ? s.cover.at : null;
  return old;
}

/** ฉากหลังใส่ค่าที่ยังบันทึกไม่เสร็จ · หน้าปกรอ Rust ทำภาพก่อน ยังแสดงใบเดิม */
export function withChange(s: SavedScene, to: SceneChange): SavedScene {
  const next: SavedScene & Pick<SceneChange, "coverAt"> = { ...s, ...to };
  delete next.coverAt;
  return next;
}

/** ชื่อที่ใช้เรียกฉากที่ยังไม่ได้ตั้งชื่อ */
export const nameOf = (s: Pick<SavedScene, "name">, at: string) => s.name || `ฉากที่ ${at}`;

/** สัดส่วนภาพที่แสดงจริง หนังที่จุดภาพไม่เป็นสี่เหลี่ยมจัตุรัสใช้ค่าที่ไฟล์บอก */
export function ratioOf(t: VidTable | null): number {
  const m = t && /^(\d+):(\d+)$/.exec(t.dar),
    said = m ? Number(m[1]) / Number(m[2]) : 0;
  if (said > 0.2 && said < 5) return said;
  return t?.w && t.h ? t.w / t.h : 16 / 9;
}
