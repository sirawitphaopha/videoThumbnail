import { describe, expect, it } from "vitest";
import { textDiff } from "./textDiff";

const show = (a: string, b: string) =>
  textDiff(a, b)
    .map((p) => (p.kind === "same" ? p.text : p.kind === "gone" ? `[-${p.text}]` : `[+${p.text}]`))
    .join("");

describe("textDiff ตัวอักษรที่สองตัวอ่านเห็นต่างกัน (BUGS ข้อ 1509)", () => {
  it("ชี้เฉพาะตัวที่ต่าง", () => {
    expect(show("I'll be back", "l'll be back")).toBe("[-I][+l]'ll be back");
    expect(show("เหมือนกัน", "เหมือนกัน")).toBe("เหมือนกัน");
  });
  it("ตัวเกินกับตัวขาด", () => {
    expect(show("Hello", "Helo")).toBe("Hel[-l]o");
    expect(show("", "ใหม่")).toBe("[+ใหม่]");
  });
  it("วรรณยุกต์ต่างกัน ชี้ทั้งพยัญชนะ ไม่แยกวรรณยุกต์ลอย", () => {
    expect(show("ไม่", "ไม้")).toBe("ไ[-ม่][+ม้]");
  });
  it("ต่อสองข้างกลับได้ข้อความเดิม", () => {
    const [a, b] = ["That's what I\nsaid.", "Thats what l\nsaid, no"];
    const side = (skip: string) =>
      textDiff(a, b)
        .filter((p) => p.kind !== skip)
        .map((p) => p.text)
        .join("");
    expect([side("neu"), side("gone")]).toEqual([a, b]);
  });
});
