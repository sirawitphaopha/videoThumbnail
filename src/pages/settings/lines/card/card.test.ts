/* ข้อมูลกับกราฟของกล่องรายละเอียดไฟล์ (BUGS ข้อ 1225.7) */
import { describe, expect, it, vi } from "vitest";
import type { Step } from "./cardData";
import { layout, spotOf } from "./growCalc";

vi.mock("../lineData", () => ({
  STATS: {
    points: [
      { h: "aaa", d: "2026-11-09T10:00", s: "แรก", v: "0.1.0" },
      { h: "bbb", d: "2026-11-30T10:00", s: "สอง", v: null },
    ],
  },
}));
const { buildCards } = await import("./cardData");
type In = Parameters<typeof buildCards>;

const step = (at: string, lines: number, kind: Step["kind"] = "edit"): Step => ({
  kind,
  add: 0,
  del: 0,
  lines,
  hash: at,
  at,
  subject: "",
  ver: "",
});
const LOG = [step("2026-11-09T10:00", 10, "born"), step("2026-11-09T11:00", 20), step("2026-12-20T10:00", 40)],
  NOW = Date.parse("2026-12-26T10:00");

describe("กราฟ", () => {
  it("เริ่มที่วันสร้าง และ commit ที่ใกล้กันรวมเป็นจุดเดียว", () => {
    const g = layout(LOG, 300, 100, NOW);
    expect(g.dots.map((o) => [o.from, o.to])).toEqual([
      [0, 1],
      [2, 2],
    ]);
    expect(g.dots[0]?.x).toBe(8);
    expect(g.top).toBe(40);
  });
  it("ชี้ตรงไหนบอกความยาวของวันนั้น จุดที่รวมหลายครั้งบอกจำนวนครั้ง", () => {
    const g = layout(LOG, 300, 100, NOW);
    expect(g.find(150).lines).toBe(20);
    expect(g.find(292).lines).toBe(40);
    expect(spotOf(LOG, g.dots[0]!)).toMatchObject({ lines: 20, day: "9 พ.ย.", did: "เกิดแล้วแก้ 1 ครั้ง" });
  });
  it("ไฟล์ที่มี commit เดียวเพิ่งเกิด ไม่ได้ค่าเพี้ยน", () => {
    const g = layout([step("2026-12-26T10:00", 5, "born")], 300, 100, NOW);
    expect(g.d).not.toMatch(/NaN|Infinity/);
    expect(g.dots).toHaveLength(1);
  });
});

describe("รวมข้อมูล", () => {
  const f = (p: string, extra = {}) => ({
    p,
    name: p.split("/").pop()!,
    role: "ui" as const,
    run: [0, 10],
    size: 100,
    short: "",
    full: "ก · ข",
    from: "",
    born: 0,
    last: 1,
    edits: 2,
    day: "2026-11-09",
    gone: "",
    ...extra,
  });
  const tree = {
    days: ["2026-11-09", "2026-12-26"],
    files: [f("src/a.ts"), f("src/old.ts", { gone: "2026-11-20" }), f("src/b.ts"), f("src/a.test.ts")],
    folders: {},
  } satisfies In[0];
  const card = (x: Partial<In[1]["cards"][number]>) => ({ log: [], use: [], from: -1, test: -1, pack: 0, ...x });
  const raw: In[1] = {
    paths: ["src/lost.ts", "src/a.ts", "src/b.ts", "src/a.test.ts"],
    cards: [
      card({}),
      card({
        words: ["a"],
        log: [
          [0, "born", 8, 0],
          [1, "move", 4, 2],
        ],
        in: [8, 1, 1],
        say: ["อธิบาย"],
      }),
      card({ words: ["b"], use: [1, 0], from: 1, log: [[1, "born", 5, 0]] }),
      card({ words: ["a", "test"], test: 1, log: [[1, "born", 3, 0]] }),
    ],
    dict: {
      words: { a: ["", "เอ"], b: ["bee", "บี"], test: ["", "เทส"] },
      files: { "src/a.ts": { a: ["", "เฉพาะไฟล์นี้"] } },
    },
  };
  const all = buildCards(tree, raw),
    [a, b, t] = all.cards;
  it("ไฟล์ที่หายไปแล้วไม่อยู่ในรายการ ลำดับที่อ้างถึงกันเลื่อนตามให้", () => {
    expect(all.cards.map((c) => c.p)).toEqual(["src/a.ts", "src/b.ts", "src/a.test.ts"]);
    expect(b?.uses).toEqual([0]);
    expect(a?.usedBy).toEqual([1]);
  });
  it("ครอบครัว ไฟล์แม่ ลูก เทส และเกิดพร้อมกัน", () => {
    expect([a?.kids, a?.tests, b?.parent, t?.parent]).toEqual([[1], [2], 0, 0]);
    expect(b?.twins).toEqual([2]);
  });
  it("ความยาวสะสมตาม commit และวันรุ่นมาจากจุดของกราฟ", () => {
    expect(a?.log.map((s) => [s.lines, s.hash, s.ver])).toEqual([
      [8, "aaa", "0.1.0"],
      [10, "bbb", ""],
    ]);
  });
  it("ความหมายที่เขียนเฉพาะไฟล์ชนะความหมายกลาง", () => {
    expect(a?.words[0]?.thai).toBe("เฉพาะไฟล์นี้");
    expect(t?.words[0]?.thai).toBe("เอ");
    expect(all.words.find((w) => w.word === "a")?.files).toEqual([0, 2]);
  });
});
