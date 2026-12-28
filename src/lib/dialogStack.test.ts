import { afterEach, expect, test } from "vitest";
import { dialogStack, isCovered } from "./dialogStack";

/** กล่องปลอม รู้แค่ว่าข้างในมีอะไร */
const box = (...inside: unknown[]): HTMLElement => {
  const me = {
    contains: (x: unknown): boolean => x === me || inside.some((i) => i === x || (i as typeof me).contains?.(x)),
  };
  return me as unknown as HTMLElement;
};
afterEach(() => void (dialogStack.length = 0));

test("หน้าต่างที่โดนทับ แถบเลื่อนข้างในไม่ขึ้น ทั้งแบบเปิดข้างในและเปิดแยกกัน", () => {
  const [low, high] = [box(), box()],
    upper = box(high),
    lower = box(low, upper);
  dialogStack.push(lower);
  expect(isCovered(low)).toBe(false);
  dialogStack.push(upper);
  expect([isCovered(low), isCovered(high)]).toEqual([true, false]);
  const apart = box();
  dialogStack.push(apart);
  expect([isCovered(low), isCovered(high)]).toEqual([true, true]);
});

test("ของที่ไม่ได้อยู่ในหน้าต่างไหน ให้กฎเดิมตัดสิน", () => {
  dialogStack.push(box());
  expect(isCovered(box())).toBe(false);
});
