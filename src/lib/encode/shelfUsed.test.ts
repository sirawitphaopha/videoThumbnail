/* เทสข้อความในแผงของไฟล์ที่แปลง ค่าที่ต่างจากชุด และก่อนกับหลังแปลง (BUGS ข้อ 1105) */
import { describe, expect, it } from "vitest";
import type { EncodedChange, EncodedFacts, EncodeTable, VideoEncodeSpec } from "../api";
import { ENCODE_PRESETS } from "./data";
import { encodeFields } from "./fields";
import { factRows } from "./shelfFacts";
import { usedRows } from "./shelfUsed";

const x265 = {
  id: "x265",
  label: "H.265 x265",
  format: "H.265",
  rates: ["crf", "bitrate", "size", "lossless"],
  crf: { min: 0, max: 51, default: 28, step: 0.1, higherIsBetter: false },
  caps: ["crf"],
  passes: 2,
  bits: [8, 10, 12],
  chroma: ["420", "422", "444"],
};
const table = { codecs: [x265], containers: [{ id: "mp4", label: "MP4" }] } as unknown as EncodeTable;
const spec = ENCODE_PRESETS.find((p) => p.id === "matroska-h265-hq")!.spec;
const rows = async (changed: EncodedChange[], s: VideoEncodeSpec = spec) =>
  usedRows(changed, s, table, await encodeFields("x265"));

describe("ค่าที่ต่างจากชุด", () => {
  it("ค่าของตัวเข้ารหัสได้ชื่อจริงกับความหมายไทย", async () => {
    const [r] = await rows([{ name: "aq-mode", from: "3", to: "2" }]);
    expect(r).toMatchObject({ code: "aq-mode", from: "3", to: "2" });
    expect(r?.what).toMatch(/กระจายบิต/);
  });
  it("ค่ากลางหาได้ทั้งชื่อ bind และชื่อของตัวเข้ารหัส", async () => {
    const [bind, own] = await rows([
      { name: "rate.crf", from: "20", to: "18" },
      { name: "crf", from: "20", to: "18" },
    ]);
    expect(bind?.what).toBe(own?.what);
    expect(bind?.what).toMatch(/คุณภาพ/);
  });
  it("เปิดปิดกับตัวเลือกเป็นคำที่คนอ่าน ไม่ได้ตั้งบอกว่าไม่ได้ตั้ง", async () => {
    const got = await rows([
      { name: "sao", from: "1", to: "0" },
      { name: "bits", from: "10", to: "8" },
      { name: "tune", from: "", to: "animation" },
    ]);
    expect(got.map((r) => [r.from, r.to])).toEqual([
      ["เปิด", "ปิด"],
      ["10 บิต", "8 บิต"],
      ["ไม่ได้ตั้ง", "animation"],
    ]);
  });
  it("ของนอกตัวเข้ารหัสเป็นชื่อไทย ไม่มีชื่อในโค้ดหลุดมา", async () => {
    const got = await rows([
      { name: "container", from: "mkv", to: "mp4" },
      { name: "subs", from: "1", to: "0" },
      { name: "audio.mode", from: "copy", to: "none" },
      { name: "picture.short", from: "", to: "720" },
      { name: "picture.filters.noise.kind", from: "", to: "nlmeans" },
      { name: "picture.filters.dedup", from: "0", to: "1" },
      { name: "picture.filters.color.brightness", from: "0", to: "10" },
      { name: "encoder", from: "x264", to: "x265" },
    ]);
    expect(got.map((r) => `${r.label} ${r.from} ${r.to}`)).toEqual([
      "กล่องไฟล์ MKV MP4",
      "ซับ เก็บไว้ ไม่เอา",
      "เสียง คัดลอก ไม่เอาเสียง",
      "ด้านสั้นไม่เกิน ไม่ได้ตั้ง 720",
      "ลดนอยส์ วิธี ไม่ได้ตั้ง nlmeans",
      "ลบเฟรมซ้ำ ปิด เปิด",
      "สี ความสว่าง 0 10",
      "ตัวเข้ารหัส x264 H.265 x265",
    ]);
  });
  it("ค่าแปลงเสียงหลายช่องรวมเป็นแถวเดียว", async () => {
    const sound = { ...spec.audio.spec, codec: "aac", encoder: "qaac", channels: 2, p: { mode: "CVBR", rate: 192 } };
    const got = await rows(
      [
        { name: "audio.mode", from: "copy", to: "convert" },
        { name: "audio.spec.codec", from: "flac", to: "aac" },
        { name: "audio.spec.p.rate", from: "", to: "192" },
      ],
      { ...spec, audio: { mode: "convert", alsoCopy: false, spec: sound } } as VideoEncodeSpec,
    );
    expect(got.map((r) => r.name)).toEqual(["audio.mode", "audio.spec"]);
    expect(got[1]).toMatchObject({ label: "ค่าแปลงเสียง", from: null });
    expect(got[1]?.to).toMatch(/^AAC/);
  });
  it("ชื่อที่ไม่รู้จักยังขึ้นชื่อเดิม ไม่หายเงียบ", async () => {
    const [r] = await rows([{ name: "ของใหม่", from: "", to: "5" }]);
    expect(r).toMatchObject({ label: "ของใหม่", to: "5" });
  });
});

describe("ก่อนกับหลังแปลง", () => {
  const full: EncodedFacts = {
    container: "MKV",
    codec: "h264",
    width: 1920,
    height: 1080,
    bits: 8,
    hdr: "",
    fps: 23.976,
    kbps: 8469,
    audio: "2 แทร็ก FLAC 5.1 ch",
    size: 1024 ** 3,
  };
  const say = (f: Partial<EncodedFacts>) =>
    Object.fromEntries(factRows(full, { ...full, ...f }).map((r) => [r.field, r.now]));
  it("ค่าดิบเป็นคำบนจอ", () => {
    expect(say({ codec: "hevc", hdr: "hdr10", bits: 10 })).toMatchObject({
      codec: "H.265",
      hdr: "HDR10",
      bits: "10 บิต",
      frame: "1920 × 1080",
      fps: "23.976 fps",
      kbps: "8,469 kbps",
      size: "1.00 GB",
    });
    expect(say({}).hdr).toBe("SDR");
  });
  it("ไม่รู้ค่าขึ้นขีด ไม่ใช่ศูนย์ และไม่เดาว่าเป็น SDR", () => {
    const got = say({ codec: "", width: 0, height: 0, bits: 0, fps: 0, kbps: 0, audio: "" });
    for (const f of ["codec", "frame", "bits", "hdr", "fps", "kbps", "audio"]) expect([f, got[f]]).toEqual([f, "—"]);
  });
});
