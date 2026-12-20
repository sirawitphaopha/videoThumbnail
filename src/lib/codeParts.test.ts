import { describe, expect, it } from "vitest";
import { codeParts } from "./codeParts";

const codes = (s: string) =>
  codeParts(s)
    .filter((x) => x.code)
    .map((x) => x.text);

describe("หารหัสหนังในข้อความ", () => {
  it("รหัสปนกับคำไทยและในชื่อไฟล์", () => {
    expect(codes("จับคู่ปก SDJS-370 แล้ว")).toEqual(["SDJS-370"]);
    expect(codes("CAWB-023.jpg")).toEqual(["CAWB-023"]);
    expect(codes("FC2-PPV-4926693 กับ 300MIUM-123")).toEqual(["FC2-PPV-4926693", "300MIUM-123"]);
  });
  it("คำเทคนิคที่หน้าตาคล้ายรหัส ไม่นับ", () => {
    expect(codes("UTF-16 ISO-8859 AC-3 H-264 MPEG-4")).toEqual([]);
  });
  it("ต่อกลับแล้วได้ข้อความเดิมครบ", () => {
    const s = "ดึง SSIS-001 กับ ABW-312 แล้ว";
    expect(
      codeParts(s)
        .map((x) => x.text)
        .join(""),
    ).toBe(s);
  });
});
