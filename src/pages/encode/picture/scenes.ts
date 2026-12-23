/* จุดในเรื่องที่ควรดูก่อนตัดสินใจ ฉากมืด ฉากสว่าง ฉากถัดไป (BUGS ข้อ 1074)
   วัดความสว่างจากภาพเล็กที่กระจายทั้งเรื่อง คำสั่งเดียวกับภาพสรุปทั้งเรื่องของหน้าเฟรม · จำไว้ต่อไฟล์ กดครั้งต่อไปไปได้ทันที */
import { grabApi } from "../../../lib/api";

export type Jump = "dark" | "bright" | "next";
type Spot = { t: number; light: number };
/** กี่จุดทั้งเรื่อง */
const COUNT = 24;
/** มืดกว่านี้เป็นจอดำ ไม่มีอะไรให้ดู */
const BLACK = 6;

const seen = new Map<string, Promise<Spot[]>>();

/** ความสว่างเฉลี่ยของภาพ 0 ถึง 255 */
async function lightOf(src: string): Promise<number> {
  const im = new Image();
  im.src = src;
  await im.decode();
  const cv = document.createElement("canvas"),
    g = cv.getContext("2d", { willReadFrequently: true });
  cv.width = cv.height = 24;
  if (!g) return 0;
  g.drawImage(im, 0, 0, 24, 24);
  const d = g.getImageData(0, 0, 24, 24).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4)
    sum += 0.2126 * (d[i] ?? 0) + 0.7152 * (d[i + 1] ?? 0) + 0.0722 * (d[i + 2] ?? 0);
  return sum / (d.length / 4);
}

function spotsOf(path: string): Promise<Spot[]> {
  const had = seen.get(path);
  if (had) return had;
  const made = grabApi
    .sheetFrames(path, COUNT, 160)
    .then(({ frames }) => Promise.all(frames.map(async (f) => ({ t: f.t, light: await lightOf(f.data) }))));
  seen.set(path, made);
  // หาไม่ได้ครั้งนี้ กดใหม่ต้องลองใหม่ ไม่จำความผิดพลาดไว้
  made.catch(() => seen.delete(path));
  return made;
}

/** จุดถัดไปของกลุ่ม หมดแล้ววนกลับจุดแรก */
const after = (times: number[], now: number) => times.find((t) => t > now + 0.05) ?? times[0] ?? now;

/** เวลาที่ควรไป · ฉากถัดไปแบ่งทั้งเรื่องเท่า ๆ กัน ไม่ต้องถอดภาพ */
export async function jumpTo(kind: Jump, path: string, now: number, [from, to]: [number, number]): Promise<number> {
  if (kind === "next") {
    const step = (to - from) / COUNT;
    return after(
      Array.from({ length: COUNT }, (_, i) => from + step * (i + 0.5)),
      now,
    );
  }
  return after(pickSpots(await spotsOf(path), kind, [from, to]), now);
}

/** หนึ่งในสี่ที่มืดสุดหรือสว่างสุด เรียงตามเวลา */
export function pickSpots(all: Spot[], kind: "dark" | "bright", [from, to]: [number, number]): number[] {
  const inside = all.filter((s) => s.t >= from && s.t <= to),
    lit = inside.filter((s) => s.light > BLACK),
    pool = [...(kind === "dark" && lit.length ? lit : inside)].sort((a, b) => a.light - b.light),
    n = Math.max(1, Math.round(pool.length / 4));
  return (kind === "dark" ? pool.slice(0, n) : pool.slice(-n)).map((s) => s.t).sort((a, b) => a - b);
}
