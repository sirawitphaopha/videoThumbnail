/* ตัวคิดของเมนูท่า (BUGS ข้อ 1232 · แผนใหญ่ข้อ 1.8 1.86) · ฟังก์ชันล้วน */
import type { PoseCard } from "../../lib/poses/poseBook";
import type { PoseStats, PoseSum } from "../../lib/poses/poseStats";

export type PoseOrder = "list" | "often";
export type PoseItem = PoseCard & { sum: PoseSum | undefined };

/** การ์ดทุกใบตามลำดับที่เลือก · ท่าที่ติดไว้แต่ถูกเอาออกจากเมนูแล้ว ยังมีการ์ดของมัน ไม่งั้นตัวเลขรวมไม่ตรง */
export function poseItems(cards: PoseCard[], stats: PoseStats | null, order: PoseOrder): PoseItem[] {
  const sums = new Map(stats?.poses.map((p) => [p.main, p])),
    known = new Set(cards.map((c) => c.name)),
    lost = [...sums.keys()].filter((name) => !known.has(name)).map((name) => ({ name, means: "", mine: true })),
    items = [...cards, ...lost].map((c) => ({ ...c, sum: sums.get(c.name) }));
  if (order === "list") return items;
  return items
    .map((x, i) => ({ x, i }))
    .sort((a, b) => (b.x.sum?.times ?? 0) - (a.x.sum?.times ?? 0) || a.i - b.i)
    .map(({ x }) => x);
}
/** เก็บได้กี่ท่าจากท่าที่มีในโปรแกรม ท่าที่เพิ่มเองไม่นับ ตัวหารจึงคงที่ */
export function collected(items: PoseItem[]) {
  const builtin = items.filter((x) => !x.mine);
  return { got: builtin.filter((x) => x.sum).length, of: builtin.length };
}

const n2 = (n: number) => n.toLocaleString("en-US");
export const countText = (sum: PoseSum | undefined) =>
  sum ? `${n2(sum.times)} ครั้ง จาก ${n2(sum.films)} เรื่อง` : "ยังไม่เจอ";
/** 1 ชั่วโมง 5 นาที */
export function longWords(seconds: number): string {
  const min = Math.round(seconds / 60);
  if (min < 1) return `${Math.round(seconds)} วินาที`;
  const [h, m] = [Math.floor(min / 60), min % 60];
  return [h && `${n2(h)} ชั่วโมง`, m && `${m} นาที`].filter(Boolean).join(" ");
}
