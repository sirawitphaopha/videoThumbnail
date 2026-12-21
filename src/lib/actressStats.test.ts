/* ตัวคำนวณสถิติของหน้าแดชบอร์ดนักแสดง (BUGS ข้อ 944) */
import { expect, it } from "vitest";
import {
  activeSpan,
  ageAt,
  averageBody,
  bins,
  byLabel,
  CUPS,
  debutAge,
  summary,
  type DashActress,
} from "./actressStats";
import { prefOf } from "../pages/adultdash/JapanMap";

const a = (x: Partial<DashActress>): DashActress => ({ kanji: "A", movies: 1, ...x });
const at = new Date(2026, 11, 21);

it("อายุเต็มปี ยังไม่ถึงวันเกิดปีนี้ลบหนึ่ง", () => {
  expect(ageAt("2000-12-21", at)).toBe(26);
  expect(ageAt("2000-12-22", at)).toBe(25);
  expect(ageAt("", at)).toBeNull();
  expect(ageAt("2000-1-2", at)).toBeNull();
});

it("อายุตอนเดบิวต์ ขาดวันใดวันหนึ่งไม่คิด", () => {
  expect(debutAge(a({ birth: "1996-05-25", debutDate: "2017-07-01" }))).toBe(21);
  expect(debutAge(a({ birth: "1996-05-25" }))).toBeNull();
});

it("ช่วงที่เล่น หลายช่วงเอาต้นสุดถึงท้ายสุด ยังเล่นอยู่ถึงปีนี้", () => {
  expect(activeSpan(a({ periods: ["2013-2016", "2019-2025"] }), 2026)).toEqual([2013, 2025]);
  expect(activeSpan(a({ periods: ["2021-"] }), 2026)).toEqual([2021, 2026]);
  expect(activeSpan(a({ periods: [] }), 2026)).toBeNull();
});

it("นับเป็นช่วง บอกคนที่ไม่มีค่า", () => {
  const b = bins(
    [a({ height: 158 }), a({ height: 161 }), a({ height: 0 })],
    (x) => (x.height ? x.height : null),
    5,
    " cm",
  );
  expect(b.labels).toEqual(["155–159 cm", "160–164 cm"]);
  expect(b.groups.map((g) => g.length)).toEqual([1, 1]);
  expect(b.missing).toBe(1);
  const c = byLabel([a({ cup: "e" }), a({ cup: "" })], (x) => (x.cup ?? "").toUpperCase(), CUPS);
  expect(c.groups[CUPS.indexOf("E")]?.length).toBe(1);
  expect(c.missing).toBe(1);
});

it("การ์ดตัวเลขกับหุ่นเฉลี่ยคิดเฉพาะคนที่มีค่า", () => {
  const list = [
    a({ height: 160, bust: 80, waist: 58, hip: 86, cup: "C", birth: "2000-01-01", movies: 3 }),
    a({ height: 170, bust: 90, waist: 60, hip: 90, cup: "E", movies: 2 }),
  ];
  const s = summary(list, at);
  expect(s.people).toBe(2);
  expect(s.movies).toBe(5);
  expect(s.height).toBe(165);
  expect(s.incomplete).toBe(1);
  const body = averageBody(list);
  expect([body.height, body.bust, body.cup]).toEqual([165, 85, "D"]);
});

it("ชื่อจังหวัดจากบ้านเกิด", () => {
  expect(prefOf("東京都")).toBe("東京");
  expect(prefOf("神奈川県")).toBe("神奈川");
  expect(prefOf("北海道札幌市")).toBe("北海道");
  expect(prefOf("海外")).toBe("");
});
