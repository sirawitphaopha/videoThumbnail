/* ข้อความบอกผลนำเข้า .nfo ต้องตรงกับที่ทำจริง (BUGS ข้อ 1518) */
import { describe, expect, it } from "vitest";
import type { JavMeta } from "./api";
import { allNfo, oneNfo } from "./nfoSay";

const one = (filled: number, fresh = false) => oneNfo({ meta: { code: "ABC-001" } as JavMeta, filled, fresh });
const all = (fresh: number, filled: number, same: number, bad: string[] = []) =>
  allNfo({ metas: [], fresh, filled, same, bad });

describe("ผลนำเข้า .nfo", () => {
  it("เรื่องเดียวบอกว่าเติมกี่ช่อง หรือไม่มีอะไรให้เติม", () => {
    expect(one(3).title).toContain("3 ช่อง");
    expect(one(0)).toMatchObject({ kind: "info", title: "ไม่มีช่องว่างให้เติมจาก .nfo" });
    expect(one(0, true)).toMatchObject({ kind: "ok", title: "อ่าน .nfo แล้ว" });
  });
  it("ทั้งคลังนับเฉพาะเรื่องที่เปลี่ยน", () => {
    expect(all(1, 2, 5)).toMatchObject({ kind: "ok", title: "นำเข้า .nfo แล้ว 3 เรื่อง" });
    expect(all(0, 0, 5)).toMatchObject({ kind: "info", detail: "ครบอยู่แล้ว ไม่เปลี่ยน 5" });
    expect(all(0, 0, 0).title).toBe("ไม่พบไฟล์ .nfo ข้างไฟล์หนัง");
  });
  it("มีไฟล์อ่านไม่ได้ เตือนพร้อมตัวอย่างไม่เกินสาม", () => {
    const r = all(1, 0, 0, ["ก", "ข", "ค", "ไฟล์ที่สี่"]);
    expect(r.kind).toBe("warn");
    expect(r.detail).toContain("อ่านไม่ได้ 4 เช่น ก · ข · ค");
    expect(r.detail).not.toContain("ไฟล์ที่สี่");
  });
});
