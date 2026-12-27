import { describe, expect, it } from "vitest";
import { badValue, encodeFields, encoderValues, offBecause, type EncodeField, type EncodeFields } from "./fields";

const load = async (id: string): Promise<EncodeFields> => {
  const d = await encodeFields(id);
  if (!d) throw new Error(`ไม่มีข้อมูลช่องของ ${id}`);
  return d;
};
const field = (d: EncodeFields, name: string): EncodeField => {
  const f = d.fields.find((x) => x.name === name);
  if (!f) throw new Error(`ไม่มีช่อง ${name}`);
  return f;
};

describe("ข้อมูลช่องของตัวเข้ารหัส", () => {
  it("ตัวเข้ารหัสที่ไม่มีค่าละเอียดได้ null", async () => {
    expect(await encodeFields("prores")).toBeNull();
  });

  it("ค่าที่ใช้เองเปลี่ยนตามความเร็วกับ tune ชั้นหลังทับชั้นก่อน", async () => {
    const d = await load("x264");
    expect(encoderValues(d, "medium", "").bframes).toBe("3");
    expect(encoderValues(d, "veryslow", "").bframes).toBe("8");
    expect(encoderValues(d, "medium", "animation").bframes).toBe("5");
    expect(encoderValues(d, "veryslow", "animation").bframes).toBe("10");
  });

  it("ค่าแม่ปิดแล้วลูกไม่มีผล รวมแม่ของแม่", () => {
    const f = (name: string, parent?: EncodeField["parent"]) => ({ name, ...(parent && { parent }) }) as EncodeField,
      all = [f("a"), f("b", { name: "a", off: ["0"] }), f("c", { name: "b", off: ["0"] })],
      by = new Map(all.map((x) => [x.name, x])),
      why = (values: Record<string, string>) => offBecause(all[2] as EncodeField, by, (n) => values[n]);
    expect(why({ a: "1", b: "1" })).toBeNull();
    expect(why({ a: "1", b: "0" })).toBe("b");
    expect(why({ a: "0", b: "1" })).toBe("a");
    expect(why({})).toBeNull();
  });

  it("บอกเหตุผลเมื่อค่าใช้ไม่ได้", async () => {
    const d = await load("x264"),
      bad = (name: string, value: string) => badValue(field(d, name), value);
    expect(bad("crf", "18.5")).toBeNull();
    expect(bad("crf", "52")).toBe("รับตั้งแต่ -12 ถึง 51");
    expect(bad("crf", "")).toBe("ยังไม่ได้ใส่ค่า");
    expect(bad("crf", "1a")).toBe("ใส่ได้เฉพาะตัวเลข");
    expect(bad("preset", "slowest")).toBe("ไม่มีตัวเลือก slowest");
    expect(bad("deblock", "-1:-1")).toBeNull();
    expect(bad("deblock", "false")).toBeNull();
    expect(bad("deblock", "-1")).toBe("ต้องใส่ 2 ค่า");
    expect(bad("deblock", "-1:9")).toBe("beta รับตั้งแต่ -6 ถึง 6");
    expect(bad("cqm4", Array(16).fill("16").join(","))).toBeNull();
    expect(bad("cqm4", "16,16")).toBe("ต้องใส่ครบ 16 ช่อง");
    expect(bad("cqm4", Array(16).fill("0").join(","))).toBe("แต่ละช่องรับตั้งแต่ 1 ถึง 255");
  });

  it("ค่าที่ตัวเข้ารหัสใช้เองผ่านทุกช่อง ทุกตัวเข้ารหัส", async () => {
    for (const id of ["x264", "x265", "svt-av1", "aom", "rav1e", "vvenc", "hevc_nvenc", "hevc_amf", "hevc_qsv"]) {
      const d = await load(id),
        wrong = Object.entries(d.defaults.base).filter(([name, value]) => badValue(field(d, name), value));
      expect(wrong, id).toEqual([]);
    }
  });
});

it("ช่องบังคับเฟรมหลักรับเฉพาะเวลา ตรงกับ Kind::Times ของ Rust", async () => {
  const f = field(await load("svt-av1"), "force-key-frames");
  for (const fine of ["0,61.5", "3s, 7.25s"]) expect(badValue(f, fine), fine).toBeNull();
  for (const wrong of ["expr:gte(t,n_forced*5)", "มั่ว", "1,,2", "-3", "100f", "1."])
    expect(badValue(f, wrong), wrong).toContain("วินาที");
});

it("จำนวนเต็มไม่รับทศนิยม ช่องที่ตัวเข้ารหัสรับทศนิยมยังใส่ได้", async () => {
  const d = (await encodeFields("x265"))!,
    bad = (name: string, value: string) => badValue(field(d, name), value);
  expect(bad("bframes", "2.5")).toBe("ใส่ได้เฉพาะเลขจำนวนเต็ม");
  expect(bad("bframes", "3")).toBeNull();
  expect(bad("crf-max", "22.5")).toBeNull();
  expect(bad("aq-strength", "0.85")).toBeNull();
  // คู่มือเขียนถึง 16 แต่ x265 ที่แนบเปิดไม่ขึ้นตั้งแต่ 9 ข้อความที่บอกคนต้องเป็นเลขที่ใช้ได้
  expect(bad("ref", "9")).toBe("รับตั้งแต่ 1 ถึง 8");
  expect(field(d, "ref").range).toBe("1 ถึง 8");
});
