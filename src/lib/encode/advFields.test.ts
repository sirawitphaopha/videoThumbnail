/* ช่องของหน้าตั้งค่าละเอียดกับข้อมูลจริงทุกตัวเข้ารหัส (BUGS ข้อ 1075) */
import { describe, expect, it } from "vitest";
import type { EncodeCodec, VideoSpec } from "../api";
import { advRows, freshVideo, readField, resetField, sayDefault, tidyValue, writeField, wrongValue } from "./advFields";
import { findFields } from "./advFind";
import { encodeFields, encoderValues, type EncodeFields } from "./fields";
import { matrixFill, matrixFills } from "./matrixFill";

const codec = (id: string, more: Partial<EncodeCodec> = {}): EncodeCodec => ({
  id,
  label: id,
  format: "H.264",
  codec: "h264",
  lib: "libx264",
  hardware: "",
  paramsFlag: "-x264-params",
  containers: ["mkv"],
  rawExt: "264",
  rawWhy: "",
  bits: [8, 10],
  chroma: ["420", "422", "444"],
  rates: ["crf", "bitrate", "size", "lossless"],
  crf: { min: 0, max: 51, default: 23, step: 1, higherIsBetter: false },
  caps: ["crf", "bitrate", "size"],
  passes: 3,
  speedParam: "preset",
  presets: ["fast", "slow"],
  tunes: [],
  profiles: [],
  hdr: false,
  vfr: true,
  ...more,
});
const video = (patch: Partial<VideoSpec> = {}): VideoSpec => ({
  encoder: "x264",
  rate: { mode: "crf", crf: 20, kbps: 0, passes: 2, sizeMb: 0, maxKbps: 0, bufKbps: 0 },
  bits: 10,
  chroma: "420",
  params: { preset: "slow" },
  extra: "",
  hdr: "keep",
  keysAtChapters: false,
  color: { primaries: "", transfer: "", matrix: "", range: "" },
  device: "",
  ...patch,
});
const IDS =
  "x264 x265 svt-av1 aom rav1e vvenc hevc_nvenc h264_nvenc av1_nvenc hevc_amf h264_amf av1_amf hevc_qsv h264_qsv av1_qsv".split(
    " ",
  );
const load = async (id: string): Promise<EncodeFields> => (await encodeFields(id))!;
const rowsOf = async (id: string, more?: Partial<EncodeCodec>) =>
  advRows(codec(id, more), await load(id)).map((r) => r.field);
const field = async (id: string, name: string) => (await rowsOf(id)).find((f) => f.name === name)!;

describe("แถวของหน้าตั้งค่าละเอียด", () => {
  it.each(IDS)("%s มีครบทุกค่าในข้อมูล ไม่ซ้ำ ไม่หาย", async (id) => {
    const data = await load(id),
      names = (await rowsOf(id)).filter((f) => !f.own).map((f) => f.name);
    expect(names.length).toBe(data.fields.length);
    expect(new Set(names)).toEqual(new Set(data.fields.map((f) => f.name)));
  });
  it.each(IDS)("%s ชื่อที่โปรแกรมเติมไม่ชนกับชื่อค่า และมีวิธีคุมกับเครื่องเล่นเสมอ", async (id) => {
    const all = await rowsOf(id);
    expect(new Set(all.map((f) => f.name)).size).toBe(all.length);
    expect(all.filter((f) => f.bind === "rate.mode" || f.bind === "device").length).toBe(2);
    // ช่องเดียวกันมีทั้งของข้อมูลและที่เติมเองไม่ได้
    const binds = all.map((f) => f.bind).filter(Boolean);
    expect(new Set(binds).size).toBe(binds.length);
  });
  it("ลูกอยู่ใต้แม่ทันทีเมื่ออยู่กลุ่มเดียวกัน", async () => {
    const rows = advRows(codec("x264"), await load("x264")),
      at = rows.findIndex((r) => r.field.name === "aq-mode");
    expect(rows[at + 1]).toMatchObject({ field: { name: "aq-strength" }, depth: 1 });
  });
  it("ตัวที่ไม่มีไฟล์ค่าละเอียดได้ช่องจากตาราง ตัวคัดลอกภาพไม่มีช่อง", () => {
    const names = advRows(codec("vp9", { speedParam: "cpu-used", presets: ["0", "1"] }), null).map((r) => r.field.name);
    expect(names).toEqual(expect.arrayContaining(["cpu-used", "rate.mode", "rate.crf", "rate.kbps", "bits", "device"]));
    expect(advRows(codec("copy"), null)).toEqual([]);
  });
});

