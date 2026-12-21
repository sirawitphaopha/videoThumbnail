/* ตัวแปลงชื่อที่แก้หลังลองกับคลังทดสอบ 905 รหัส (BUGS ข้อ 943.1) · ข้อตรวจเดิมของตัวแปลงอยู่ scripts/check-kana.mjs */
import { expect, it } from "vitest";
import type { JavMeta } from "./api";
import { kanaToHepburn, latinName, nameReading } from "./kana";
import { mergeActresses } from "../pages/shelf/javWebFields";

it("う ที่เริ่มคำใหม่ตามคันจิไม่ยุบเป็นเสียงยาว", () => {
  expect(kanaToHepburn("こうめえな", "小梅えな")).toBe("koumeena");
  expect(kanaToHepburn("せとうちゆい", "瀬戸内ゆい")).toBe("setouchiyui");
  expect(nameReading("こうめえな", "小梅えな", ["Ena Koume"])).toBe("Koume Ena");
  expect(nameReading("せとうちゆい", "瀬戸内ゆい", ["Yui Setouchi"])).toBe("Setouchi Yui");
});

it("เสียงยาวจริงยังยุบเหมือนเดิม", () => {
  expect(kanaToHepburn("さとうののか", "佐藤ののか")).toBe("satononoka");
  expect(kanaToHepburn("むとうあやか", "武藤あやか")).toBe("mutoayaka");
  expect(nameReading("いとうまゆき", "伊藤舞雪", ["Itou Mayuki"])).toBe("Ito Mayuki");
  // ไม่ส่งคันจิมา ทำงานแบบเดิม
  expect(kanaToHepburn("こうめえな")).toBe("komeena");
});

it("เว็บอ่านชื่อต้นต่างแต่นามสกุลตรง แบ่งตรงนามสกุล", () => {
  expect(nameReading("あいはらきう", "合原槻羽", ["Tsukiha Aihara"])).toBe("Aihara Kiu");
  expect(nameReading("ささきかな", "佐々木夏菜", ["Natsuna Sasaki"])).toBe("Sasaki Kana");
  // ไม่มีคำไหนตรงเลย ยังติดกันเหมือนเดิม
  expect(nameReading("ゆきやちなみ", "", ["Tanaka Hana"])).toBe("Yukiyachinami");
});

it("ชื่อที่เป็นตัวอังกฤษอยู่แล้วใช้ตามที่เขียน", () => {
  expect(nameReading("じゅりあ", "JULIA", [])).toBe("JULIA");
  expect(nameReading("えみりー", "EMILY", [])).toBe("EMILY");
  expect(nameReading("にあ", "Nia", [])).toBe("Nia");
  expect(latinName("夏目彩春")).toBe("");
  expect(latinName("")).toBe("");
});

const act = (romaji: string, kanji = "") => ({ name: romaji, romaji, kanji, aliases: [], kunrei: "", thumb: "" });
const merged = (a: string, b: string) =>
  mergeActresses([act(a)] as JavMeta["actresses"], [act(b)] as JavMeta["actresses"]).length;

it("รวมชื่อจาก R18 กับหน้าเว็บ เสียงยาวสะกดต่างเป็นคนเดียว (รายงานตรวจทานข้อ 11)", () => {
  expect(merged("Aoshima Nazuki", "Nazuki Aoshima")).toBe(1);
  expect(merged("Ohashi Miku", "Miku Oohashi")).toBe(1);
  expect(merged("Mikami Yua", "Yuua Mikami")).toBe(1);
  expect(merged("Sato Shiori", "Satō Shiori")).toBe(1);
  // คนละคนยังแยก
  expect(merged("Sato Shiori", "Kato Shiori")).toBe(2);
  expect(merged("Mikami Yua", "Mikami Yuka")).toBe(2);
});
