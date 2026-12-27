/* จังหวะเจาะช่องในภาพ mpv ตรงเมนู (BUGS ข้อ 1250) */
import { expect, it } from "vitest";
import { holeSender, sharedHoles, type Hole } from "./mpvHoles";

const menu: Hole = [100, 100, 200, 400, 8],
  left: Hole = [298, 120, 180, 100, 8],
  low: Hole = [298, 180, 180, 160, 8];

/** ตัวส่งกับหน้าจอปลอม paint คือหน้าจอวาดเสร็จหนึ่งรอบ */
const setup = () => {
  const sent: Hole[][] = [];
  let wait: (() => void)[] = [];
  const later = (f: () => void) => void wait.push(f),
    put = holeSender((h) => sent.push(h), later);
  return {
    sent,
    set: put,
    paint: () => {
      const now = wait;
      wait = [];
      now.forEach((f) => f());
    },
  };
};

it("เมนูเพิ่งเปิด ยังไม่เจาะจนกว่าหน้าจอวาดเมนูแล้ว", () => {
  const s = setup();
  s.set([menu]);
  expect(s.sent).toEqual([]);
  s.paint();
  expect(s.sent).toEqual([[menu]]);
});

it("ปิดเมนู ปิดช่องทันที ไม่รอหน้าจอวาด", () => {
  const s = setup();
  s.set([menu]);
  s.paint();
  s.set([]);
  expect(s.sent.at(-1)).toEqual([]);
  s.paint();
  expect(s.sent).toHaveLength(2);
});

it("ย้ายเมนูย่อย เหลือเฉพาะส่วนที่ทับกันก่อน แล้วค่อยเจาะที่ใหม่เต็ม", () => {
  const s = setup();
  s.set([menu, left]);
  s.paint();
  s.set([menu, low]);
  expect(s.sent.at(-1)).toContainEqual([298, 180, 180, 40, 8]);
  expect(s.sent.at(-1)).toContainEqual(menu);
  s.paint();
  expect(s.sent.at(-1)).toEqual([menu, low]);
});

it("เลื่อนผ่านเร็วกว่าหน้าจอวาด ไม่เจาะตรงเมนูย่อยที่หายไปแล้ว", () => {
  const s = setup();
  s.set([left]);
  s.set([]);
  s.paint();
  expect(s.sent).toEqual([]);
});

it("เมนูขยับทุกเฟรม ช่องยังตามได้ ไม่ค้างจนกว่าจะนิ่ง", () => {
  const s = setup();
  s.set([[0, 0, 100, 10, 0]]);
  s.set([[0, 0, 100, 20, 0]]);
  s.paint();
  expect(s.sent.some((h) => h[0]?.[3] === 10)).toBe(true);
  expect(s.sent.at(-1)).toEqual([[0, 0, 100, 20, 0]]);
});

it("ช่องเดิมซ้ำ ไม่สั่งซ้ำ", () => {
  const s = setup();
  s.set([menu]);
  s.paint();
  s.set([[...menu]]);
  s.paint();
  expect(s.sent).toHaveLength(1);
});

it("ช่องที่ไม่ทับกันไม่มีส่วนร่วม", () => {
  expect(sharedHoles([menu], [[900, 900, 10, 10, 0]])).toEqual([]);
});
