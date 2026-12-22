/* เทสของกติกาเทียบข้อมูลหลายเว็บ (BUGS ข้อ 987.5) */
import { describe, expect, it } from "vitest";
import type { Actress, JavMeta, SiteBook } from "./api";
import { cellLook, keepRow, siteCsv, siteRow, siteRows, sortRows, type SiteRow } from "./siteCompare";

const act = (kanji: string, romaji = ""): Actress => ({ name: kanji || romaji, kanji, romaji, aliases: [] });
const meta = (x: Partial<JavMeta>): JavMeta => ({
  movieId: "m1",
  code: "DASD-971",
  titleOrig: "",
  titleEn: "",
  releaseDate: "",
  studio: "",
  label: "",
  series: "",
  director: "",
  actresses: [],
  tags: [],
  coverUrl: "",
  source: "",
  updatedAt: "",
  runtime: "",
  ...x,
});
const book = (sites: Record<string, Partial<JavMeta>>, code = "DASD-971"): SiteBook => ({
  code,
  errs: {},
  sites: Object.fromEntries(
    Object.entries(sites).map(([s, m]) => [s, { meta: meta(m), at: "", url: "", pageBytes: 0 }]),
  ),
});
const row = (cur: Partial<JavMeta>, sites: Record<string, Partial<JavMeta>>): SiteRow =>
  siteRow(meta(cur), book(sites), "");

describe("เว็บที่ใช้อยู่", () => {
  it("เว็บแรกตามลำดับที่ค่าตรงกับในคลัง ไม่ใช่เว็บแรกที่มีค่า", () => {
    const r = row(
      { releaseDate: "2022-02-22" },
      { libredmm: { releaseDate: "2022-01-18" }, "r18.dev": { releaseDate: "2022-02-22" } },
    );
    expect(r.f.release).toEqual({ used: "r18.dev", own: false, diffs: ["libredmm"], kind: "diff" });
    expect(cellLook(r, "libredmm", "release")).toBe("diff");
    expect(cellLook(r, "FANZA", "release")).toBe("none");
  });
  it("ค่าที่แก้เองไม่ตรงกับเว็บไหน บอกว่าแก้เอง", () => {
    const r = row({ studio: "ค่ายของฉัน" }, { "r18.dev": { studio: "Attackers" } });
    expect(r.f.studio.own).toBe(true);
  });
  it("กดเลือกเว็บอื่น เว็บนั้นขึ้นว่าใช้ เว็บเดิมไม่ขึ้นแล้ว", () => {
    const r = row({ runtime: "147" }, { FANZA: { runtime: "147" }, Jav321: { runtime: "150" } });
    expect(cellLook(r, "Jav321", "runtime", "Jav321")).toBe("use");
    expect(cellLook(r, "FANZA", "runtime", "Jav321")).toBe("plain");
  });
});

describe("ตรงกันหรือไม่ตรง", () => {
  it("ความยาวต่างไม่เกิน 5 นาทีไม่นับว่าต่าง เกินนั้นนับ (BUGS ข้อ 987.8)", () => {
    const kind = (js: string) => {
      const r = row({ runtime: "124" }, { FANZA: { runtime: "124" }, JavLibrary: { runtime: js } });
      return [r.f.runtime.used, r.f.runtime.kind];
    };
    expect(kind("120")).toEqual(["FANZA", "same"]);
    expect(kind("119")).toEqual(["FANZA", "same"]);
    expect(kind("118")).toEqual(["FANZA", "diff"]);
  });
  it("ชื่อเรื่องที่ต่อชื่อนักแสดงไว้ท้าย ไม่นับว่าต่าง", () => {
    const cast = [act("三舩みすず")];
    const r = row({ titleOrig: "自由恋愛。 三舩みすず", actresses: cast }, { Jav321: { titleOrig: "自由恋愛。" } });
    expect(r.f.titleOrig.kind).toBe("same");
  });
  it("ค่ายคนละภาษาเทียบไม่ได้ ไม่นับว่าต่าง ภาษาเดียวกันต่างชื่อนับ", () => {
    const r = row({ studio: "アタッカーズ" }, { JavLibrary: { studio: "Attackers" }, Jav321: { studio: "ダスッ！" } });
    expect(r.f.studio.diffs).toEqual(["Jav321"]);
  });
  it("นักแสดงมีคันจิเทียบคันจิ ชื่อในวงเล็บไม่นับ ไม่มีคันจิเทียบโรมันไม่สนลำดับกับเสียงยาว", () => {
    const cur = { actresses: [act("九条みちる", "Kujou Michiru")] };
    const r = row(cur, {
      FANZA: { actresses: [act("九条みちる（旧名）")] },
      "r18.dev": { actresses: [act("", "Michiru Kujo")] },
      JavLibrary: { actresses: [act("花守みらい", "Kujou Michiru")] },
    });
    expect(r.f.actresses).toEqual({ used: "FANZA", own: false, diffs: ["JavLibrary"], kind: "diff" });
  });
  it("จำนวนคนไม่เท่ากันคือไม่ตรง", () => {
    const r = row({ actresses: [act("甲")] }, { FANZA: { actresses: [act("甲"), act("乙")] } });
    expect(r.f.actresses.diffs).toEqual(["FANZA"]);
  });
});

