/* ตัวค้นของหน้าต่างดึงข้อมูล (BUGS ข้อ 1447) */
import { describe, expect, it } from "vitest";
import type { Movie } from "../../lib/api";
import { englishToThai } from "../../lib/thaiSearch";
import { findRows } from "./javBatchFind";

const rows = ["ABC-12", "ABC-123", "XYZ-900", "FC2-PPV-4820182", "FC2-PPV-1111111", ""].map((code) => ({
  code,
  movie: { name: code ? `${code.replace("-", " ")} 1080p` : "งานวันเกิด 2024" } as Movie,
}));
const find = (q: string) => findRows(rows, q).shown;

describe("ค้นในหน้าต่างดึงข้อมูล", () => {
  it("รหัสที่ตรงทั้งตัว ไม่ได้รหัสที่ยาวกว่ามาด้วย", () => expect(find("abc-12")).toEqual([0]));
  it("พิมพ์ยังไม่ครบก็เจอ", () => expect(find("ABC-1")).toEqual([0, 1]));
  it("ไม่สนขีดกับเว้นวรรค", () => expect(find("abc 123")).toEqual([1]));
  it("รหัสที่มีเว้นวรรค ทุกคำต้องอยู่ในเรื่องเดียวกัน", () => expect(find("FC2 PPV 4820182")).toEqual([3]));
  it("วางหลายรหัส คั่นด้วยเว้นวรรค จุลภาค หรือบรรทัดใหม่", () => {
    expect(find("ABC-12 XYZ-900")).toEqual([0, 2]);
    expect(find("ABC-12,ABC-123\nXYZ-900")).toEqual([0, 1, 2]);
  });
  it("บอกรหัสที่ไม่มีในตาราง", () =>
    expect(findRows(rows, "ABC-12 NOPE-7")).toEqual({ shown: [0], lost: ["NOPE-7"], used: "" }));
  it("เรื่องที่แกะรหัสไม่ได้ ค้นจากชื่อไฟล์", () => expect(find("วันเกิด")).toEqual([5]));
  it("ลืมสลับแป้น บอกคำที่ใช้ค้นจริง", () =>
    expect(findRows(rows, englishToThai("xyz"))).toEqual({ shown: [2], lost: [], used: "xyz" }));
});
