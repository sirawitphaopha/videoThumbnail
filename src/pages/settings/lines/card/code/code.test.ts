/* ตัวอ่านโค้ดในกล่องรายละเอียดไฟล์ ลงสีถูก และทุกปุ่มที่เปลี่ยนวิธีดูไม่ทำเนื้อหาหาย (BUGS ข้อ 1225.7) */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { compact, said } from "./compact";
import { foldsOf, outer } from "./folds";
import { inkLines, type Bit } from "./ink";
import { foldRows, headLines, openRows, rowsOf, sizeOf, typedTo } from "./rows";

/** โค้ดจริงของโปรเจกต์ มีครบทุกแบบที่คนเขียน */
const FILES = Object.entries(
  import.meta.glob<string>(
    ["/src/pages/settings/**/*.{ts,tsx}", "/scripts/lib/*.mjs", "/src-tauri/src/ocr/*.rs", "/src/styles/app/*.css"],
    {
      query: "?raw",
      import: "default",
      eager: true,
    },
  ),
).map(([p, t]) => ({ p, ext: p.slice(p.lastIndexOf(".") + 1), text: t.replace(/\r\n/g, "\n") }));
const bare = (s: string) => s.replace(/\s+/g, "").replace(/,(?=[)\]}])/g, "");
const text = (lines: Bit[][]) => lines.map(said).join("\n");
/** สีของคำนี้ คำที่ตรงทั้งคำมาก่อนคำที่แค่มีข้อความนี้อยู่ข้างใน */
const inkOf = (code: string, ext: string, word: string) => {
  const bits = inkLines(code, ext).flat();
  return (bits.find(([, s]) => s === word) ?? bits.find(([, s]) => s.includes(word)))?.[0];
};

describe("ลงสี", () => {
  it("เนื้อหาครบทุกตัวอักษรกับไฟล์จริงทั้งหมด", () => {
    expect(FILES.length).toBeGreaterThan(200);
    expect(FILES.filter((f) => text(inkLines(f.text, f.ext)) !== f.text).map((f) => f.p)).toEqual([]);
  });
  it("ข้อความมั่วก็ไม่ทำเนื้อหาหายและไม่ค้าง", async () => {
    const piece = fc.constantFrom(
      "`",
      "${",
      "}",
      "{",
      '"',
      "'",
      "/",
      "//",
      "/*",
      "*/",
      "\\",
      "\n",
      "a",
      "r#",
      "1",
      " ",
    );
    await fc.assert(
      fc.property(
        fc.array(piece, { maxLength: 40 }),
        fc.constantFrom("ts", "rs", "css", "ps1", "json", "txt"),
        (a, ext) => {
          const s = a.join("");
          return text(inkLines(s, ext)) === s;
        },
      ),
      { numRuns: 1500 },
    );
  });
  it("เครื่องหมายคำพูดในรูปแบบค้นหาไม่ทำให้บรรทัดถัดไปกลายเป็นข้อความ", () => {
    const code = 'const q = s.replace(/["`]/g, "");\nconst next = 1;';
    expect(inkOf(code, "ts", '["`]')).toBe("s");
    expect(inkOf(code, "ts", "next")).toBe("");
  });
  it("หารกับแท็กปิดไม่ใช่รูปแบบค้นหา", () => {
    expect(inkOf("a = b / c; d = e / f;", "ts", "c")).toBe("");
    expect(inkOf("x = <b>ก</b>; y = <i>ข</i>;", "tsx", "y")).toBe("");
  });
  it("ข้อความซ้อนข้อความใน ${ } กลับมาเป็นโค้ดถูกจุด", () => {
    const code = "const a = `ก ${on ? `ข ${n}` : { k: 1 }.k} ค`;\nlet after = 2;";
    expect(inkOf(code, "ts", "on")).toBe("");
    expect(inkOf(code, "ts", "ค`")).toBe("s");
    expect(inkOf(code, "ts", "after")).toBe("");
  });
  it("Rust ป้ายอายุ ตัวอักษรเดี่ยว และข้อความดิบ", () => {
    expect(
      inkLines("fn f<'a, 'b>(x: &'a str) {}", "rs")
        .flat()
        .some(([k]) => k === "s"),
    ).toBe(false);
    expect(inkOf("let c = '\\u{41}';", "rs", "41")).toBe("s");
    expect(inkOf('let s = r#"a "b" c"#; let z = 1;', "rs", '"b"')).toBe("s");
    expect(inkOf('let s = r#"a "b" c"#; let z = 1;', "rs", "z")).toBe("");
  });
});

