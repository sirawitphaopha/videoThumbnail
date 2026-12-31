import { describe, expect, it } from "vitest";
import { fitNames } from "./fitName";

describe("fitNames ย่อชื่อเรื่องให้ Windows รับ (BUGS ข้อ 1505)", () => {
  const long = "Interstellar ".repeat(20).trim();

  it("สั้นอยู่แล้วไม่แตะ", () => {
    expect(fitNames("D:\\หนัง", ["ก", "ข"], 20)).toEqual(["ก", "ข"]);
  });

  it("สองเรื่องยาว รวมกันแล้วไม่เกินที่อยู่ที่รับได้", () => {
    const dir = "D:\\หนัง\\ชุดใหญ่";
    const out = fitNames(dir, [long, long], 30);
    expect(dir.length + 1 + out.join("").length + 30).toBeLessThanOrEqual(259);
    expect(out[0]).toMatch(/Interstellar$/);
  });

  it("เรื่องสั้นไม่โดนตัด เรื่องยาวได้ที่ที่เหลือ", () => {
    const [short, cut = ""] = fitNames("D:\\", ["Dune", long], 30);
    expect(short).toBe("Dune");
    expect(cut.length).toBeGreaterThan(180);
  });

  it("ไม่ตัดกลางอีโมจิ", () => {
    const [out = ""] = fitNames("D:\\", ["🎬".repeat(200)], 0);
    expect(out.length % 2).toBe(0);
  });

  it("โฟลเดอร์ยาวมาก ยังเหลือชื่อพอรู้เรื่อง", () => {
    expect(fitNames("D:\\" + "x".repeat(250), ["Interstellar.2014"], 10)[0]).toBe("Interstellar");
  });
});
