/* เทสตัวนับอักษรญี่ปุ่นกับพจนานุกรมคันจิ (BUGS ข้อ 1037 1037.1) */
import { describe, expect, it } from "vitest";
import DIC from "./kanjidic.tsv?raw";
import MORE from "./kanji-more.tsv?raw";
import THAI from "./kanji-thai.tsv?raw";
import type { JavMeta } from "./api";
import { countChars, kindOf, totalOf } from "./charCount";
import { charFinder, parseKanji } from "./kanjiDict";
import { nameParts } from "./kanjiReading";
import { showSound } from "./nameSound";

const movie = (code: string, titleOrig: string, ...names: string[]) =>
  ({
    movieId: code + titleOrig,
    code,
    titleOrig,
    actresses: names.map((kanji) => ({ kanji, name: kanji, romaji: "", aliases: [] })),
  }) as unknown as JavMeta;

describe("นับอักษร", () => {
  const t = countChars([
    movie("A-1", "花の中の花", "花狩まい", "佐々木夏菜"),
    movie("a-1", "花の中の花", "花狩まい"),
    movie("A-2", "ノート", "花狩まい（花子）"),
    movie("A-3", "English only"),
  ]);
  const of = (c: string) => t.chars.get(c);
  it("ชื่อเรื่องนับทุกตัว รหัสเดียวกันหลายไฟล์นับครั้งเดียว", () => {
    expect(of("の")).toMatchObject({ titles: 2, names: [], codes: ["A-1"] });
    expect(of("花")?.titles).toBe(2);
    expect(t.movies).toBe(2);
  });
  it("นักแสดงคนเดียวเล่นหลายเรื่องนับครั้งเดียว ไม่รวมชื่อในวงเล็บ", () => {
    expect(of("花")?.names).toEqual(["花狩まい"]);
    expect(of("子")).toBeUndefined();
    expect(t.people).toBe(2);
    expect(totalOf(of("花"))).toBe(3);
  });
  it("ฮิรางานะกับคาตาคานะแยกกัน ตัวซ้ำกับขีดเสียงยาวนับด้วย อังกฤษไม่นับ", () => {
    expect([of("の")?.titles, of("ノ")?.titles, of("々")?.names.length, of("ー")?.titles]).toEqual([2, 1, 1, 1]);
    expect(of("E")).toBeUndefined();
    expect(["漢", "あ", "ア", "・", "、", "A"].map(kindOf)).toEqual(["kanji", "hira", "kata", null, null, null]);
  });
});

describe("พจนานุกรม", () => {
  const dict = parseKanji(DIC, "flower\tดอกไม้\nhunt\tล่า\n");
  const find = (q: string) => {
    const hit = charFinder(q);
    return [...dict.values()].filter((k) => hit(k.char, k)).map((k) => k.char);
  };
  it("ครบทุกตัวของ KANJIDIC2 ไม่มีตัวซ้ำ", () => expect(dict.size).toBe(13108));
  it("ข้อมูลของตัวหนึ่งครบ", () =>
    expect(dict.get("狩")).toMatchObject({
      strokes: 9,
      on: ["シュ"],
      nanori: ["かり"],
      en: ["hunt", "raid", "gather"],
      th: ["ล่า"],
    }));
  it("ค้นได้ด้วยตัวอักษร โรมัน คานะ ไทย และอังกฤษทั้งคำ", () => {
    expect(find("花狩")).toEqual(["花", "狩"]);
    expect(find("kari")).toContain("狩");
    expect(find("かり")).toContain("狩");
    expect(find("ดอกไม้")).toContain("花");
    expect(find("flower")).toContain("花");
    expect(find("flow")).not.toContain("花");
  });
  it("คำในวงเล็บของความหมายอังกฤษไม่นับเป็นคำค้น 乙 radical (no. 5)", () => expect(find("no")).not.toContain("乙"));
  it("คำแปลไทยทุกคำมีความหมายอังกฤษคู่กันในพจนานุกรม และเป็นภาษาไทย", () => {
    const en = new Set([...dict.values()].flatMap((k) => k.en));
    const rows = THAI.trim()
      .split("\n")
      .map((l) => l.split("\t"));
    expect(rows.filter(([a, b]) => !en.has(a!) || !/[\u0e00-\u0e7f]/.test(b ?? ""))).toEqual([]);
    expect(new Set(rows.map((x) => x[0])).size).toBe(rows.length);
  });
  it("คันจิหายากที่ KANJIDIC2 ไม่ให้ความหมาย ได้ความหมายจากที่อื่นพร้อมบอกที่มา", () => {
    const full = parseKanji(DIC, THAI, MORE);
    expect(full.get("仯")).toMatchObject({ from: "kun", en: [], th: ["เล็ก"] });
    expect(full.get("乴")).toMatchObject({ from: "cedict", en: ["to grasp"] });
    expect(full.get("狩")?.from).toBeUndefined();
    const rows = MORE.trim()
      .split("\n")
      .slice(1)
      .map((l) => l.split("\t"));
    // ทุกแถวเป็นตัวที่พจนานุกรมหลักไม่มีความหมาย ไม่ซ้ำ และมีภาษาไทย
    expect(
      rows.filter(([c, , , th]) => !dict.has(c!) || dict.get(c!)!.en.length || !/[\u0e00-\u0e7f]/.test(th ?? "")),
    ).toEqual([]);
    expect(new Set(rows.map((r) => r[0])).size).toBe(rows.length);
    expect([...full.values()].filter((k) => !k.th.length).length).toBe(2724 - rows.length);
  });
  it("คานะค้นด้วยเสียงได้", () => {
    const hit = charFinder("no");
    expect(["の", "ノ", "な"].map((c) => hit(c, undefined))).toEqual([true, true, false]);
  });
});

describe("เสียงที่ใช้ในชื่อ", () => {
  const read = (jp: string, roman: string) => nameParts(jp, roman).map((x) => x.text + showSound(x.sound));
  it("แยกเสียงทีละตัว รวมเสียงขุ่นกับตัวซ้ำ", () => {
    expect(read("花狩まい", "Kagari Mai")).toEqual(["花ka", "狩gari", "まいmai"]);
    expect(read("花狩まい", "Mai Hanakari")).toEqual(["花hana", "狩kari", "まいmai"]);
    expect(read("佐々木", "Sasaki")).toEqual(["佐sa", "々sa", "木ki"]);
  });
  it("ชื่อโรมันที่ไม่ได้มาจากคันจิชุดนี้ ไม่บอกเสียง", () => expect(read("花狩まい", "Iwasa Mei")).toEqual(["花", "狩", "まい"]));
  it("แสดงเป็นเฮปเบิร์น", () =>
    expect(["si", "tuzi", "tyu", "zyun", "huzi", "syu"].map(showSound)).toEqual([
      "shi",
      "tsuji",
      "chu",
      "jun",
      "fuji",
      "shu",
    ]));
});
