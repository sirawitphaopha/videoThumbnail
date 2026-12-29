import { describe, expect, it } from "vitest";
import type { JavMeta, Movie } from "../../lib/api";
import { setStudios } from "../../lib/studioNames";
import { NO_STUDIO, OTHER, shelfLabels, sortByStudio, studioLabels } from "./studioSort";

/** [รหัส ค่าย วันออก] */
const lib = (rows: [string, string, string?][]) => {
  const all = rows.map(([code]) => ({ id: code, name: code }) as Movie),
    jav = Object.fromEntries(
      rows.map(([code, studio, releaseDate = ""]) => [code, { code, studio, releaseDate } as JavMeta]),
    );
  return { all, jav };
};
const BIG: [string, string][] = [
  ["B-10", "Beta"],
  ["B-9", "Beta"],
  ["B-1", "beta"],
  ["A-2", "Alpha"],
  ["A-1", "Alpha"],
  ["A-3", "Alpha"],
];

describe("เรียงตามค่าย", () => {
  it("ค่ายใหญ่ก่อน ในค่ายตามรหัสแบบเลข ค่ายเล็กกับไม่รู้ค่ายอยู่ท้าย", () => {
    const { all, jav } = lib([["N-1", ""], ["Z-1", "Zed"], ["C-1", "Cee"], ...BIG]);
    expect(sortByStudio(all, all, jav).map((m) => m.id)).toEqual([
      "A-1",
      "A-2",
      "A-3",
      "B-1",
      "B-9",
      "B-10",
      "C-1",
      "Z-1",
      "N-1",
    ]);
  });
  it("ค่ายเดียวกันคนละตัวพิมพ์หรือคนละภาษาได้ป้ายเดียว ใช้แบบที่เจอบ่อย", () => {
    setStudios([{ en: "MOODYZ", ja: "ムーディーズ", names: ["ムーディーズ", "MOODYZ"] }]);
    const { all, jav } = lib([...BIG, ["M-1", "ムーディーズ"], ["M-2", "ムーディーズ"], ["M-3", "MOODYZ"]]);
    const label = studioLabels(all, jav);
    expect(new Set(all.filter((m) => m.id.startsWith("B")).map(label))).toEqual(new Set(["Beta"]));
    expect(new Set(all.filter((m) => m.id.startsWith("M")).map(label))).toEqual(new Set(["MOODYZ"]));
    setStudios([]);
  });
  it("กรองเหลือเรื่องเดียว ค่ายใหญ่ยังขึ้นชื่อตัวเอง ค่ายเล็กไปรวมกัน", () => {
    const { all, jav } = lib([...BIG, ["C-1", "Cee"], ["Z-1", "Zed"], ["N-1", ""]]);
    const pick = all.filter((m) => ["A-1", "Z-1", "N-1"].includes(m.id));
    expect(shelfLabels(pick, all, jav, "studio")).toEqual(["Alpha", OTHER, NO_STUDIO]);
  });
  it("ค่ายเล็กค่ายเดียวไม่ถูกเรียกว่าค่ายอื่น", () => {
    const { all, jav } = lib([...BIG, ["C-1", "Cee"]]);
    expect(shelfLabels(all.slice(-1), all, jav, "studio")).toEqual(["Cee"]);
  });
  it("เรียงตามวันออกคั่นด้วยปี เรียงแบบอื่นไม่มีป้าย", () => {
    const { all, jav } = lib([
      ["A-1", "Alpha", "2024-05-17"],
      ["A-2", "Alpha", ""],
    ]);
    expect(shelfLabels(all, all, jav, "release")).toEqual(["2024", "ไม่รู้ปีที่ออก"]);
    expect(shelfLabels(all, all, jav, "name-asc")).toEqual(["", ""]);
  });
});
