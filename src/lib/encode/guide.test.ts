/* คู่มือ encode สร้างจากข้อมูลช่อง (แผน encode ชั้น 3.1) */
import { expect, it } from "vitest";
import { encodeFields, type EncodeField } from "./fields";
import { bookOf, findIn, itemOf, type GuideItem } from "./guide";

const fact = (i: GuideItem, name: string) => i.facts?.find((x) => x[0] === name)?.[1];

const field = (o: Partial<EncodeField>): EncodeField => ({
  name: "x",
  tab: "main",
  group: "ก",
  kind: "number",
  def: "",
  use: "yes",
  what: "ความหมาย",
  tip: "",
  range: "",
  ...o,
});

it("ทุกค่าของทุกตัวเข้ารหัสอยู่ในคู่มือครั้งเดียว มีความหมายครบ", async () => {
  for (const id of ["x264", "x265", "svt-av1", "aom", "rav1e", "vvenc", "hevc_nvenc", "hevc_amf", "hevc_qsv"]) {
    const data = (await encodeFields(id))!,
      items = bookOf(data, id).parts.flatMap((p) => p.items);
    expect(items.map((i) => i.k).sort(), id).toEqual(data.fields.map((f) => f.name).sort());
    expect(
      items.filter((i) => !i.w).map((i) => i.k),
      id,
    ).toEqual([]);
  }
});

it("บทเรียงตามแท็บบนหน้าต่าง Main มาก่อน Misc อยู่ท้าย", async () => {
  const titles = bookOf((await encodeFields("x265"))!, "x265").parts.map((p) => p.title);
  expect(titles[0]).toMatch(/^Main /);
  expect(titles[titles.length - 1]).toMatch(/^Misc /);
  const order = titles.map((t) => ["Main", "Fram", "Rate", "Anal", "Misc"].indexOf(t.slice(0, 4)));
  expect(order).toEqual([...order].sort((a, b) => a - b));
});

it("ค่าที่ปรับไม่ได้บอกเหตุผล ค่าลูกบอกชื่อแม่ ค่าตั้งต้นใช้เลขจริงก่อนคู่มือ", () => {
  expect(itemOf(field({ use: "no", why: "ต้องใช้ตัวต้นฉบับ" })).no).toBe("ต้องใช้ตัวต้นฉบับ");
  expect(itemOf(field({ use: "program" })).no).toBe("ปรับในโปรแกรมไม่ได้");
  expect(itemOf(field({})).no).toBeUndefined();
  expect(itemOf(field({ use: "no", why: "ใหม่กว่าตัวที่แนบ", tip: "ใหม่กว่าตัวที่แนบ" })).t).toBeUndefined();
  expect(fact(itemOf(field({ parent: { name: "aq-mode", off: ["0"] } })), "มีผลเมื่อเปิด")).toBe("aq-mode");
  expect(fact(itemOf(field({ def: "อัตโนมัติ" }), { x: "40" }), "ไม่ตั้งใช้")).toBe("40");
  expect(fact(itemOf(field({ def: "อัตโนมัติ" })), "ไม่ตั้งใช้")).toBe("อัตโนมัติ");
});

it("สวิตช์บอกว่าเปิดหรือปิด ไม่ขึ้นเลข 0 กับ 1 ทุกตัวเข้ารหัส", async () => {
  expect(itemOf(field({ kind: "switch", def: "1", range: "เลข" })).facts).toEqual([
    ["รับ", "เปิด ปิด"],
    ["ไม่ตั้งใช้", "เปิด"],
  ]);
  expect(itemOf(field({ kind: "switch", def: "false", on: "true", off: "false" })).facts?.[1]).toEqual([
    "ไม่ตั้งใช้",
    "ปิด",
  ]);
  expect(itemOf(field({ kind: "switch", def: "แล้วแต่ตัว" })).facts?.[1]?.[1]).toBe("แล้วแต่ตัว");
  for (const id of ["x265", "rav1e", "vvenc", "hevc_nvenc"]) {
    const { fields, defaults } = (await encodeFields(id))!;
    const raw = fields.filter(
      (f) => f.kind === "switch" && /^(0|1|true|false)$/.test(fact(itemOf(f, defaults.base), "ไม่ตั้งใช้") ?? ""),
    );
    expect(
      raw.map((f) => f.name),
      id,
    ).toEqual([]);
  }
});

it("ตัวเลือกที่ป้ายซ้ำกับค่าไม่ขึ้นเป็นตาราง ขึ้นเป็นรายชื่อแทน", () => {
  const same = field({
    kind: "choice",
    choices: [
      { value: "slow", label: "slow" },
      { value: "fast", label: "fast" },
    ],
  });
  expect(fact(itemOf(same), "รับ")).toBe("slow fast");
  expect(itemOf(same).v).toBeUndefined();
  const numbered = field({ kind: "choice", choices: [{ value: "0", label: "0 main" }] });
  expect(itemOf(numbered).v).toEqual([["0", "main"]]);
  const mixed = field({ words: [{ value: "-1", label: "อัตโนมัติ" }], range: "-1 ถึง 9" });
  expect(itemOf(mixed)).toMatchObject({ v: [["-1", "อัตโนมัติ"]], facts: [["รับ", "-1 ถึง 9"]] });
});

it("ค้นข้ามเล่ม ขีดกลางกับขีดล่างเหมือนกัน ไม่เจอไม่มีเล่มว่างค้าง", async () => {
  const books = await Promise.all(["x265", "hevc_nvenc"].map(async (id) => bookOf((await encodeFields(id))!, id)));
  const names = (q: string) =>
    findIn(books, q).flatMap((b) => b.parts.flatMap((p) => p.items.map((i) => `${b.id} ${i.k}`)));
  expect(names("RC_LOOKAHEAD")).toEqual(expect.arrayContaining(["x265 rc-lookahead", "hevc_nvenc rc-lookahead"]));
  expect(names("ไล่สี").length).toBeGreaterThan(0);
  expect(findIn(books, "ไม่มีคำนี้แน่")).toEqual([]);
  expect(findIn(books, "  ")).toBe(books);
});
