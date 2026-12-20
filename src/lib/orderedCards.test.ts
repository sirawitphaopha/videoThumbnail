import { describe, expect, it } from "vitest";
import { readyOnes } from "./orderedCards";

describe("รูปในการ์ดขึ้นเรียงจากบนลงล่าง", () => {
  it("ใบล่างรูปมาก่อน ต้องรอใบบน", () => {
    expect(readyOnes([true, false, true, true], false)).toEqual([true, false, false, false]);
  });
  it("ครบทุกใบ ขึ้นทุกใบ", () => {
    expect(readyOnes([true, true], false)).toEqual([true, true]);
  });
  it("รอเกินเวลาแล้ว ใบที่ครบขึ้นได้เลย ใบที่ยังไม่ครบรอต่อ", () => {
    expect(readyOnes([false, true, true], true)).toEqual([false, true, true]);
  });
});
