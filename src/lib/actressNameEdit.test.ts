/* แก้ชื่อนักแสดงทั้งคลัง (BUGS ข้อ 1437) ชื่อสมมติทั้งหมด */
import { expect, it } from "vitest";
import { movedPatch, nameProblems, namesNow, readingCheck, romanFrom, takenBy, tidyNames } from "./actressNameEdit";
import type { Actress, ActressProfile } from "./api";

const act = (romaji: string, kanji = "", kana = ""): Actress => ({ name: romaji, romaji, kanji, kana, aliases: [] });

it("เติมช่องจากข้อมูลหนังก่อน ที่ขาดใช้จากประวัติ", () => {
  expect(namesNow("Mihon Hana", [act("Mihon Hana"), act("Mihon Hana", "見本花", "みほんはな")], {})).toEqual({
    old: { roman: "Mihon Hana", kanji: "見本花", kana: "みほんはな" },
    start: { roman: "Mihon Hana", kanji: "見本花", kana: "みほんはな" },
  });
  const p = { kanji: "見本花", kana: "みほんはな", roman: "Mihon Hana", aliasNotes: [] } as unknown as ActressProfile;
  expect(namesNow("Mihon Hana", [act("Mihon Hana")], { "Mihon Hana": p })).toEqual({
    old: { roman: "Mihon Hana", kanji: "", kana: "" },
    start: { roman: "Mihon Hana", kanji: "見本花", kana: "みほんはな" },
  });
  expect(namesNow("Mihon Hana", [], {})).toBeNull();
});

it("บอกช่องที่กรอกผิด", () => {
  expect(nameProblems({ roman: " ", kanji: "", kana: "" })).toHaveProperty("roman");
  expect(nameProblems({ roman: "見本", kanji: "", kana: "見本" })).toMatchObject({
    roman: expect.any(String),
    kana: expect.any(String),
  });
  expect(nameProblems({ roman: "Mihon Hana", kanji: "見本花", kana: "ミホン はな" })).toEqual({});
});

it("แปลงคำอ่านเป็นชื่อโรมัน แบ่งนามสกุลจากช่องว่างหรือจากชื่อเดิม", () => {
  expect(romanFrom({ roman: "", kanji: "早田花子", kana: "はやた はなこ" })).toBe("Hayata Hanako");
  expect(romanFrom({ roman: "Soda Hanako", kanji: "早田花子", kana: "はやたはなこ" })).toBe("Hayata Hanako");
  expect(romanFrom({ roman: "", kanji: "大場優子", kana: "オオバ ユウコ" })).toBe("Oba Yuko");
  expect(romanFrom({ roman: "", kanji: "小梅花", kana: "こうめ はな" })).toBe("Koume Hana");
  expect(romanFrom({ roman: "", kanji: "", kana: "はやたはなこ" })).toBe("Hayatahanako");
});

it("บอกว่าคำอ่านกับชื่อโรมันตรงกันไหม", () => {
  const n = { roman: "Hayata Hanako", kanji: "早田花子", kana: "はやたはなこ" };
  expect(readingCheck(n)).toBe("same");
  expect(readingCheck({ ...n, roman: "Soda Hanako" })).toBe("differs");
  expect(readingCheck({ ...n, roman: "Hayatahanako" })).toBe("joined");
  expect(readingCheck({ ...n, roman: "Hana", kana: "はな" })).toBe("same");
  expect(readingCheck({ ...n, kana: "" })).toBeNull();
  expect(readingCheck({ roman: "MIHON", kanji: "MIHON", kana: "みほん" })).toBeNull();
  expect(tidyNames({ ...n, kana: "はやた はなこ" })).toEqual(n);
});

it("ชื่อโรมันชนกับคนอื่นที่คันจิต่าง", () => {
  const all = [act("Mihon Hana", "見本華"), act("Mihon Hana", "見本花")];
  const old = { roman: "Mihonn Hana", kanji: "見本花", kana: "" };
  expect(takenBy({ roman: "Mihon Hana", kanji: "見本花", kana: "" }, old, all)).toBe("見本華");
  expect(takenBy({ roman: "Mihon Hana", kanji: "見本華", kana: "" }, old, all)).toBe("");
});

it("รูป คนที่ชอบ ชื่ออื่น ย้ายไปชื่อใหม่ ของคนอื่นไม่เปลี่ยน", () => {
  const cur = {
    aliases: { "Old Name": ["Nick"], Other: ["Old Name", "X"] },
    photos: { "Old Name": "a/old.jpg", Other: "b.jpg" },
    favs: ["Old Name", "Other"],
  };
  expect(movedPatch(cur, "Old Name", "New Name", [["a/old.jpg", "a/new.jpg"]])).toEqual({
    javActressAliases: { "New Name": ["Nick"], Other: ["New Name", "X"] },
    javActressPhotos: { "New Name": "a/new.jpg", Other: "b.jpg" },
    javFavActresses: ["New Name", "Other"],
  });
});
