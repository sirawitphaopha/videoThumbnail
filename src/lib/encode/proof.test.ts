/* ใบตรวจเทียบต้นฉบับ (BUGS ข้อ 1212) */
import { expect, it } from "vitest";
import type { ProofRow } from "../api";
import { proofLines, proofWhy } from "./proof";

const row = (item: ProofRow["item"], verdict: ProofRow["verdict"], more: Partial<ProofRow> = {}): ProofRow => ({
  item,
  track: 0,
  lang: "",
  title: "",
  old: 12,
  new: 12,
  verdict,
  ...more,
});

it("แต่ละแถวบอกจำนวนของต้นฉบับกับไฟล์ใหม่พร้อมหน่วย", () => {
  const lines = proofLines([
    row("picture", "whole", { old: 161_172, new: 161_172 }),
    row("sound", "exact", { track: 1, lang: "jpn", title: "5.1", old: 6723, new: 6723 }),
    row("sound", "lost", { track: 2, old: 6723, new: 0 }),
    row("fonts", "left", { new: 0 }),
  ]);
  expect(lines.map((l) => [l.name, l.old, l.now, l.said])).toEqual([
    ["ภาพ", "161,172\u00a0เฟรม", "161,172\u00a0เฟรม", "ครบ"],
    ["เสียง 1", lines[1]!.old, lines[1]!.old, "ตรงทุกไบต์"],
    ["เสียง 2", lines[1]!.old, "—", "ไม่ครบ"],
    ["ฟอนต์", "12\u00a0ไฟล์", "0\u00a0ไฟล์", "ไม่ได้เอามา"],
  ]);
  expect(lines[1]!.old).toBe("1:52:03");
  expect(lines[1]!.more).toBe("ญี่ปุ่น 5.1");
});
it("ชื่อแทร็กที่มีชื่อภาษาอยู่แล้วไม่บอกซ้ำ ไม่รู้ภาษาไม่บอก", () => {
  const names = proofLines([
    row("subs", "exact", { track: 1, lang: "tha", title: "ไทย มีป้าย" }),
    row("subs", "exact", { track: 2, lang: "und", title: "Signs" }),
    row("subs", "exact", { track: 3, lang: "tha" }),
  ]).map((line) => line.more);
  expect(names).toEqual(["ไทย มีป้าย", "Signs", "ไทย"]);
});
it("เทียบไม่ได้ไม่ขึ้นเลขศูนย์ เพราะศูนย์แปลว่าไม่มี", () => {
  const [line] = proofLines([row("subs", "unknown", { track: 1, old: 0, new: 0 })]);
  expect([line!.old, line!.now, line!.said]).toEqual(["—", "—", "เทียบไม่ได้"]);
});
it("ภาพ lossless ตรงทุกจุดภาพ ไม่ใช่ตรงทุกไบต์", () => {
  expect(proofLines([row("picture", "exact")])[0]!.said).toBe("ตรงทุกจุดภาพ");
});
it("ของที่ไม่ครบหรือเทียบไม่ได้เป็นเหตุให้เก็บต้นฉบับ ของที่ตั้งว่าไม่เอาไม่ใช่", () => {
  expect(proofWhy(undefined)).toBeNull();
  expect(proofWhy([row("picture", "whole"), row("fonts", "left"), row("sound", "exact", { track: 1 })])).toBeNull();
  expect(proofWhy([row("subs", "lost", { track: 2 }), row("sound", "unknown", { track: 1 })])).toContain(
    "ซับ 2 เสียง 1 ไม่ครบ",
  );
  expect(proofWhy([row("sound", "unknown", { track: 1 })])).toContain("ยังเทียบเสียง 1");
});
