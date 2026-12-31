/* ตัวคิดของหน้าต่างดึงข้อมูลจากรหัส (BUGS ข้อ 1424) */
import { describe, expect, it } from "vitest";
import type { JavMeta, Movie } from "../../lib/api";
import { flipAll, flipTo, leftMs, pickFirst, pickOnly, queueOf, undoRows, within } from "./javBatchCalc";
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
  const gaps = () => [row("A-1"), row("A-2", { meta: true }), row(""), row("A-4"), row("A-5", { meta: true })];
  it("Shift เลือกช่วง ข้ามเรื่องที่มีข้อมูลแล้วกับเรื่องที่ไม่มีรหัส", () => expect(on(flipTo(gaps(), 3, 0))).toBe("10010"));
  it("Shift กดปลายช่วงที่เรื่องมีข้อมูลแล้ว เลือกครบทั้งช่วง", () => expect(on(flipTo(gaps(), 4, 0))).toBe("11111"));
  it("กดทีละแถว เลือกเรื่องที่มีข้อมูลแล้วได้", () => expect(on(flipTo(gaps(), 1, null))).toBe("01000"));
  it("ค้นอยู่ ช่องบนหัวตารางมีผลเฉพาะแถวที่เห็น", () => {
    const rows = [row("A-1", { on: true }), row("A-2"), row("A-3"), row("A-4", { on: true })];
    expect(on(within(rows, [1, 2], flipAll))).toBe("1111");
    expect(on(within(rows, [0, 1], flipAll))).toBe("0001");
  });
  it("เลือกเฉพาะที่เจอ เรื่องอื่นไม่เลือก มีข้อมูลครบแล้วเลือกไว้ดึงซ้ำ", () => {
    expect(on(pickOnly([...gaps(), row("A-6", { on: true })], new Set([0, 1, 3])))).toBe("100100");
    expect(on(pickOnly(gaps(), new Set([1, 2, 4])))).toBe("01001");
  });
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

describe("หยุดชั่วคราวกับยกเลิก", () => {
  const rows = (...o: [string, boolean][]) =>
    o.map(([code, on]) => ({ ...row(code, { on }), movie: { id: code, duration: 7200 } as Movie }));
  it("ดึงต่อ ข้ามเรื่องที่จบแล้ว เริ่มที่เรื่องที่ค้าง ตามที่เลือกอยู่ตอนนี้", () => {
    const list = rows(["A-1", true], ["A-2", true], ["A-3", true], ["A-4", false], ["A-5", true]);
    expect(queueOf(list)).toEqual([0, 1, 2, 4]);
    expect(queueOf(list, new Set(["A-1"]))).toEqual([1, 2, 4]);
    expect(queueOf(list, undefined, new Set(["A-3", "A-4"]))).toEqual([2]);
  });
  it("ยกเลิก แถวกลับเป็นแบบก่อนดึง ที่เลือกไว้คงเดิม แถวอื่นไม่แตะ", () => {
    const was = { title: "เดิม" } as unknown as JavMeta;
    const list = rows(["A-1", true], ["A-2", true]).map((r) => ({ ...r, meta: {} as JavMeta, busy: true, err: "x" }));
    const back = undoRows(list, new Map([["A-1", { meta: was, cover: null, code: "A-1" }]]));
    expect(back[0]).toMatchObject({ meta: was, busy: false, err: "", checked: true });
    expect(back[1]).toBe(list[1]);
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
