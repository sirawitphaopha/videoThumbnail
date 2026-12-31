import { describe, expect, it } from "vitest";
import type { Actress, CoverRec, JavMeta, Movie } from "../../lib/api";
import { filmWords } from "../../lib/poses/filmWords";
import {
  breaksDays,
  marksOf,
  needOf,
  sortByFetched,
  sortTodo,
  TODO_SORTS,
  type TodoFacts,
  type TodoKey,
} from "./todoSort";

const film = (id: string, more: Partial<Movie> = {}) =>
  ({
    id,
    name: id,
    path: `D:\\${id}.mkv`,
    added: 0,
    duration: 7200,
    thumb: null,
    linked: [],
    ...more,
  }) as unknown as Movie;
const who = (kanji: string, romaji: string, kana = ""): Actress =>
  ({ name: romaji, romaji, kanji, kana, aliases: [] }) as Actress;
const meta = (code: string, actresses: Actress[] = [], updatedAt = "") =>
  ({ code, actresses, updatedAt }) as unknown as JavMeta;
const facts = (more: Partial<TodoFacts> = {}): TodoFacts => ({
  jav: {},
  profiles: {},
  covers: [],
  words: filmWords([], []),
  codeOf: (m) => m.name,
  ...more,
});
const wants = (key: TodoKey, all: Movie[], f: TodoFacts) => {
  const need = needOf(key, all, f);
  return need && all.filter(need).map((m) => m.id);
};

describe("เรื่องไหนยังต้องทำ", () => {
  it("ไม่มีปกคือไม่มีทั้งปกในไฟล์และปกจับคู่", () => {
    const all = [film("ว่าง"), film("ในไฟล์", { thumb: "a.jpg" }), film("จับคู่", { linked: [{}] as Movie["linked"] })];
    expect(wants("todo-cover", all, facts())).toEqual(["ว่าง"]);
  });
  it("ปกรอจับคู่ต้องมีรูปแล้ว นับครบทุกไฟล์ของรหัส ไม่นับที่จับคู่ เลือกเก็บปกเดิม หรือชั้นมีปกอยู่แล้ว", () => {
    const rec = (movieId: string, more: object) =>
      ({ movieId, chosen: "digital", digital: "x.jpg", ...more }) as unknown as CoverRec;
    const all = ["รอ", "รอ2", "จับคู่แล้ว", "เก็บของเดิม", "ไม่มีรูป", "ยังไม่ออก"]
        .map((id) => film(id))
        .concat(film("มีปกแล้ว", { thumb: "a.jpg" })),
      covers = [
        rec("รอ", { movieIds: ["รอ2"] }),
        rec("จับคู่แล้ว", { linked: true }),
        rec("มีปกแล้ว", {}),
        rec("เก็บของเดิม", { kept: true }),
        rec("ไม่มีรูป", { digital: null }),
        rec("ยังไม่ออก", { nowPrinting: true }),
      ];
    expect(wants("todo-pair", all, facts({ covers }))).toEqual(["รอ", "รอ2"]);
  });
  it("ไม่มีข้อมูลไม่นับตัวอย่างหนัง ไม่มีนักแสดงนับเฉพาะเรื่องที่มีข้อมูลแล้ว", () => {
    const all = [film("ไม่มี"), film("ตัวอย่าง", { duration: 60 }), film("ไม่มีคน"), film("ครบ")],
      jav = { ไม่มีคน: meta("A-1"), ครบ: meta("A-2", [who("葵", "Aoi", "あおい")]) };
    expect(wants("todo-meta", all, facts({ jav }))).toEqual(["ไม่มี"]);
    expect(wants("todo-cast", all, facts({ jav }))).toEqual(["ไม่มีคน"]);
  });
  it("ชื่อไม่ครบดูจากทุกเรื่องของคนนั้น เรื่องอื่นบอกคำอ่านแล้วไม่นับ", () => {
    const all = ["ขาดคันจิ", "ขาดคำอ่าน", "ก", "ข"].map((id) => film(id)),
      jav = {
        ขาดคันจิ: meta("A-1", [who("", "Otogoto Rui")]),
        ขาดคำอ่าน: meta("A-2", [who("前田香織", "Maeda Kaori")]),
        ก: meta("A-3", [who("鈴村愛里", "Suzumura Airi")]),
        ข: meta("A-4", [who("鈴村愛里", "Suzumura Airi", "すずむらあいり")]),
      };
    expect(wants("todo-name", all, facts({ jav }))).toEqual(["ขาดคันจิ", "ขาดคำอ่าน"]);
  });
  it("รหัสซ้ำไม่นับเรื่องที่ไม่รู้รหัส", () => {
    const all = [film("1"), film("2"), film("3"), film("4"), film("5")],
      code: Record<string, string> = { 1: "A-1", 2: "A-1", 3: "B-1", 4: "", 5: "" };
    expect(wants("todo-dup", all, facts({ codeOf: (m) => code[m.id]! }))).toEqual(["1", "2"]);
  });
  it("ของที่ต้องรออ่าน ยังไม่เสร็จคืนว่าง ไม่บอกว่าเหลือศูนย์", () => {
    const all = [film("1")],
      none = facts({ covers: null, words: null, codeOf: null });
    expect((["todo-pair", "todo-dup", "todo-scene"] as const).map((k) => needOf(k, all, none))).toEqual([
      null,
      null,
      null,
    ]);
    expect(wants("todo-scene", all, facts())).toEqual(["1"]);
  });
});