describe("แก้เองกับไม่รู้เว็บ", () => {
  it("ค่ายที่แก้เอง ยังบอกว่าแก้เองแม้มีเว็บที่เขียนคนละภาษา", () => {
    const r = row({ studio: "自作社" }, { FANZA: { studio: "試験" }, JavLibrary: { studio: "Shiken" } });
    expect(r.f.studio).toEqual({ used: null, own: true, diffs: ["FANZA"], kind: "diff" });
  });
  it("นักแสดงที่เทียบกันไม่ได้ ไม่บอกว่าแก้เอง", () => {
    const r = row({ actresses: [act("花子")] }, { JavLibrary: { actresses: [act("", "Test Hanako")] } });
    expect(r.f.actresses).toEqual({ used: null, own: false, diffs: [], kind: "same" });
  });
});

describe("ไม่นับว่าต่าง", () => {
  it("วันวางขายห่างไม่เกินเจ็ดวัน กับชื่ออังกฤษที่เว็บแปลเอง", () => {
    const cur = { releaseDate: "2022-05-10", titleEn: "An Embarrassing House Visit" };
    const r = row(cur, { libredmm: { releaseDate: "2022-05-03" }, JavLibrary: { titleEn: "Shameful Home Visit" } });
    expect([r.f.release.kind, r.f.titleEn.kind]).toEqual(["same", "same"]);
    expect(row(cur, { libredmm: { releaseDate: "2022-05-02" } }).f.release.kind).toBe("diff");
  });
  it("ชื่อเดิมในวงเล็บคือคนเดียวกัน ชื่ออักษรอังกฤษในช่องคันจิก็เทียบได้", () => {
    const cur = { actresses: [act("山岸あや花（山岸逢花）"), act("Hitomi（田中瞳）", "Tanaka Hitomi")] };
    const r = row(cur, { "r18.dev": { actresses: [act("山岸逢花"), act("Hitomi（田中瞳）")] } });
    expect(r.f.actresses).toEqual({ used: "r18.dev", own: false, diffs: [], kind: "same" });
  });
  it("ช่องชื่อญี่ปุ่นเป็นชื่ออังกฤษจาก JavLibrary บอกเว็บถูก และยังนับว่าไม่ตรงกับเว็บที่มีชื่อญี่ปุ่น", () => {
    const r = row(
      { titleOrig: "Free Love" },
      { libredmm: { titleOrig: "自由恋愛" }, JavLibrary: { titleEn: "Free Love" } },
    );
    expect(r.f.titleOrig).toEqual({ used: "JavLibrary", own: false, diffs: ["libredmm"], kind: "diff" });
  });
});

describe("ตารางรวม", () => {
  const metas = [
    meta({ movieId: "a", code: "ABC-010", runtime: "90" }),
    meta({ movieId: "b", code: "ABC-9" }),
    meta({ movieId: "c", code: "abc-010" }),
    meta({ movieId: "d", code: "" }),
  ];
  const books = new Map([["ABC-010", book({ Jav321: { runtime: "96" } }, "ABC-010")]]);
  const rows = siteRows(metas, books, (m) => m.movieId);
  it("รหัสเดียวหลายไฟล์เป็นแถวเดียว เรื่องไม่มีรหัสไม่ขึ้น", () => {
    expect(rows.map((r) => [r.code, r.ids])).toEqual([
      ["ABC-010", ["a", "c"]],
      ["ABC-9", ["b"]],
    ]);
  });
  it("ตัวกรองแยกตามช่องที่ดูอยู่", () => {
    const got = (keep: Parameters<typeof keepRow>[1], view: Parameters<typeof keepRow>[2]) =>
      rows.filter((r) => keepRow(r, keep, view)).map((r) => r.code);
    expect(got("diff", "runtime")).toEqual(["ABC-010"]);
    expect(got("diff", "studio")).toEqual([]);
    expect(got("nofanza", "all")).toEqual(["ABC-010"]);
    expect(got("nobook", "all")).toEqual(["ABC-9"]);
  });
  it("เรียงเลขในรหัสตามค่า ค่าว่างอยู่ท้ายทั้งสองทาง", () => {
    expect(sortRows(rows, { by: "code", down: false }, "all").map((r) => r.code)).toEqual(["ABC-9", "ABC-010"]);
    for (const down of [false, true])
      expect(sortRows(rows, { by: "Jav321", down }, "runtime").at(-1)?.code).toBe("ABC-9");
  });
  it("มีเว็บเดียว นับเฉพาะเว็บที่ให้ค่าช่องที่ดูอยู่", () => {
    const one = row({}, { FANZA: { studio: "S1" }, JavLibrary: { actresses: [act("", "Kagari Mai")], studio: "S1" } });
    expect(keepRow(one, "single", "actresses")).toBe(true);
    expect(keepRow(one, "single", "studio")).toBe(false);
    expect(keepRow(one, "single", "series")).toBe(false);
    expect(keepRow(one, "single", "all")).toBe(true);
  });
  it("csv ใส่เครื่องหมายคำพูดเมื่อค่ามีจุลภาค ทุกแถวมีช่องเท่าหัว", () => {
    const r = siteRow(meta({ titleEn: 'A, "B"' }), null, "ชื่อ");
    const [head, line] = siteCsv([r], (code, site) => `${code} ${site}`).split("\r\n");
    expect(line).toContain('"A, ""B"""');
    expect(line!.replace(/"[^"]*(?:""[^"]*)*"/, "x").split(",").length).toBe(head!.split(",").length);
  });
});
