/* กล่องที่เลื่อนออกจากชั้นไม่ทะลุกล่องอื่นในทุกจังหวะ (BUGS ข้อ 1403.1) มองจากด้านบนของชั้น */
import { expect, it } from "vitest";
import { PITCH } from "./dvdLayout";
import { CASE } from "./dvdModel";
import { capOf, pullPose } from "./pullPose";

type P = [number, number];
function corners(slot: number, t: number): P[] {
  const { x, z, yaw } = pullPose(t),
    [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  return (
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as P[]
  ).map(([a, b]) => {
    const [u, v] = [(a * CASE.w) / 2, (b * CASE.d) / 2];
    return [slot * PITCH + x + u * c + v * s, z - u * s + v * c];
  });
}
/** เนื้อซ้อนกันลึกกี่เซนติเมตร ไม่เกินศูนย์คือไม่ชน */
function overlap(a: P[], b: P[]): number {
  let least = Infinity;
  for (const q of [a, b])
    q.forEach((p, i) => {
      const n = q[(i + 1) % 4]!,
        [nx, nz] = [n[1] - p[1], p[0] - n[0]],
        len = Math.hypot(nx, nz),
        on = (r: P[]) => r.map(([x, z]) => (x * nx + z * nz) / len),
        [i1, i2] = [on(a), on(b)];
      least = Math.min(least, Math.min(Math.max(...i1), Math.max(...i2)) - Math.max(Math.min(...i1), Math.min(...i2)));
    });
  return least;
}
const near = Array.from({ length: 24 }, (_, i) => i - 12).filter(Boolean);

it("ดึงออกหนึ่งใบ ไม่ทะลุกล่องข้าง ๆ ที่เสียบอยู่ ทุกจังหวะ", () => {
  for (let t = 0; t <= 1; t += 0.01)
    for (const k of near) expect(overlap(corners(0, t), corners(k, 0)), `t ${t} ช่อง ${k}`).toBeLessThan(0.03);
});
it("ใบใหม่ออกระหว่างใบเก่ากลับ ไม่ทะลุกันถ้าไม่เกินที่กติกาให้", () => {
  for (const k of near)
    for (let old = 0; old <= 1; old += 0.02)
      for (let t = 0; t <= capOf(k * PITCH, old); t += 0.02)
        expect(overlap(corners(0, old), corners(k, t)), `ห่าง ${k} เก่า ${old} ใหม่ ${t}`).toBeLessThan(0.03);
});
