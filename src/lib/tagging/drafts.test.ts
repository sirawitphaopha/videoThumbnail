import { expect, test } from "vitest";
import type { TagSpan } from "../api";
import { addDraft, asSpan, dropDraft, fitDraft, NOTHING, pickIn, type Draft } from "./drafts";

const draft = (id: string, a: number, b: number): Draft => ({ id, from: a, to: b, r: { a, b } }),
  ids = (p: { drafts: readonly Draft[] }) => p.drafts.map((d) => d.id),
  three = [draft("x", 0, 10), draft("y", 20, 30), draft("z", 40, 50)].reduce((p, d) => addDraft(p, d, []), NOTHING);

test("สร้างสามช่วง อยู่ครบสามช่วง เลือกช่วงล่าสุด", () => {
  expect(ids(three)).toEqual(["x", "y", "z"]);
  expect(three.sel).toBe("z");
});

test("เลือกช่วงอื่นหรือไม่เลือกอะไร ช่วงใหม่ยังอยู่ครบ", () => {
  expect(ids(pickIn(three, "x", []))).toEqual(["x", "y", "z"]);
  expect(pickIn(three, null, [])).toEqual({ sel: null, drafts: three.drafts });
});

test("ช่วงใหม่ที่ใส่การกระทำไปแล้ว เลือกช่วงอื่นแล้วไม่ค้างซ้ำ", () => {
  const act: TagSpan = { ...asSpan(draft("a", 40, 50), "act"), name: "Kissing" };
  expect(ids(pickIn(three, "x", [act]))).toEqual(["x", "y"]);
  expect(ids(pickIn(three, "z", [act])), "ยังเลือกอยู่ ใส่ต่อได้หลายอย่าง").toEqual(["x", "y", "z"]);
});

const ends = (p: { drafts: readonly Draft[] }) => p.drafts.map((d) => [d.from, d.to, d.r!.a, d.r!.b]);

test("ลากทับช่วงใหม่เดิม ช่วงล่าสุดชนะ ช่วงเดิมหดมาชนขอบพอดี", () => {
  expect(ids(addDraft(three, draft("w", 15, 35), [])), "คลุมมิดหายไป").toEqual(["x", "z", "w"]);
  expect(ends(addDraft(three, draft("w", 25, 45), []))).toEqual([
    [0, 10, 0, 10],
    [20, 25, 20, 25],
    [45, 50, 45, 50],
    [25, 45, 25, 45],
  ]);
});

test("ลากคาดกลาง ช่วงเดิมแบ่งเป็นสอง เลขไม่ซ้ำกัน", () => {
  const cut = addDraft(three, draft("w", 23, 26), []);
  expect(ends(cut).slice(1, 3)).toEqual([
    [20, 23, 20, 23],
    [26, 30, 26, 30],
  ]);
  expect(new Set(ids(cut)).size).toBe(5);
});

test("ลากปลายไปทับช่วงข้าง ๆ ช่วงข้าง ๆ หด · ยังไม่รู้เฟรมไม่ตัดใคร", () => {
  const grown = fitDraft(three, "y", { from: 5, to: 30, r: { a: 5, b: 30 } });
  expect(ends(grown)[0]).toEqual([0, 5, 0, 5]);
  expect(addDraft(three, { id: "w", from: 5, to: 45, r: null }, []).drafts).toHaveLength(4);
});

test("ขยับขอบแก้เฉพาะช่วงนั้น เอาออกเฉพาะช่วงนั้น", () => {
  const moved = fitDraft(three, "y", { from: 21, to: 29, r: { a: 21, b: 29 } });
  expect(moved.drafts.map((d) => d.from)).toEqual([0, 21, 40]);
  expect(dropDraft(three, "y")).toEqual({ sel: "z", drafts: [three.drafts[0], three.drafts[2]] });
  expect(dropDraft(three, "z").sel).toBeNull();
  expect(dropDraft(three, "z", "ใส่ท่าแล้ว").sel).toBe("ใส่ท่าแล้ว");
});
