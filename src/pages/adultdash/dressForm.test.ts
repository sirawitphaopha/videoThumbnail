/* หุ่นผู้หญิง (BUGS ข้อ 1328) ยืดหดตรงกับสัดส่วนของแต่ละคน */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import meta from "../../../public/models/woman/woman.json";
import type { DashActress } from "../../lib/actressStats";
import { shaped } from "./dressForm";

const { got, levels } = meta;
const person = (p: Partial<DashActress>) => p as DashActress;
/** ท่อกลมรัศมี 10 cm แทนลำตัว ห่างแกนไม่ถึงช่วงแขน */
const tube = new THREE.CylinderGeometry(10, 10, got.height, 24, 158, true).translate(0, got.height / 2, 0);

/** รัศมีของท่อที่ความสูงหนึ่ง หลังยืดหดตามคนนั้น */
function radius(p: Partial<DashActress>, y: number): number {
  const pos = shaped(tube, person(p), meta).getAttribute("position");
  let best = [Infinity, 0];
  for (let i = 0; i < pos.count; i++) {
    const off = Math.abs(pos.getY(i) - y);
    if (off < (best[0] ?? 0)) best = [off, Math.hypot(pos.getX(i), pos.getZ(i))];
  }
  return best[1] ?? 0;
}

describe("หุ่นผู้หญิง", () => {
  it("คนที่สัดส่วนเท่าโมเดล รูปร่างไม่เปลี่ยน", () => {
    for (const at of Object.values(levels)) expect(radius(got, at * got.height)).toBeCloseTo(10, 3);
  });

  it("สะโพกใหญ่ขึ้นหนึ่งในสิบ หนาขึ้นที่สะโพก อกเท่าเดิม", () => {
    const wide = { ...got, hip: got.hip * 1.1 };
    expect(radius(wide, levels.hip * got.height)).toBeCloseTo(11, 1);
    expect(radius(wide, levels.bust * got.height)).toBeCloseTo(10, 1);
  });

  it("คนสูงกว่าแต่รอบเท่ากัน สูงขึ้นโดยรอบไม่ขยายตาม", () => {
    const tall = { ...got, height: got.height * 1.1 };
    expect(radius(tall, levels.waist * tall.height)).toBeCloseTo(10, 0);
  });
});
