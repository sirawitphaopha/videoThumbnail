/* สามช่วงที่ตัวหาดีเลย์เทียบ ต้นเรื่อง กลางเรื่อง ท้ายเรื่อง เป็นประโยคบนจอ (BUGS ข้อ 1526) */
import type { DelayWin } from "./api";

/** ตรงกันต่ำกว่านี้คือเทียบไม่ได้ ช่วงนั้นเงียบหรือคนละเสียง · เลขเดียวกับ WEAK ใน src-tauri/src/audio/delay.rs */
export const WEAK = 0.3;
const PLACES = ["ต้นเรื่อง", "กลางเรื่อง", "ท้ายเรื่อง"] as const;

export const goodWins = (wins: readonly DelayWin[]) => wins.filter((w) => w.score >= WEAK).length;

/** ms เขียนตัวเลขพร้อมเครื่องหมาย */
export function winsText(wins: readonly DelayWin[], ms: (v: number) => string): string {
  if (wins.length !== PLACES.length) return "";
  const one = (w: DelayWin, i: number) => PLACES[i] + (w.score < WEAK ? " เทียบไม่ได้" : ` ${ms(w.delay)} ms`);
  const [a, b, c] = wins.map(one);
  return `${a} ${b} และ${c}`;
}
