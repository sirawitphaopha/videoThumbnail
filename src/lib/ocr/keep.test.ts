import { describe, expect, it, vi } from "vitest";
import type { OcrRow } from "./state";

vi.mock("../api", () => ({ ocrApi: {} }));
const { pack, unpack } = await import("./keep");

const row = (n: number, text = ""): OcrRow =>
  ({
    item: { n },
    state: text ? "done" : "wait",
    text,
    line: null,
    edited: false,
    names: [],
    ok: false,
    error: null,
  }) as unknown as OcrRow;
const texts = (rows: OcrRow[]) => rows.map((r) => `${r.item.n}${r.state}${r.text}`);

describe("งาน OCR ที่ทำค้าง (BUGS ข้อ 1509)", () => {
  it("อ่านไปสองภาพแล้วปิด เปิดใหม่ได้สองภาพนั้นคืน ที่เหลือยังรออ่าน", () => {
    const kept = pack({ rows: [row(1, "ก"), row(2, "ข"), row(3)], total: 3 }, 7);
    const back = unpack([row(1), row(2), row(3)], kept);
    expect(texts(back!.rows)).toEqual(["1doneก", "2doneข", "3wait"]);
    expect(back!.gone).toEqual([]);
  });
  it("ภาพที่ลบออกแล้วไม่กลับมา บอกลำดับให้ฝั่ง Rust ลบตาม", () => {
    const kept = pack({ rows: [row(1, "ก"), row(3, "ค")], total: 3 }, 7);
    const back = unpack([row(1), row(2), row(3)], kept);
    expect(texts(back!.rows)).toEqual(["1doneก", "3doneค"]);
    expect(back!.gone).toEqual([1]);
  });
  it("จำนวนภาพไม่ตรงหรือยังไม่ได้อ่าน ไม่ใช้", () => {
    expect(unpack([row(1)], pack({ rows: [row(1, "ก"), row(2)], total: 2 }, 7))).toBeNull();
    expect(pack({ rows: [row(1)], total: 1 }, 7)).toBeNull();
    expect(unpack([row(1)], null)).toBeNull();
  });
});
