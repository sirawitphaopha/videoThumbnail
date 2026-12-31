import { describe, expect, it } from "vitest";
import { addToast, type ToastLike } from "./toastList";

const ok = (n: number): ToastLike => ({ kind: "ok", title: "สำเร็จ " + n });
const bad = (n: number): ToastLike => ({ kind: "bad", title: "พลาด " + n });
const put = (...all: ToastLike[]) => all.reduce<ToastLike[]>((l, t) => addToast(l, t), []);
const names = (l: ToastLike[]) => l.map((t) => t.title);

describe("addToast แถบแจ้งเต็มแล้วทิ้งแถบไหน (BUGS ข้อ 1506)", () => {
  it("แถบแดงยังอยู่หลังสำเร็จห้าเรื่องติดกัน", () => {
    expect(names(put(bad(1), ok(1), ok(2), ok(3), ok(4), ok(5)))).toEqual(["พลาด 1", "สำเร็จ 3", "สำเร็จ 4", "สำเร็จ 5"]);
  });

  it("พลาดหกเรื่อง เห็นครบทุกเรื่อง และแถบสำเร็จที่มาใหม่ยังขึ้น", () => {
    const l = put(...[1, 2, 3, 4, 5, 6].map(bad), ok(1));
    expect(names(l)).toEqual([1, 2, 3, 4, 5, 6].map((n) => "พลาด " + n).concat("สำเร็จ 1"));
  });

  it("ไม่ขึ้นเกินแปดแถบ", () => {
    expect(put(...Array.from({ length: 12 }, (_, i) => bad(i)))).toHaveLength(8);
  });

  it("ผิดพลาดข้อความเดิมซ้ำ เหลือแถบเดียว · สำเร็จซ้ำยังนับแยก", () => {
    expect(put(bad(1), bad(1), bad(1))).toHaveLength(1);
    expect(put(ok(1), ok(1))).toHaveLength(2);
  });

  it("key เดียวกันแทนแถบเดิม", () => {
    const a: ToastLike = { kind: "info", title: "10%", key: "job" };
    expect(names(put(a, { ...a, title: "20%" }))).toEqual(["20%"]);
  });
});
