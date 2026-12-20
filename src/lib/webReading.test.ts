/* ตัวอ่านของเว็บที่ต่างจากชื่อในคลัง กับเสียงสั้นเสียงยาว (BUGS ข้อ 916) */
import { afterEach, expect, it } from "vitest";
import { aliasKey, aliasesOf, canonName, setAliasMeta, setAliasNoMerge } from "./actressAlias";
import type { ActressProfile, JavMeta } from "./api";
import { shortVowelForms, webReading } from "./webReading";

const prof = (kana: string, roman = "", aliasNotes: object[] = []) =>
  ({ kana, roman, aliasNotes }) as unknown as ActressProfile;
const films = (...acts: [string, string][]) =>
  setAliasMeta(
    Object.fromEntries(
      acts.map(([romaji, kanji], i) => [
        String(i),
        { actresses: [{ name: romaji, romaji, kanji, aliases: [] }] } as unknown as JavMeta,
      ]),
    ),
  );
afterEach(() => {
  setAliasMeta({});
  setAliasNoMerge(undefined);
});

it("นามสกุลอ่านต่าง ได้ตัวอ่านของเว็บ", () => {
  expect(webReading("Yukitani Chinami", prof("ゆきやちなみ"))).toBe("Yukiya Chinami");
});

it("เสียงสั้นเสียงยาว ชื่อสลับลำดับ ชื่อเก่า และไม่มีตัวอ่าน ไม่ใช่ตัวอ่านต่าง", () => {
  expect(webReading("Ito Mayuki", prof("いとうまゆき"))).toBe("");
  expect(webReading("Itou Mayuki", prof("いとうまゆき"))).toBe("");
  expect(webReading("Alice Nanase", prof("ななせありす"))).toBe("");
  expect(webReading("Sato Hana", prof("たなかはな", "Tanaka Hana", [{ name: "", roman: "Sato Hana" }]))).toBe("");
  expect(webReading("Ito Mayuki", prof(""))).toBe("");
});

it("แบบเขียนเสียงสั้น ไว้ค้นซ้ำ", () => {
  expect(shortVowelForms("Itou Miyuu")).toEqual(["Ito Miyu", "Itou Miyu", "Ito Miyuu"]);
  expect(shortVowelForms("Hayama Yuka")).toEqual([]);
  expect(shortVowelForms("伊藤舞雪")).toEqual([]);
});

it("เสียงสั้นกับเสียงยาวรวมเป็นคนเดียว ชื่อหลักเป็นคนที่มีชื่อญี่ปุ่น ไม่นับเป็นชื่ออื่น", () => {
  films(["Itou Mayuki", ""], ["Ito Mayuki", "伊藤舞雪"]);
  expect(aliasKey("Itou Mayuki")).toBe(aliasKey("Ito Mayuki"));
  expect(canonName("Itou Mayuki")).toBe("Ito Mayuki");
  expect(aliasesOf("Ito Mayuki")).toEqual([]);
});

it("ชื่อญี่ปุ่นคนละชื่อ หรือผู้ใช้สั่งแยก ไม่รวม", () => {
  films(["Ono Yuka", "小野由佳"], ["Oono Yuka", "大野由佳"]);
  expect(aliasKey("Ono Yuka")).not.toBe(aliasKey("Oono Yuka"));
  films(["Itou Mayuki", ""], ["Ito Mayuki", "伊藤舞雪"]);
  setAliasNoMerge(["ito mayuki"]);
  expect(aliasKey("Itou Mayuki")).not.toBe(aliasKey("Ito Mayuki"));
});
