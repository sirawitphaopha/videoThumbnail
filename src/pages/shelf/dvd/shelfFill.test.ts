/* จังหวะเติมสันลงกล่องเปล่า (BUGS ข้อ 1434.2) */
import { expect, it } from "vitest";
import { Fill } from "./shelfFill";

/** เติมจนครบ ได้จำนวนวินาที */
function secs(total: number, dt: number): number {
  const f = new Fill();
  let done = 0,
    t = 0;
  while (done < total) {
    done += f.take(dt, total);
    t += dt;
  }
  return t;
}
it("กี่ใบก็ครบทั้งจอในราวหนึ่งวินาที จอเร็วหรือช้าใช้เวลาเท่ากัน", () => {
  for (const n of [300, 900, 1800]) for (const dt of [1 / 144, 1 / 60, 1 / 30]) expect(secs(n, dt)).toBeCloseTo(0.9, 1);
});
it("ชั้นที่มีไม่กี่ใบ ครบเร็วกว่านั้น", () => expect(secs(12, 1 / 60)).toBeLessThan(0.2));
