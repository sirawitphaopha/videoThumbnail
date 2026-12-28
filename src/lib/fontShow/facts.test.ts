import { expect, it } from "vitest";
import { groupOf, unpackCodes } from "./facts";

const FACTS = import.meta.glob<{ codes: string }>("./facts/*.json", { eager: true, import: "default" });
/** เครื่องหมายบอกเสียงวรรณยุกต์ Unicode จัดไว้กับจู้อิน แต่เป็นเครื่องหมายจริง */
const TONE = new Set([0x2ea, 0x2eb]);

// อักษรที่ Unicode บอกว่าเป็นของภาษาใดภาษาหนึ่ง หรือเป็นตัวเลข ห้ามตกไปอยู่แท็บเครื่องหมาย (BUGS ข้อ 1311)
it.each(Object.entries(FACTS))("%s แท็บเครื่องหมายไม่มีอักษรของภาษาไหนปน", (_, { codes }) => {
  const lost = unpackCodes(codes).filter(
    (c) =>
      groupOf(c).id === "sym" &&
      !TONE.has(c) &&
      /[^\p{Script=Common}\p{Script=Inherited}\p{Script=Unknown}]|\p{Nd}/u.test(String.fromCodePoint(c)),
  );
  expect(lost.map((c) => c.toString(16)).join(" ")).toBe("");
});

it("ตัวเลขกับเครื่องหมายของภาษาไหนอยู่แท็บภาษานั้น", () => {
  const at = (c: number) => groupOf(c).id;
  expect([0xe53, 0x969, 0xbe9, 0x661, 0x60c, 0x1cbb].map(at)).toEqual(["thai", "deva", "taml", "arab", "arab", "geor"]);
  expect([0x33, 0xa9, 0xe3f].map(at)).toEqual(["num", "sym", "sym"]);
});
