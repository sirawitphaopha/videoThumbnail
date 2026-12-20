// ตัวตัดบรรทัดไทย วงเล็บกับเครื่องหมายหน้าเลขไม่ค้างตัวเดียวที่ขอบบรรทัด (BUGS ข้อ 835.3 844.3)
import { isValidElement, type ReactNode } from "react";
import { expect, test } from "vitest";
import { keepNodes } from "./thaiText";

/** ข้อความของแต่ละชิ้น รอยต่อระหว่างชิ้นคือที่ที่บรรทัดขาดได้ */
const pieces = (text: string) => {
  let k = 0;
  const textOf = (n: ReactNode): string =>
    isValidElement<{ children: ReactNode }>(n) ? [n.props.children].flat().join("") : String(n);
  return keepNodes(text, () => k++).map(textOf);
};

test("วงเล็บเปิดไม่ค้างท้ายบรรทัด วงเล็บปิดไม่ขึ้นต้นบรรทัด", () => {
  const p = pieces("ใส่ดีเลย์จากคำสั่งไม่ได้ ตั้งเองในโปรแกรมเล่น (เสียง −120 ms, ซับ +500 ms)");
  expect(p.join("")).toBe("ใส่ดีเลย์จากคำสั่งไม่ได้ ตั้งเองในโปรแกรมเล่น (เสียง −120 ms, ซับ +500 ms)");
  expect(p.filter((x) => /[([“]$/.test(x) || /^[)\]”]/.test(x))).toEqual([]);
});

test("เครื่องหมายลบอยู่ติดตัวเลข", () => {
  expect(pieces("เลื่อนเสียง −120 ms").filter((x) => /[−+]$/.test(x))).toEqual([]);
});
