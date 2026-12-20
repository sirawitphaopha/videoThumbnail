/* จัดประวัติที่อ่านจากเว็บก่อนแสดงและบันทึก (BUGS ข้อ 911) */
import { expect, it } from "vitest";
import { tidyProfile } from "./actressProfileFmt";
import type { ActressProfile } from "./api";
import { englishReading } from "./kana";

it("แท็กที่เขียนติดกันแยกเป็นทีละแท็ก ชื่ออื่นที่ซ้ำชื่อหลักหายไป", () => {
  const p = tidyProfile({
    kanji: "田中花",
    tags: ["美乳、レズ", "レズ"],
    aliases: ["田中花 (Tanaka Hana)", "はな (Hana)"],
    aliasNotes: [
      { name: "田中花", kana: "", roman: "Tanaka Hana", note: "" },
      { name: "はな", kana: "", roman: "Hana", note: "" },
    ],
  } as unknown as ActressProfile);
  expect(p.tags).toEqual(["美乳", "レズ"]);
  expect(p.aliases).toEqual(["はな (Hana)"]);
  expect(p.aliasNotes?.map((a) => a.name)).toEqual(["はな"]);
});

it("อ่านนามสกุลต่างแต่ชื่อต้นตรง ตัวอ่านยังเว้นวรรคให้", () => {
  expect(englishReading("ゆきやちなみ", "Yukitani Chinami", "")).toBe("Yukiya Chinami");
  expect(englishReading("ななせありす", "Nanase Alice", "")).toBe("Nanase Alice");
  expect(englishReading("ゆきやちなみ", "Tanaka Hana", "")).toBe("Yukiyachinami");
});