describe("บีบอัด", () => {
  it("เนื้อหาไม่หายกับไฟล์จริงทั้งหมด ทั้งแบบปกติและคู่กับเฉพาะโค้ด", () => {
    const lost = FILES.filter(({ text: t, ext }) => {
      const lines = inkLines(t, ext),
        code = rowsOf(lines, "code", false, ext).map((x) => x.bits);
      return [lines, code].some((x) => bare(text(compact(x, ext).map((r) => r.bits))) !== bare(text(x)));
    });
    expect(lost.map((f) => f.p)).toEqual([]);
  });
  it("รวมรายการที่ตัวจัดบรรทัดถ่างออก แต่ไม่ยุ่งกับบรรทัดที่มีความเห็น", () => {
    const rows = (s: string) => rowsOf(inkLines(s, "ts"), "", true, "ts").map((x) => said(x.bits));
    expect(rows("f(\n  a,\n  b,\n);")).toEqual(["f(a, b);"]);
    expect(rows("f(\n  a, // ก\n  b,\n);")).toHaveLength(4);
  });
  it("บีบแล้วลดบรรทัดได้จริง และเลขบรรทัดเรียงตามไฟล์เดิม", () => {
    const big = FILES.find((f) => f.p.endsWith("/TreePane.tsx"))!,
      rows = rowsOf(inkLines(big.text, "tsx"), "", true, "tsx");
    expect(rows.length).toBeLessThan(big.text.split("\n").length * 0.95);
    expect(rows.every((r, i) => !i || r.no > rows[i - 1]!.last)).toBe(true);
  });
});

describe("กรอง พับ และเล่น", () => {
  const code = "// หัว\n\nfunction a() {\n  one(); // ท้าย\n  two();\n}\n// จบ",
    lines = inkLines(code, "ts");
  it("เฉพาะโค้ดกับเฉพาะความเห็นไม่ซ้อนกัน", () => {
    const see = (k: "code" | "note") => rowsOf(lines, k, false, "ts").map((r) => said(r.bits).trimEnd());
    expect(see("code")).toEqual(["function a() {", "  one();", "  two();", "}"]);
    expect(see("note")).toEqual(["// หัว", "// จบ"]);
  });
  it("พับก้อนแล้วเหลือบรรทัดแรก กางแล้วกลับมาครบ", () => {
    const rows = rowsOf(lines, "", false, "ts"),
      folds = foldRows(rows);
    expect([...folds]).toEqual([[2, 5]]);
    expect(openRows(rows, folds, [2]).map(([no]) => no)).toEqual([0, 1, 2, 6]);
    expect(openRows(rows, folds, [])).toHaveLength(7);
  });
  it("พับทั้งหมดนับเฉพาะก้อนนอกสุด", () => {
    expect([...outer(foldsOf("a {\n  b {\n    c\n  }\n}\nd {\n  e\n}"))]).toEqual([0, 5]);
  });
  it("พับหลังบีบอัด ก้อนชี้เลขบรรทัดของไฟล์จริง", () => {
    const rows = rowsOf(inkLines("f(\n  a,\n);\nif (x) {\n  g();\n  // ค\n}", "ts"), "", true, "ts");
    expect([...foldRows(rows)]).toEqual([[3, 6]]);
  });
  it("พิมพ์จบแล้วได้ครบเท่าเดิม พิมพ์ไปครึ่งหนึ่งได้ต้นไฟล์", () => {
    const all = openRows(rowsOf(lines, "", false, "ts"), new Map(), []),
      join = (x: typeof all) => x.map(([, b]) => said(b)).join("\n");
    expect(join(typedTo(all, sizeOf(all)))).toBe(code);
    expect(code.startsWith(join(typedTo(all, 20)))).toBe(true);
    expect(join(typedTo(all, 20))).toHaveLength(20);
  });
  it("บันทึกหัวไฟล์ข้ามบรรทัดคำสั่งเครื่อง และหยุดที่โค้ดบรรทัดแรก", () => {
    const head = (s: string, ext: string) => headLines(inkLines(s, ext)).map(said);
    expect(head("#!/usr/bin/env node\n// ก\n// ข\nimport x;\n// ค", "mjs")).toEqual(["// ก", "// ข"]);
    expect(head("const a = 1;", "ts")).toEqual([]);
  });
});
