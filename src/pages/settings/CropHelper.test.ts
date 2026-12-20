import { expect, test } from "vitest";
import type { JacketHelp } from "../../lib/api";
import { placeOf } from "./CropHelper";

const nat = { w: 2184, h: 1468 };
const frame = (left: number, right = 2184) => ({ left, right, top: 0, bottom: 1468 });
const help = (p: Partial<JacketHelp>) =>
  ({ kind: "spine", spineX: 1036 / 2184, frontX: 1149 / 2184, posterW: 1035 / 2184, faceX: null, ...p }) as JacketHelp;

test("บอกว่าเส้นตรงท้ายสัน ติดสันมา หรือตัดเข้าปกหน้า กี่จุด (BUGS ข้อ 879.9)", () => {
  expect(placeOf(help({}), nat, frame(1149))).toEqual({ ok: true, text: "เส้นซ้ายตรงท้ายสันพอดี" });
  expect(placeOf(help({}), nat, frame(1139)).text).toBe("ติดสันมา 10 จุด");
  expect(placeOf(help({}), nat, frame(1152)).text).toBe("ตัดเข้าปกหน้าไป 3 จุด");
});

test("ปกไม่มีสัน บอกว่าตรงหน้านักแสดงหรือชิดขอบขวา", () => {
  const h = help({ kind: "noSpine", faceX: 0.2 });
  expect(placeOf(h, nat, frame(437, 1472)).text).toBe("หน้านักแสดงอยู่กลางกรอบแล้ว");
  expect(placeOf(h, nat, frame(1149)).text).toBe("กรอบชิดขอบขวาพอดี");
  expect(placeOf(h, nat, frame(900)).ok).toBe(false);
});
