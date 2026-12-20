import { isValidElement } from "react";
import { describe, expect, it } from "vitest";
import { keepNodes } from "./thaiText";

/** ข้อความของกล่องที่ห้ามตัดบรรทัดข้างใน */
const locked = (text: string) => {
  let key = 0;
  return keepNodes(text, () => key++)
    .filter(isValidElement<{ children: string }>)
    .map((node) => node.props.children);
};

describe("ผูกตัวเลขกับคำข้าง ๆ", () => {
  it.each(["−", "–", "+", "-"])("เครื่องหมาย %s อยู่ในกล่องเดียวกับตัวเลข บรรทัดไม่ขาดระหว่างกัน", (sign) => {
    expect(locked(`(เสียง ${sign}120 ms)`).join("|")).toContain(`${sign}120 ms`);
  });

  it("เลขไม่มีเครื่องหมาย ล็อกเฉพาะคำที่ติดเลข ไม่ล็อกทั้งวลี", () => {
    expect(locked("ผู้ทำแนะนำราว 256")).toEqual(["ราว 256"]);
  });
});
