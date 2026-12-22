/* เทสป้ายบอกว่าชื่อที่เว็บเขียนต่างกันเพราะอะไร (BUGS ข้อ 1035.1 1035.2) ชื่อจริงจากคลังทดสอบ */
import { describe, expect, it } from "vitest";
import type { Actress, ActressProfile, SiteBook } from "./api";
import { castTags, heaviest, knownNames } from "./castTags";
import { readsAs } from "./kanjiReading";
import { nameSound } from "./nameSound";
import { nameTag } from "./nameTag";

const web = (romaji: string, aliases: string[] = []): Actress => ({ name: romaji, romaji, kanji: "", aliases });
const real = (kanji: string, kana: string, known: [string, string][] = []) => ({
  kanji,
  kana,
  known: known.map(([name, k]) => ({ name, kana: k, roman: "", note: "" })),
});

describe("เสียงของชื่อ", () => {
  it("สะกดคนละระบบได้เสียงเดียวกัน", () => {
    for (const [a, b] of [
      ["Shirato", "Sirato"],
      ["Hazuki", "Hatzuki"],
      ["Kujo", "Kujou"],
      ["Luna", "Runa"],
      ["Jun", "Zyun"],
    ] as const)
      expect(nameSound(a)).toBe(nameSound(b));
  });
  it("คนละเสียงไม่ยุบรวมกัน", () => expect(nameSound("Kagari")).not.toBe(nameSound("Hanakari")));
});

describe("อ่านจากคันจิชุดนี้ได้ไหม", () => {
  it("เสียงจริงกับเสียงที่เว็บเลือกผิด อ่านได้ทั้งคู่ ไม่สนลำดับ", () => {
    expect(readsAs("辻真希", "Tsuji Maki")).toBe(true);
    expect(readsAs("辻真希", "Tsujishin Nozomi")).toBe(true);
    expect(readsAs("花狩まい", "Mai Hanakari")).toBe(true);
  });
  it("เสียงขุ่นกลางชื่อ ตัวซ้ำ และเสียงซ้ำตรงรอยต่อ", () => {
    expect(readsAs("佐々木夏菜", "Sasaki Kana")).toBe(true);
    expect(readsAs("里中亜矢子", "Satonaka Ayako")).toBe(true);
    expect(readsAs("小梅", "Koume")).toBe(true);
  });
  it("ชื่อคนอื่นอ่านไม่ได้", () => {
    expect(readsAs("乙葉カレン", "Natsuai Azusa")).toBe(false);
    expect(readsAs("辻真希", "Tsuji")).toBe(false);
  });
});

describe("ป้ายของชื่อ", () => {
  const cases: [string, string | null, Actress, ReturnType<typeof real>][] = [
    ["ตรง สลับลำดับก็ตรง", "same", web("Maki Tsuji"), real("辻真希", "つじまき")],
    ["เสียงยาวเขียนเต็ม", "spell", web("Kujou Michiru"), real("九条みちる", "くじょうみちる")],
    ["ชื่อฝรั่งเขียนตามภาษาเขา", "spell", web("June Lovejoy"), real("ジューン・ラブジョイ", "じゅーんらぶじょい")],
    ["ชื่อท่อนเดียวไม่ใช่ชื่อติดกัน", "same", web("Sachiko"), real("佐知子", "さちこ")],
    ["ชื่อฝรั่งในข้อยกเว้น", "spell", web("Julia Yoshine"), real("吉根ゆりあ", "よしねゆりあ")],
    ["ท่อนที่เหลือไม่ตรง ข้อยกเว้นไม่ช่วย", "other", web("Julia Tanaka"), real("吉根ゆりあ", "よしねゆりあ")],
    ["ชื่อติดกันไม่เว้นวรรค", "spell", web("Imamurahinano"), real("今村日那乃", "いまむらひなの")],
    ["ประวัติบอกว่าเคยใช้ชื่อนี้", "alias", web("Saigusa Rei"), real("児玉れな", "こだまれな", [["三枝れい", "さえぐされい"]])],
    ["JavLibrary บอกชื่อเดิมไว้เอง", "alias", web("Fujita Yuzu", ["Fujita Kozue"]), real("藤田こずえ", "ふじたこずえ")],
    [
      "เปลี่ยนชื่อแล้วเว็บอ่านชื่อใหม่ผิดอีกที",
      "alias",
      web("Kirika Yuuri"),
      real("桐山結羽", "きりやまゆうは", [["桐香ゆうり", "とうかゆうり"]]),
    ],
    ["คันจิเดียวกันเลือกเสียงผิด", "misread", web("Tsujishin Nozomi"), real("辻真希", "つじまき")],
    ["ต่างตัวเดียวและคันจิอ่านแบบนั้นไม่ได้", "typo", web("Minasuki Hikaru"), real("皆月ひかる", "みなづきひかる")],
    ["หาที่มาไม่เจอ", "other", web("Natsuai Azusa"), real("乙葉カレン", "おとはかれん")],
    ["ไม่มีคานะบอกไม่ได้", null, web("Natsuai Azusa"), real("乙葉カレン", "")],
    ["ชื่อในวงการเป็นตัวอังกฤษ", "same", web("AIKA"), real("AIKA", "あいか")],
  ];
  for (const [name, want, a, b] of cases) it(name, () => expect(nameTag(a, b)).toBe(want));
});

