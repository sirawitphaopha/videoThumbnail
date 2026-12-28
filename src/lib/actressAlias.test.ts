import { afterEach, expect, it } from "vitest";
import { actressIs, aliasesOf, aliasKey, filmsByPerson, setActressAliases, setAliasMeta } from "./actressAlias";
import type { JavMeta } from "./api";
import { getActressPhoto } from "./javMeta";

const film = (id: string, romaji: string, aliases: string[]) =>
  ({ movieId: id, actresses: [{ name: romaji, romaji, kanji: "", aliases }] }) as unknown as JavMeta;
const names = (n: string) => aliasesOf(n).map((a) => a.name);

afterEach(() => {
  setAliasMeta({});
  setActressAliases(undefined);
});

// กลับมาหน้านักแสดงไม่ไล่ทั้งคลังใหม่ แต่ข้อมูลเปลี่ยนต้องได้ผลใหม่ (BUGS ข้อ 1329)
it("ถามชื่อเดิมซ้ำได้ผลชิ้นเดิม ข้อมูลเรื่องหรือชื่อที่ตั้งเองเปลี่ยนได้ผลใหม่", () => {
  setAliasMeta({ a: film("a", "Kurimiya Futaba", ["Mochino Yogi"]) });
  const first = aliasesOf("Kurimiya Futaba");
  expect(first.map((a) => a.name)).toEqual(["Mochino Yogi"]);
  expect(aliasesOf("Kurimiya Futaba")).toBe(first);
  expect(names("Unknown Person")).toEqual([]);

  setAliasMeta({ a: film("a", "Kurimiya Futaba", ["Mochino Yogi", "Shitara Yuuhi"]) });
  expect(names("Kurimiya Futaba")).toEqual(["Mochino Yogi", "Shitara Yuuhi"]);

  setActressAliases({ "Kurimiya Futaba": ["Sato Hana"] });
  expect(aliasesOf("Kurimiya Futaba")).toContainEqual({ name: "Sato Hana", manual: true });
});

it("ไล่เรื่องรอบเดียวได้เท่ากับถามทีละคน", () => {
  const map = {
    a: film("a", "Kurimiya Futaba", ["Mochino Yogi"]),
    b: film("b", "Mochino Yogi", []),
    c: film("c", "Sato Hana", []),
  };
  setAliasMeta(map);
  const films = Object.values(map),
    by = filmsByPerson(films, (m) => m.actresses);
  for (const n of ["Kurimiya Futaba", "mochino yogi", "Sato Hana", "ไม่มีคนนี้"])
    expect(by.get(aliasKey(n)) ?? []).toEqual(films.filter((m) => m.actresses.some((a) => actressIs(a, n))));
  expect(by.get(aliasKey("Mochino Yogi"))).toHaveLength(2);
  // ไล่เรื่องละครั้งเดียว ไม่คูณกับจำนวนนักแสดง
  let asked = 0;
  filmsByPerson(films, (m) => (asked++, m.actresses));
  expect(asked).toBe(films.length);
});

it("รูปหาเจอด้วยทุกชื่อของคนเดียวกัน และเปลี่ยนตามกลุ่มชื่อใหม่", () => {
  const photos = { "Mochino Yogi": "y.jpg", "Sato Hana": "" };
  expect(getActressPhoto(photos, "Kurimiya Futaba")).toBeUndefined();
  setAliasMeta({ a: film("a", "Kurimiya Futaba", ["Mochino Yogi"]) });
  expect(getActressPhoto(photos, "kurimiya futaba")).toBe("y.jpg");
  expect(getActressPhoto(photos, "Sato Hana")).toBeUndefined();
  expect(getActressPhoto(photos, "")).toBeUndefined();
});
