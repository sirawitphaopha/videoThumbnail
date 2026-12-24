/* ตัวคิดของแท็บหนังซ้ำ (แผน encode ชั้น 6.2 · BUGS ข้อ 1186) ฟังก์ชันล้วน ไม่แตะหน้าจอ */
import type { DupPair, Movie } from "../../../lib/api";
import { fmtSize } from "../../../lib/format";

export type Couple = { key: string; pair: DupPair; films: [Movie, Movie] };

/** ความละเอียดจากข้อความของตัวอ่านคลัง เช่น 1920 × 1080 HEVC */
export function dims(m: Pick<Movie, "video">): [number, number] | null {
  const [, w, h] = /^(\d+) × (\d+)/.exec(m.video ?? "") ?? [];
  return Number(w) && Number(h) ? [Number(w), Number(h)] : null;
}

/** คู่ที่ยังอยู่ครบทั้งสองไฟล์ ไฟล์เล็กกว่ายิ่งใหญ่ยิ่งขึ้นก่อน เก็บไฟล์เดียวแล้วได้ที่คืนมาก */
export function couples(pairs: DupPair[], movies: Movie[]): Couple[] {
  const byId = new Map(movies.map((m) => [m.id, m]));
  const all = pairs.flatMap((pair) => {
    const [a, b] = pair.ids.map((id) => byId.get(id));
    return a && b ? [{ key: pair.ids.join("|"), pair, films: [a, b] as [Movie, Movie] }] : [];
  });
  const least = ({ films: [a, b] }: Couple) => Math.min(a.size, b.size);
  return all.sort((x, y) => least(y) - least(x));
}

/** ไฟล์นี้ต่างจากอีกไฟล์ตรงไหน บอกเฉพาะข้อที่มากกว่า */
export function better(mine: Movie, other: Movie): { sharp: string | null; big: string | null } {
  const [a, b] = [dims(mine), dims(other)];
  const sharper = !!a && !!b && a[0] * a[1] > b[0] * b[1] * 1.02;
  const more = mine.size - other.size;
  return {
    sharp: sharper ? "ละเอียดกว่า" : null,
    big: more > other.size * 0.01 ? `ใหญ่กว่า ${fmtSize(more)}` : null,
  };
}

/** เหลืออีกนานเท่าไหร่ */
export function leftText(sec: number | null): string {
  if (sec === null) return "";
  if (sec < 60) return "เหลือไม่ถึงนาที";
  const min = Math.round(sec / 60);
  return min < 90 ? `เหลือราว ${min} นาที` : `เหลือราว ${Math.round(min / 60)} ชั่วโมง`;
}
