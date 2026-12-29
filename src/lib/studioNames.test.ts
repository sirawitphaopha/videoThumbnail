import { afterEach, describe, expect, it } from "vitest";
import { setStudios, studioBoth, studioJa, studioKey, studioName, studioWords } from "./studioNames";

afterEach(() => setStudios([]));

describe("ชื่อค่ายสองภาษา", () => {
  it("ญี่ปุ่นกับอังกฤษเป็นค่ายเดียวกัน ขึ้นจอเป็นอังกฤษ", () => {
    setStudios([{ en: "DAS!", ja: "ダスッ！", names: ["ダスッ！", "Das !"] }]);
    expect(studioKey("ダスッ！")).toBe(studioKey("DAS"));
    expect(["ダスッ！", "Das !", "das"].map(studioName)).toEqual(["DAS!", "DAS!", "DAS!"]);
    expect(studioBoth("Das !")).toBe("DAS! (ダスッ！)");
    expect(studioWords("ダスッ！")).toContain("Das !");
  });
  it("ไม่มีชื่ออังกฤษที่ยืนยันได้ ขึ้นชื่อญี่ปุ่นอย่างเดียว", () => {
    setStudios([{ en: "", ja: "痴女ヘブン", names: ["痴女ヘブン", "Bi"] }]);
    expect(studioBoth("Bi")).toBe("痴女ヘブン");
    expect(studioJa("Bi")).toBe("");
  });
  it("ค่ายที่ไม่อยู่ในตารางคงชื่อเดิม ต่างแค่ตัวพิมพ์เป็นค่ายเดียว", () => {
    expect(studioName(" FALENO ")).toBe("FALENO");
    expect(studioKey("Faleno")).toBe(studioKey("FALENO"));
    expect(studioKey("FALENO")).not.toBe(studioKey("Fitch"));
  });
});
