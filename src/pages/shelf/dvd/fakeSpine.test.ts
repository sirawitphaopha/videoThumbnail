/* สันปลอม สีตัวหนังสืออ่านออกบนทุกพื้น และตัดชื่อยาวไม่ผ่าสระ (BUGS ข้อ 1382) */
import { describe, expect, it } from "vitest";
import { ratio } from "../../../lib/tones/color";
import { fitText, inkOn, shade } from "./fakeSpine";

describe("สันปลอม", () => {
  it("ตัวหนังสืออ่านออกบนทุกสี", () => {
    for (let n = 0; n < 0xffffff; n += 0x1f3a7) {
      const fill = "#" + n.toString(16).padStart(6, "0");
      expect(ratio(fill, inkOn(fill)), fill).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("ผสมสีครบช่วง", () => {
    expect(shade("#204060", 255, 0)).toBe("#204060");
    expect(shade("#204060", 255, 1)).toBe("#ffffff");
    expect(shade("#204060", 0, 0.5)).toBe("#102030");
  });
  it("ชื่อยาวตัดพอดีที่ ไม่เหลือสระลอย", () => {
    // วัดกว้างแบบนับตัวที่กินที่จริง สระบนล่างไม่กินที่
    const wide = (t: string) => t.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, "").length;
    expect(fitText("สั้น", 10, wide)).toBe("สั้น");
    const cut = fitText("ห้องสมุดเที่ยงคืนที่ไม่มีใครปิดไฟ", 9, wide);
    expect(wide(cut)).toBeLessThanOrEqual(9);
    expect("ห้องสมุดเที่ยงคืนที่ไม่มีใครปิดไฟ".startsWith(cut)).toBe(true);
    // ตัวถัดไปในชื่อเต็มต้องไม่ใช่สระหรือวรรณยุกต์ของตัวสุดท้าย
    expect("ห้องสมุดเที่ยงคืนที่ไม่มีใครปิดไฟ"[cut.length]).not.toMatch(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/);
    expect(fitText("ยาว", 0, wide)).toBe("");
  });
});
