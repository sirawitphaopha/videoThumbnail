/* แยกแถวที่เลือกก่อนบันทึก (BUGS ข้อ 1441.4) */
import { describe, expect, it } from "vitest";
import type { CoverRec, JavMeta, Movie } from "../../lib/api";
import { leftText } from "./javBatchCalc";
import { toSave } from "./javBatchSave";
import { unsaved, type Row } from "./useJavBatch";

const EMPTY = {
  titleOrig: "",
  titleEn: "",
  releaseDate: "",
  studio: "",
  label: "",
  series: "",
  director: "",
  coverUrl: "",
  plot: "",
  runtime: "",
  rating: "",
};
const meta = (code: string, o: Partial<JavMeta> = {}) =>
  ({ ...EMPTY, movieId: code, code, tags: [], actresses: [], ...o }) as unknown as JavMeta;
const cover = (code: string, o: Partial<CoverRec> = {}) =>
  ({ code, digital: "a.jpg", chosen: "digital", confident: true, ...o }) as CoverRec;
const row = (code: string, o: Partial<Row> = {}): Row => ({
  movie: { id: code } as Movie,
  code,
  confidence: "exact",
  checked: true,
  busy: false,
  meta: meta(code),
  err: "",
  tags: [],
  cover: cover(code),
  coverBusy: false,
  ...o,
});

describe("แยกแถวก่อนบันทึก", () => {
  it("มั่นใจจับคู่เลย ไม่มั่นใจรอคน ทุกเรื่องได้ข้อมูล", () => {
    const got = toSave(
      [row("A-1"), row("A-2", { cover: cover("A-2", { confident: false }) }), row("A-3", { cover: null })],
      "t",
    );
    expect(got.metas.map((m) => m.code)).toEqual(["A-1", "A-2", "A-3"]);
    expect(got.link).toEqual(["A-1"]);
    expect(got.review).toEqual(["A-2"]);
  });
  it("รหัสเดียวหลายไฟล์ จับคู่ครั้งเดียว", () => {
    const two = [row("A-1"), row("A-1", { movie: { id: "x" } as Movie })];
    expect(toSave(two, "t").link).toEqual(["A-1"]);
  });
  it("ปกชั่วคราวกับปกที่คนจับคู่ไว้เองไม่ถูกจับคู่ทับ", () => {
    const got = toSave(
      [
        row("A-1", { cover: cover("A-1", { nowPrinting: true }) }),
        row("A-2", { cover: cover("A-2", { askOver: true }) }),
      ],
      "t",
    );
    expect(got.link).toEqual([]);
    expect(got.review).toEqual(["A-2"]);
  });
  it("ป้ายจากชื่อไฟล์เป็นแท็ก ไม่ซ้ำกับที่มี · ช่องที่แก้เองไม่ถูกทับ", () => {
    const manual = meta("A-1", { titleOrig: "ชื่อที่แก้เอง", source: "manual" });
    const [m] = toSave(
      [row("a-1", { manual, meta: meta("A-1", { titleOrig: "จากเว็บ" }), tags: ["ป้ายใหม่"] })],
      "t",
    ).metas;
    expect(m).toMatchObject({ code: "A-1", titleOrig: "ชื่อที่แก้เอง", tags: ["ป้ายใหม่"], updatedAt: "t" });
  });
  it("แก้เองแล้วเลือกค่าจากเว็บเพิ่ม ยังเป็นเรื่องที่แก้เอง ทุกช่องที่มีอยู่คงเดิม (BUGS ข้อ 1518)", () => {
    const manual = meta("A-1", { titleOrig: "ชื่อที่แก้เอง", plot: "เรื่องย่อที่เลือก", source: "manual + FANZA" });
    const got = meta("A-1", { titleOrig: "จากเว็บ", plot: "จากเว็บ", runtime: "120", source: "JavDB" });
    const [m] = toSave([row("A-1", { manual, meta: got })], "t").metas;
    expect(m).toMatchObject({ titleOrig: "ชื่อที่แก้เอง", plot: "เรื่องย่อที่เลือก", runtime: "120", source: "manual + FANZA" });
  });
  it("นับเฉพาะผลใหม่ที่ยังไม่บันทึก ข้อมูลเดิมไม่นับ", () => {
    const old = meta("A-1");
    expect(unsaved(row("A-1", { meta: old, was: old }))).toBe(false);
    expect(unsaved(row("A-1", { was: old }))).toBe(true);
    expect(unsaved(row("A-1", { meta: null }))).toBe(false);
  });
  it("เวลาที่เหลือบนแถบ", () => {
    const p = { i: 0, n: 2, total: 11, t0: 0, since: 0, took: [12000] };
    expect(leftText(p, 0)).toBe("เหลือราว 2 นาที");
    expect(leftText({ ...p, total: 2 }, 0)).toBe("เหลือไม่ถึงนาที");
    expect(leftText({ ...p, took: [] }, 0)).toBe("");
  });
});
