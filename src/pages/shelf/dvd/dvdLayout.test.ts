/* จัดกล่องลงชั้น ครอปรูปปกให้แต่ละด้าน และป้ายค่ายสองบรรทัด (BUGS ข้อ 1382) */
import { describe, expect, it } from "vitest";
import { arrange, DIVIDER, PITCH, SIGN } from "./dvdLayout";
import { crop } from "./dvdModel";
import { twoLines } from "./dvdSign";
import { nearest } from "./dvdStage";

const many = (s: string, n: number) => Array<string>(n).fill(s);

describe("จัดกล่องลงชั้น", () => {
  it("ทุกกล่องมีที่ ไม่ทับกัน ไม่เลยขอบชั้น", () => {
    const { slots, rows } = arrange([...many("ก", 23), ...many("ข", 1), ...many("ค", 60)], 40);
    expect(slots.map((s) => s.index)).toEqual([...Array(84).keys()]);
    for (const [i, s] of slots.entries()) {
      expect(s.x - PITCH / 2).toBeGreaterThanOrEqual(0);
      expect(s.x + PITCH / 2).toBeLessThanOrEqual(40.0001);
      const p = slots[i - 1];
      if (p && p.row === s.row) expect(s.x - p.x).toBeGreaterThanOrEqual(PITCH - 0.0001);
      if (p) expect(s.row - p.row).toBeLessThanOrEqual(1);
    }
    expect(rows).toBe((slots.at(-1)?.row ?? 0) + 1);
  });

  it("กลุ่มที่ล้นไปแถวใหม่มีป้ายซ้ำ จำนวนบนป้ายเป็นของทั้งกลุ่ม", () => {
    const { signs } = arrange(many("ก", 30), 20);
    expect(signs.length).toBeGreaterThan(1);
    expect(signs.every((s) => s.label === "ก" && s.count === 30)).toBe(true);
    expect(signs.map((s) => s.row)).toEqual([...signs.keys()]);
    expect(signs.every((s) => s.x === 0)).toBe(true);
  });

  it("ป้ายไม่เคยอยู่ท้ายแถวโดยไม่มีกล่องตามหลัง", () => {
    for (let w = 5; w < 60; w += 0.37) {
      const { slots, signs } = arrange([...many("ก", 7), ...many("ข", 3), "ค", "ง", ...many("จ", 9)], w);
      for (const s of signs)
        expect(slots.some((b) => b.row === s.row && Math.abs(b.x - s.x - DIVIDER - PITCH / 2) < 1e-6)).toBe(true);
    }
  });

  it("กลุ่มที่มีกล่องใบเดียว ป้ายยังกว้างพออ่าน และไม่ทับป้ายถัดไป", () => {
    const { signs } = arrange(["ก", "ข", "ค", ...many("ง", 9)], 60);
    for (const [i, s] of signs.entries()) {
      const next = signs[i + 1];
      expect(s.width).toBeGreaterThanOrEqual(SIGN - 1e-6);
      if (next?.row === s.row) expect(s.x + s.width).toBeLessThanOrEqual(next.x + 1e-6);
      expect(s.x + s.width).toBeLessThanOrEqual(60);
    }
  });

  it("ไม่แบ่งกลุ่ม ไม่มีป้าย · ชั้นว่างมีศูนย์แถว · แคบกว่ากล่องก็จบ", () => {
    expect(arrange(many("", 5), 100).signs).toEqual([]);
    expect(arrange([], 100).rows).toBe(0);
    expect(arrange(many("ก", 3), 0.5).rows).toBe(3);
  });
});

describe("ส่วนของรูปปกแต่ละด้าน", () => {
  const spread = { spine: { x: 0.4744, w: 0.0513 }, front: { x: 0.5257, w: 0.4743 } };
  it("ปกกาง หลัง สัน หน้า ต่อกันพอดีเต็มใบ", () => {
    const [b, s, f] = (["back", "spine", "front"] as const).map((k) => crop(spread, k, 800 / 538));
    expect(b).toEqual([0, 0, 0.4744, 1]);
    expect((s?.[0] ?? 0) + (s?.[2] ?? 0)).toBeCloseTo(f?.[0] ?? 0, 6);
    expect((f?.[0] ?? 0) + (f?.[2] ?? 0)).toBeCloseTo(1, 6);
  });
  it("แผ่นเป็นวงกลมไม่เบี้ยว ชิดบนของปกหน้า", () => {
    const r = 800 / 538,
      [x, y, w, h] = crop(spread, "disc", r) ?? [0, 0, 0, 0];
    expect(w * r).toBeCloseTo(h, 6);
    expect(y + h).toBeCloseTo(1, 6);
    expect(x).toBeCloseTo(0.5257, 6);
    // ปกหน้าอย่างเดียวที่กว้างกว่าสูง ตัดข้างแทน อยู่กลาง
    const [x2, , w2, h2] = crop({ spine: null, front: { x: 0, w: 1 } }, "disc", 1.5) ?? [0, 0, 0, 0];
    expect(w2 * 1.5).toBeCloseTo(h2, 6);
    expect(x2).toBeCloseTo((1 - w2) / 2, 6);
  });
  it("รูปที่มีแต่ปกหน้า ไม่มีด้านหลังกับสัน", () => {
    const only = { spine: null, front: { x: 0, w: 1 } };
    expect(crop(only, "back", 0.7)).toBeNull();
    expect(crop(only, "spine", 0.7)).toBeNull();
  });
});

it("ป้ายสองบรรทัดแบ่งใกล้กลาง ชื่อครบทุกคำ", () => {
  expect(twoLines("Blue Harbor Film")).toEqual(["Blue", "Harbor Film"]);
  expect(twoLines("Lumi Pictures")).toEqual(["Lumi", "Pictures"]);
  expect(twoLines("Prestige")).toEqual(["Prestige"]);
  // ชื่อญี่ปุ่นไม่มีเว้นวรรค แบ่งหลังจุดคั่น
  expect(twoLines("青空フィルム・アネックス")).toEqual(["青空フィルム・", "アネックス"]);
});

it("หมุนกลับทางที่สั้นที่สุด", () => {
  expect(nearest(6, 0.42)).toBeCloseTo(0.42 + Math.PI * 2, 6);
  expect(nearest(0.3, 0.42)).toBeCloseTo(0.42, 6);
  expect(nearest(-7, 0)).toBeCloseTo(-Math.PI * 2, 6);
});
