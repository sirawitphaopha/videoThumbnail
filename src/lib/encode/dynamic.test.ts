import { expect, it } from "vitest";
import type { EncodeItem } from "../api";
import type { DynamicRow } from "../api/dynamic";
import { dynamicLines, hasDynamic, hintText, lineText } from "./dynamic";

const row = (patch: Partial<DynamicRow>): DynamicRow => ({
  kind: "dv",
  name: "Dolby Vision 8.1",
  fate: "keep",
  why: "",
  ...patch,
});
const film = (id: string, dv: string, plus = false) =>
  ({ id, source: { video: { dv, plus } } }) as unknown as EncodeItem;
const disc = row({ name: "Dolby Vision 7 FEL", fate: "convert81", why: "แปลงเป็นโปรไฟล์ 8.1 ชั้นเสริมถูกตัดออก" });
const gone = row({ kind: "plus", name: "HDR10+", fate: "drop", why: "ยังไม่ได้ลองกับ VVenC" });

it("ป้ายสั้นบอกว่าเก็บ แปลง หรือหาย", () => {
  expect([row({}), row({ name: "Dolby Vision 5" }), disc, gone, row({ fate: "drop" })].map(hintText)).toEqual([
    "DV 8.1",
    "DV 5",
    "DV 8.1",
    "ไม่มี HDR10+",
    "ไม่มี DV",
  ]);
  expect(hintText(row({ kind: "plus", name: "HDR10+" }))).toBe("HDR10+");
});

it("บรรทัดเต็มอ่านจบในตัว", () => {
  expect(lineText(row({}))).toBe("เก็บ Dolby Vision 8.1 ไว้ทุกเฟรม");
  expect(lineText(disc)).toBe("Dolby Vision 7 FEL แปลงเป็นโปรไฟล์ 8.1 ชั้นเสริมถูกตัดออก");
  expect(lineText(gone)).toBe("HDR10+ ไม่ไปด้วยเพราะยังไม่ได้ลองกับ VVenC");
});

it("เรื่องที่ไม่มีข้อมูลนี้ไม่ถูกถามและไม่ทำให้ต้องรอ", () => {
  const plain = film("ก", ""),
    dolby = film("ข", "8.1");
  expect([plain, dolby, film("ค", "", true), { id: "ง" } as EncodeItem].map(hasDynamic)).toEqual([
    false,
    true,
    true,
    false,
  ]);
  expect(dynamicLines([plain], () => undefined)).toEqual([]);
  expect(dynamicLines([plain, dolby], () => undefined)).toBeNull();
});

it("หลายเรื่องเหตุเดียวกันรวมเป็นบรรทัดเดียว", () => {
  const items = [film("ก", "8.1"), film("ข", "8.1"), film("ค", "7.6", true)],
    rows: Record<string, DynamicRow[]> = { ก: [row({})], ข: [row({})], ค: [disc, gone] };
  expect(dynamicLines(items, (x) => rows[x.id])?.map((l) => l.text)).toEqual([
    "2 เรื่อง เก็บ Dolby Vision 8.1 ไว้ทุกเฟรม",
    `1 เรื่อง ${lineText(disc)}`,
    `1 เรื่อง ${lineText(gone)}`,
  ]);
});
