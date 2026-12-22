import { describe, expect, it, vi } from "vitest";

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
const { dayLabel, dayOf, orderByDay, splitDays } = await import("./shelfDays");

const L = [
  { id: "ก", d: "2021-12-07" },
  { id: "ข", d: "" },
  { id: "ค", d: "2022-01-01" },
  { id: "ง", d: "2021-12-07" },
  { id: "จ", d: "2020-02-29" },
];
const ids = (l: typeof L) => l.map((x) => x.id).join("");

describe("แบ่งคลังตามวันวางขาย (BUGS ข้อ 1024)", () => {
  it("ใหม่ไปเก่า วันเดียวกันคงลำดับเดิม ไม่มีวันอยู่ท้าย", () => {
    expect(ids(orderByDay(L, (x) => x.d, false))).toBe("คกงจข");
  });
  it("เก่าไปใหม่ ไม่มีวันยังอยู่ท้าย", () => {
    expect(ids(orderByDay(L, (x) => x.d, true))).toBe("จกงคข");
  });
  it("ตัดเป็นช่วงครบทุกเรื่อง ไม่ซ้ำไม่หาย", () => {
    const g = splitDays(
      orderByDay(L, (x) => x.d, false),
      (x) => x.d,
    );
    expect(g.map((x) => [x.day, x.items.length])).toEqual([
      ["2022-01-01", 1],
      ["2021-12-07", 2],
      ["2020-02-29", 1],
      ["", 1],
    ]);
  });
  it("หัวข้อบอกวันในสัปดาห์ถูก รวมปีอธิกสุรทิน", () => {
    const now = new Date(2026, 11, 22);
    expect(dayLabel("2021-12-07", now)).toBe("อังคาร 7 ธ.ค. 2021");
    expect(dayLabel("2020-02-29", now)).toBe("เสาร์ 29 ก.พ. 2020");
    expect(dayLabel("2026-12-22", now)).toBe("วันนี้");
    expect(dayLabel("2026-12-21", now)).toBe("เมื่อวานนี้");
    expect(dayLabel("", now)).toBe("ยังไม่มีวันวางขาย");
  });
  it("วันที่ไม่ครบถือว่าไม่มีวัน", () => {
    expect([dayOf("2021-12-07"), dayOf("2021-12"), dayOf(undefined)]).toEqual(["2021-12-07", "", ""]);
  });
});
