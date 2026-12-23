import { expect, test } from "vitest";
import { scopeOf, scopeRules } from "./adultScope";
import { againText, encodeFormat, lineText } from "./encodeTag";

test("ชนิดภาพบนป้ายใช้ชื่อที่คนเรียก ตัวที่ไม่มีชื่อเล่นคงชื่อเดิม", () => {
  expect(encodeFormat({ videoShort: "HEVC 2160p HDR" })).toBe("H.265");
  expect(encodeFormat({ videoShort: "AVC 1080p" })).toBe("H.264");
  expect(encodeFormat({ videoShort: "AV1 1080p" })).toBe("AV1");
  expect(encodeFormat({ videoShort: null })).toBe("");
});

test("เลขบิตกับหน่วยไม่แยกบรรทัด", () => {
  expect(lineText("x265 crf 20 10 บิต")).toBe("x265 crf 20 10\u00a0บิต");
});

test("แปลงซ้ำบอกครั้งที่ ครั้งแรกไม่บอกเลข", () => {
  expect(againText(1)).toBe("แปลงจากต้นฉบับ");
  expect(againText(3)).toBe("แปลงซ้ำครั้งที่ 3");
});

const RULES = { folders: ["D:\\หนัง"], adultFolders: ["D:\\ผู้ใหญ่"] };
const made = (adult: boolean) => ({
  id: "a",
  path: "E:\\ไฟล์ที่แปลง\\เรื่อง.mkv",
  root: "D:\\หนัง",
  encode: { id: "e1", again: 1, line: "x265 crf 20", adult },
});

test("ไฟล์ที่แปลงอยู่นอกโฟลเดอร์ของคลัง ขึ้นคลังเดียวกับต้นฉบับ", () => {
  expect(scopeOf(made(true), scopeRules(RULES))).toBe("adult");
  expect(scopeOf(made(false), scopeRules(RULES))).toBe("regular");
});

test("ป้ายที่ติดเองจากคลิกขวายังชนะ", () => {
  const rules = scopeRules({ ...RULES, javScopeOverride: { a: "regular" } });
  expect(scopeOf(made(true), rules)).toBe("regular");
});