describe("ลำดับบนชั้น", () => {
  const all = [
    film("C-1", { added: 5 }),
    film("A-10", { added: 1 }),
    film("A-9", { added: 1 }),
    film("B-1", { added: 9, thumb: "b.jpg" }),
    film("A-2", { added: 3, thumb: "a.jpg" }),
  ];
  const marks = marksOf(all, needOf("todo-cover", all, facts())!, (m) => m.name);
  it("เรื่องที่ขาดขึ้นก่อน เข้าใหม่ก่อน ที่เหลือตามรหัส", () => {
    expect(sortTodo(all, "todo-cover", marks).map((m) => m.id)).toEqual(["C-1", "A-9", "A-10", "A-2", "B-1"]);
  });
  it("ใส่ปกแล้วยังอยู่ที่เดิมจนกว่าจะเรียงใหม่", () => {
    const filled = all.map((m) => (m.id === "C-1" ? { ...m, thumb: "ใหม่.jpg" } : m));
    expect(sortTodo(filled, "todo-cover", marks)[0]!.id).toBe("C-1");
    const again = marksOf(filled, needOf("todo-cover", filled, facts())!, (m) => m.name);
    expect(sortTodo(filled, "todo-cover", again).map((m) => m.id)).toEqual(["A-9", "A-10", "A-2", "B-1", "C-1"]);
  });
  it("รหัสซ้ำอยู่ติดกัน แม้เข้าคลังคนละเวลา", () => {
    const two = [film("ก", { added: 9 }), film("ข", { added: 5 }), film("ค", { added: 1 }), film("ง")],
      code: Record<string, string> = { ก: "B-1", ข: "A-1", ค: "B-1", ง: "A-1" },
      f = facts({ codeOf: (m) => code[m.id]! });
    const got = sortTodo(two, "todo-dup", marksOf(two, needOf("todo-dup", two, f)!, f.codeOf));
    expect(got.map((m) => code[m.id])).toEqual(["A-1", "A-1", "B-1", "B-1"]);
  });
  it("เพิ่งดึงข้อมูลก่อน อ่านเวลาได้ทั้งสองแบบที่เคยเก็บ ไม่มีข้อมูลอยู่ท้าย", () => {
    const jav = {
      "C-1": meta("C-1", [], "2026-12-30T13:17:47.844Z"),
      "B-1": meta("B-1", [], String(Date.parse("2026-12-31T00:00:00Z"))),
      "A-2": meta("A-2", [], "2026-12-29T00:00:00Z"),
    };
    expect(sortByFetched(all, jav).map((m) => m.id)).toEqual(["B-1", "C-1", "A-2", "A-9", "A-10"]);
  });
  it("แบบที่ดูงานค้างหรือของใหม่ ไม่แบ่งตามวันวางขาย", () => {
    expect([...TODO_SORTS.map((x) => x.value), "added", "fetched"].every(breaksDays)).toBe(true);
    expect(["name-asc", "release", "studio"].some(breaksDays)).toBe(false);
  });
});
