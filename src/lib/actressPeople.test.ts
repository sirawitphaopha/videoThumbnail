/* คนเดียวหลายชื่อกับคนละคนชื่อตรงกัน (BUGS ข้อ 985.1) */
import { afterEach, expect, it } from "vitest";
import { actressIs, aliasKey, canonName, setAliasMeta, setAliasProfiles } from "./actressAlias";
import type { Actress, ActressProfile, JavMeta } from "./api";
import { actressLabel } from "./javMeta";

const act = (romaji: string, kanji = "", more: Partial<Actress> = {}): Actress => ({
  name: romaji,
  romaji,
  kanji,
  aliases: [],
  ...more,
});
const films = (...list: Actress[]) =>
  setAliasMeta(Object.fromEntries(list.map((a, i) => [String(i), { actresses: [a] } as unknown as JavMeta])));
const mashiro = {
  x: {
    kanji: "真白みのり",
    kana: "ましろみのり",
    roman: "Mashiro Minori",
    url: "https://m/actress1.html",
    aliasNotes: [{ name: "白鳥えみか", kana: "しらとりえみか", roman: "Shiratori Emika", note: "" }],
  } as unknown as ActressProfile,
};
afterEach(() => {
  setAliasMeta({});
  setAliasProfiles({});
});

it("เปลี่ยนชื่อในวงการ รายชื่ออื่นของมินนาโนรวมให้ ชื่อหลักคือชื่อที่มีมากเรื่องสุด", () => {
  const old = act("Shiratori Emika", "白鳥えみか");
  const now = act("Mashiro Minori", "真白みのり");
  films(old, now, now);
  expect(aliasKey("Shiratori Emika")).not.toBe(aliasKey("Mashiro Minori"));
  setAliasProfiles(mashiro);
  expect(aliasKey("Shiratori Emika")).toBe(aliasKey("Mashiro Minori"));
  expect(canonName("Shiratori Emika")).toBe("Mashiro Minori");
});

it("ไม่มีคันจิ เทียบชื่อโรมันกับชื่ออื่นของมินนาโน · คันจิไม่ตรงไม่รวมแม้อ่านเหมือนกัน", () => {
  films(act("Emika Shiratori"), act("Mashiro Minori", "真白みのり"));
  setAliasProfiles(mashiro);
  expect(aliasKey("Emika Shiratori")).toBe(aliasKey("Mashiro Minori"));
  films(act("Shiratori Emika", "白鳥笑花"), act("Mashiro Minori", "真白みのり"));
  expect(aliasKey("Shiratori Emika")).not.toBe(aliasKey("Mashiro Minori"));
});

it("ชื่อโรมันตรงกัน คันจิกับเลข DMM ต่างกัน แยกเป็นสองคน คนมาก่อนใช้ชื่อเดิม", () => {
  const first = act("Natsume Iroha", "夏目彩春", { dmmId: 1021359 });
  const later = act("Natsume Iroha", "夏目いろは", { dmmId: 1076931 });
  films(later, first);
  expect(actressLabel(first)).toBe("Natsume Iroha");
  expect(actressLabel(later)).toBe("Natsume Iroha (夏目いろは)");
  expect(aliasKey(actressLabel(first))).not.toBe(aliasKey(actressLabel(later)));
  expect(actressIs(later, "Natsume Iroha")).toBe(false);
  expect(actressIs(later, actressLabel(later))).toBe(true);
});

it("ไม่รู้เลข DMM หรือเลขเดียวกัน ไม่แยก", () => {
  const a = act("Natsume Iroha", "夏目彩春", { dmmId: 7 });
  films(a, act("Natsume Iroha", "夏目いろは"));
  expect(actressLabel(act("Natsume Iroha", "夏目いろは"))).toBe("Natsume Iroha");
  films(a, act("Natsume Iroha", "夏目いろは", { dmmId: 7 }));
  expect(actressLabel(act("Natsume Iroha", "夏目いろは", { dmmId: 7 }))).toBe("Natsume Iroha");
});

it("คันจิเดียวกันเขียนโรมันสองแบบ ขึ้นจอแบบเดียว ใช้แบบที่มีคานะยืนยัน", () => {
  const web = act("Serizawa Rin", "芹沢恋");
  films(web, web, act("Serizawa Ren", "芹沢恋", { kana: "せりざわれん" }));
  expect(actressLabel(web)).toBe("Serizawa Ren");
});
