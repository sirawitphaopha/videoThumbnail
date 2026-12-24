/* ค่าที่จะลองในห้องลองค่า (แผน encode ชั้น 4.2) */
import { expect, it } from "vitest";
import type { ExeItem } from "../api";
import type { AdvField } from "./advFields";
import { encodeFields } from "./fields";
import {
  canTry,
  choicesOf,
  fieldKey,
  firstValues,
  readyExes,
  sentValues,
  valueName,
  valuesWrong,
  varyOf,
  type LabWhat,
} from "./labValues";

const field = (patch: Partial<AdvField>): AdvField => ({
  name: "ค่า",
  tab: "main",
  group: "",
  kind: "number",
  def: "",
  use: "yes",
  what: "",
  tip: "",
  range: "",
  ...patch,
});
const of = (patch: Partial<AdvField>): LabWhat => ({ kind: "field", field: field(patch) });
const crf = of({ name: "crf", bind: "rate.crf", min: 0, max: 51, step: 0.1 });
const exe = (id: string, state = id ? "ready" : "bundled") =>
  ({
    exe: { id, name: id || "ffmpeg", version: "9.1", codec: "x265", adds: [] },
    state,
    why: "",
  }) as unknown as ExeItem;

it("ค่าตั้งต้นล้อมค่าที่ใช้อยู่ ห่างกันพอให้เห็นความต่าง และไม่เลยช่วง", () => {
  expect(firstValues(crf, "20")).toEqual(["16", "18", "20", "22", "24"]);
  expect(firstValues(crf, "50")).toEqual(["46", "48", "50"]);
  // 0.1 คูณสามในเลขทศนิยมของเครื่องได้ 0.30000000000000004
  expect(firstValues(of({ min: 0, max: 3, step: 0.01 }), "1")).toEqual(["0.8", "0.9", "1", "1.1", "1.2"]);
  expect(firstValues(of({ min: 1, max: 1000, step: 1, whole: true }), "250")).toEqual([
    "150",
    "200",
    "250",
    "300",
    "350",
  ]);
});

it("ช่วงแคบลองได้ครบทุกค่า", () => {
  expect(firstValues(of({ min: 0, max: 4, step: 1, whole: true }), "3")).toEqual(["0", "1", "2", "3", "4"]);
  expect(firstValues(of({ kind: "switch" }), "1")).toEqual(["0", "1"]);
});

it("บิตเรตกับขนาดไฟล์ห่างกันเป็นเท่า ยังไม่เคยตั้งเริ่มที่ค่ากลาง", () => {
  const kbps = of({ bind: "rate.kbps", min: 1, max: 800000, step: 1 });
  expect(firstValues(kbps, "5000")).toEqual(["2500", "3800", "5000", "7500", "10000"]);
  expect(firstValues(kbps, "")).toContain("4000");
});

it("รายการยาวเลือกตัวที่ติดกับตัวที่ใช้อยู่ รายการสั้นเลือกหมด", () => {
  const list = (n: number) =>
    of({ kind: "choice", choices: Array.from({ length: n }, (_, i) => ({ value: `${i}`, label: `${i}` })) });
  expect(firstValues(list(10), "6")).toEqual(["5", "6", "7"]);
  expect(firstValues(list(10), "9")).toEqual(["7", "8", "9"]);
  expect(firstValues(list(3), "")).toEqual(["0", "1", "2"]);
});

it("ใช้คำพิเศษอยู่ ลองเทียบกับเลขจริง · ค่าหลายส่วนไล่ส่วนแรก", () => {
  const auto = of({ min: 0, max: 100, step: 1, words: [{ value: "-1", label: "อัตโนมัติ" }] });
  expect(firstValues(auto, "-1")).toEqual(["-1", "0", "5", "10"]);
  expect(valueName(auto, "-1")).toBe("อัตโนมัติ");
  const deblock = of({
    kind: "parts",
    parts: [
      { name: "a", min: -6, max: 6, step: 1, what: "" },
      { name: "b", min: -6, max: 6, step: 1, what: "" },
    ],
  });
  expect(firstValues(deblock, "0:-1")).toEqual(["-2:-1", "-1:-1", "0:-1", "1:-1", "2:-1"]);
});

it("ช่องว่างไม่ส่ง เลขเดียวกันเขียนต่างกันนับว่าซ้ำ และบอกว่ารับแค่ไหน", () => {
  expect(sentValues(crf, ["18", "", " ", "20.0"])).toEqual(["18", "20"]);
  expect(valuesWrong(crf, ["", ""])).toMatch(/อย่างน้อยหนึ่งค่า/);
  expect(valuesWrong(crf, ["20", "20.0"])).toMatch(/ซ้ำ/);
  expect(valuesWrong(crf, ["20", "99"])).toMatch(/crf 99 .*0 ถึง 51/);
  expect(valuesWrong(crf, ["20", "", "22"])).toBeNull();
  expect(varyOf(crf, ["18", "", "22"])).toEqual({ field: "rate.crf", values: ["18", "22"] });
});

it("สองรุ่นของตัวเข้ารหัส ตัวที่แนบมีรหัสว่างแต่ไม่ใช่ช่องว่าง", () => {
  const all = [exe(""), exe("a"), exe("b", "gone")],
    what: LabWhat = { kind: "exe", exes: readyExes(all) };
  expect(choicesOf(what)?.map((c) => c.value)).toEqual(["", "a"]);
  expect(firstValues(what, "a")).toEqual(["", "a"]);
  expect(valuesWrong(what, ["", "a"])).toBeNull();
  expect(valuesWrong(what, ["a"])).toMatch(/สองรุ่น/);
  expect(varyOf(what, ["", "a"])).toEqual({ exe: ["", "a"] });
  expect(valueName(what, "")).toBe("ffmpeg 9.1");
});

it("ช่องที่ลองแล้วไม่มีอะไรให้เทียบไม่มีปุ่ม · ช่องอื่นของ x265 ได้ค่าตั้งต้นที่ใช้ได้จริงทุกช่อง", async () => {
  expect(canTry(field({ use: "no" }))).toBe(false);
  expect(canTry(field({ kind: "matrix" }))).toBe(false);
  expect(canTry(field({ bind: "color.primaries" }))).toBe(false);
  expect(canTry(field({ bind: "rate.mode" }))).toBe(false);
  // ชื่อกลุ่มในข้อมูลเปลี่ยนแล้วไม่ได้แก้ที่นี่ ปุ่มจะโผล่กลับมาเงียบ ๆ
  for (const id of ["x265", "x264", "vvenc", "aom", "h264_amf"]) {
    const tags = (await encodeFields(id))!.fields.filter((f) => /^ป้าย|โครงสตรีม$/.test(f.group));
    expect(tags.length, id).toBeGreaterThan(0);
    expect(
      tags.filter((f) => canTry(f as AdvField)).map((f) => f.name),
      id,
    ).toEqual([]);
  }
  const data = (await encodeFields("x265"))!,
    fields = (data.fields as AdvField[]).filter((f) => !f.bind && canTry(f));
  expect(fields.length).toBeGreaterThan(50);
  for (const f of fields) {
    const what: LabWhat = { kind: "field", field: f },
      now = data.defaults.base[f.name] ?? "",
      values = firstValues(what, now);
    expect(values.length, f.name).toBeLessThanOrEqual(5);
    if (values.length) expect(valuesWrong(what, values), `${f.name} ${values}`).toBeNull();
    if (now) expect(values, f.name).toContain(now);
    expect(fieldKey(f)).toBe(`params.${f.name}`);
  }
});