describe("ป้ายทั้งเรื่อง", () => {
  const star = (kanji: string, kana: string, dmmId = 0): Actress => ({
    name: kanji,
    kanji,
    romaji: "",
    kana,
    dmmId,
    aliases: [],
  });
  const book = (sites: Record<string, Actress[]>) =>
    ({
      code: "A-1",
      errs: {},
      sites: Object.fromEntries(Object.entries(sites).map(([s, actresses]) => [s, { meta: { actresses } }])),
    }) as unknown as SiteBook;
  const none = knownNames({});

  it("หลายคนในเรื่องเดียว จับคู่ถูกคนแม้เรียงคนละลำดับ", () => {
    const b = book({
      FANZA: [star("辻真希", "つじまき"), star("九条みちる", "くじょうみちる")],
      JavLibrary: [web("Kujou Michiru"), web("Tsujishin Nozomi")],
    });
    expect(castTags(b, none)["JavLibrary"]).toEqual(["spell", "misread"]);
    expect(heaviest(castTags(b, none)["JavLibrary"])).toBe("misread");
  });
  it("ชื่อฝรั่งกับชื่อที่ไม่มีโรมันไม่แย่งคนอื่น", () => {
    const b = book({
      libredmm: [star("ジューン・ラブジョイ", "じゅーんらぶじょい"), star("辻真希", "つじまき")],
      "r18.dev": [web("Maki Tsuji"), web("June Lovejoy")],
      Jav321: [web(""), web("June Lovejoy"), web("Maki Tsuji")],
    });
    expect(castTags(b, none)["r18.dev"]).toEqual([null, "spell"]);
    expect(castTags(b, none)["Jav321"]).toEqual([null, "spell", null]);
  });
  it("ชื่อในวงการเป็นตัวอังกฤษ หาชื่อเก่าในประวัติเจอ", () => {
    const old = {
      url: "1",
      kanji: "MIYABI",
      kana: "みやび",
      roman: "",
      aliasNotes: [{ name: "緑川みやび", kana: "みどりかわみやび", roman: "", note: "" }],
    };
    const b = book({ libredmm: [star("MIYABI", "みやび")], JavLibrary: [web("Midorikawa Miyabi")] });
    expect(castTags(b, knownNames({ a: old as unknown as ActressProfile }))["JavLibrary"]).toEqual(["alias"]);
  });
  it("เหลือหลายคนจับคู่ไม่ได้ ไม่เดา", () => {
    const b = book({
      FANZA: [star("辻真希", "つじまき"), star("九条みちる", "くじょうみちる")],
      JavLibrary: [web("Natsuai Azusa"), web("Ichika Nenne")],
    });
    expect(castTags(b, none)["JavLibrary"]).toEqual(["unknown", "unknown"]);
  });
  it("ไม่มีเว็บไหนให้คำอ่าน บอกว่าเทียบไม่ได้", () =>
    expect(castTags(book({ JavLibrary: [web("Kagari Mai")] }), none)).toEqual({ JavLibrary: ["unknown"] }));
  it("ชื่ออื่นที่ตรงสองคนไม่ใช้", () => {
    const p = (url: string, kanji: string) =>
      ({
        url,
        kanji,
        kana: "",
        roman: "",
        aliasNotes: [{ name: "美咲", kana: "みさき", roman: "", note: "" }],
      }) as unknown as ActressProfile;
    expect(knownNames({ a: p("1", "甲"), b: p("2", "乙") }).get("美咲")).toEqual([]);
  });
});