describe("อ่าน เขียน และคืนค่า", () => {
  it("เลิกตั้งคือลบออกจาก params", async () => {
    const ref = await field("x264", "ref"),
      set = writeField(video(), ref, "7");
    expect(set.params).toEqual({ preset: "slow", ref: "7" });
    expect(writeField(set, ref, "").params).toEqual({ preset: "slow" });
  });
  it("ใส่บิตเรตแล้วเปลี่ยนมาคุมด้วยบิตเรต คืนค่าช่องนั้นแล้วกลับมาล็อกคุณภาพ", async () => {
    const kbps = await field("x264", "bitrate"),
      set = writeField(video(), kbps, "4000");
    expect(set.rate).toMatchObject({ mode: "bitrate", kbps: 4000 });
    expect(resetField(set, video(), kbps).rate).toEqual(video().rate);
    expect(set.params).toEqual(video().params);
  });
  it.each(IDS)("%s เปิดหน้าต่างแล้วไม่แตะอะไร เขียนค่าเดิมกลับทุกช่องได้งานเดิม", async (id) => {
    const from = video({ encoder: id });
    for (const f of await rowsOf(id)) expect(writeField(from, f, readField(from, f))).toEqual(from);
  });
  it("ผิดช่วง ว่าง และผิดชนิด บอกเหตุผล เลขเดียวกันเขียนคนละแบบเป็นค่าเดียว", async () => {
    const aq = await field("x264", "aq-strength");
    expect(wrongValue(aq, "99")).toBe("รับตั้งแต่ 0 ถึง 3");
    expect(wrongValue(aq, "")).toContain("ยังไม่ได้ใส่ค่า");
    expect(wrongValue(aq, "แรง")).toBe("ใส่ได้เฉพาะตัวเลข");
    expect(tidyValue(aq, "0.80")).toBe("0.8");
    expect(wrongValue(await field("x264", "bitrate"), "4000.5")).toBe("ใส่ได้เฉพาะเลขจำนวนเต็ม");
  });
  it("ค่าที่ใช้เมื่อไม่ตั้งเปลี่ยนตามความเร็ว", async () => {
    const data = await load("x264"),
      ref = await field("x264", "ref"),
      say = (speed: string) => sayDefault(ref, encoderValues(data, speed, "").ref);
    expect([say("medium"), say("slow")]).toEqual(["3", "5"]);
  });
  it("ตัวที่ไม่รับ 4:2:0 เริ่มที่แบบแรกที่รับ ไม่ปล่อยตามต้นฉบับ", () => {
    expect(freshVideo(codec("prores", { chroma: ["422", "444"], bits: [10] }), video()).chroma).toBe("422");
    expect(freshVideo(codec("aom"), video({ chroma: "" })).chroma).toBe("");
  });
});

describe("ค้นหา", () => {
  const first = async (q: string, id = "x265") => findFields(await rowsOf(id), q).hits[0]?.name;
  it("ชื่อตรงมาก่อน ไม่สนขีด ไทยก็เจอ", async () => {
    expect(await first("ref")).toBe("ref");
    expect(await first("aqmode")).toBe("aq-mode");
    expect((await field("x265", (await first("ฉากมืด")) ?? "")).what).toContain("ฉากมืด");
  });
  it("ลืมสลับแป้นก็เจอ และบอกคำที่ใช้ค้นจริง", async () => {
    const got = findFields(await rowsOf("x265"), "ฟๆขทนกำ");
    expect(got.used).toBe("aq-mode");
    expect(got.hits[0]?.name).toBe("aq-mode");
  });
  it("ไม่เจอได้รายการว่าง", async () => expect(findFields(await rowsOf("x264"), "zzzz").hits).toEqual([]));
});

it("ตารางเติมครบทุกช่อง และเติมได้ตามชนิดของบล็อก", () => {
  for (const kind of ["flat", "intra", "inter"] as const)
    for (const size of [16, 64]) expect(matrixFill(kind, size)).toHaveLength(size);
  expect([matrixFills("cqm4iy"), matrixFills("cqm8p"), matrixFills("cqm4")]).toEqual([
    ["flat", "intra"],
    ["flat", "inter"],
    ["flat", "intra", "inter"],
  ]);
});
