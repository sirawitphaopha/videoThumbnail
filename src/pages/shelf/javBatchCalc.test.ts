/* ตัวคิดของหน้าต่างดึงข้อมูลจากรหัส (BUGS ข้อ 1424) */
import { describe, expect, it } from "vitest";
import type { JavMeta, Movie } from "../../lib/api";
import { flipAll, flipTo, leftMs, pickFirst } from "./javBatchCalc";
import type { Row } from "./useJavBatch";

const row = (code: string, o: { meta?: boolean; on?: boolean; secs?: number } = {}): Row => ({
  movie: { duration: o.secs ?? 7200 } as Movie,
  code,
  confidence: "exact",
  checked: !!o.on,
  busy: false,
  meta: o.meta ? ({} as JavMeta) : null,
  err: "",
  tags: [],
  cover: null,
  coverBusy: false,
});
const on = (rows: Row[]) => rows.map((r) => (r.checked ? 1 : 0)).join("");

describe("เลือกเรื่องที่จะดึง", () => {
  const mixed = () => [row("A-1", { meta: true }), row("A-2", { on: true }), row(""), row("A-4"), row("A-5")];
  it("หัวตาราง มีเรื่องที่เลือกอยู่กดครั้งเดียวล้างหมด", () => expect(on(flipAll(mixed()))).toBe("00000"));
  it("หัวตาราง กดอีกครั้งเลือกเฉพาะเรื่องที่มีรหัสและยังไม่มีข้อมูล", () => expect(on(flipAll(flipAll(mixed())))).toBe("01011"));
  it("หัวตาราง ทุกเรื่องมีข้อมูลแล้ว เลือกทั้งหมดไว้ดึงซ้ำ", () =>
    expect(on(flipAll([row("A-1", { meta: true }), row("A-2", { meta: true })]))).toBe("11"));
  it("Shift เลือกทั้งช่วง ไล่ขึ้นก็ได้", () => {
    const rows = [row("A-1"), row("A-2"), row("A-3"), row("A-4")];
    expect(on(flipTo(rows, 2, 0))).toBe("1110");
    expect(on(flipTo(rows, 0, 2))).toBe("1110");
    expect(on(flipTo(rows, 1, null))).toBe("0100");
  });
  it("Shift เอาออกทั้งช่วงตามแถวที่กด", () =>
    expect(on(flipTo([row("A-1", { on: true }), row("A-2", { on: true }), row("A-3", { on: true })], 1, 0))).toBe(
      "001",
    ));
  it("เลือก n เรื่องแรก ข้ามเรื่องที่มีข้อมูล ไม่มีรหัส และตัวอย่างหนัง ล้างของเดิม", () => {
    const rows = [
      row("A-1", { meta: true }),
      row("A-2"),
      row(""),
      row("A-4", { secs: 30 }),
      row("A-5"),
      row("A-6", { on: true }),
    ];
    expect(on(pickFirst(rows, 2))).toBe("010010");
    expect(on(pickFirst(rows, 99))).toBe("010011");
  });
});

describe("เวลาที่เหลือ", () => {
  it("ยังไม่มีเรื่องที่จบ ไม่เดา", () => expect(leftMs([], 9, 3000)).toBe(0));
  it("เรื่องแรกเร็วกว่าปกติ ไม่เอามาเฉลี่ย", () => expect(leftMs([5000, 20000, 20000], 4, 0)).toBe(80000));
  it("หักเวลาที่เรื่องนี้ใช้ไปแล้ว เกินค่าเฉลี่ยไม่ติดลบ", () => {
    expect(leftMs([20000, 20000], 2, 5000)).toBe(35000);
    expect(leftMs([20000, 20000], 1, 50000)).toBe(0);
  });
  it("ดูแค่ห้าเรื่องหลัง", () => expect(leftMs([1, 90000, 10000, 10000, 10000, 10000, 10000], 1, 0)).toBe(10000));
});
