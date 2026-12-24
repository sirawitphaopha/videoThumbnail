/* ข้อความที่บอกว่าไฟล์จะออกมาเป็นอะไร และค่าที่ใช้กับทั้งคิว (BUGS ข้อ 1069) */
import { expect, it } from "vitest";
import type { AudioRule, EncodeItem, EncodeSource, EncodeTable, VideoEncodeSpec } from "../api";
import { ENCODE_PRESETS } from "./data";
import { audioNow, limitTexts, longText, outRows, savedPercent, soundText, sourceLine, withPick } from "./describe";
import { mergeEdit, withEdits } from "./overlay";
import { chosenOf, fromPreset, originOf, wholeQueue, withSpec } from "./presets";
import { sameSpec } from "./same";

const preset = (id: string) => ENCODE_PRESETS.find((p) => p.id === id)!;
const HQ = preset("matroska-h265-hq");
const source = {
  size: 200e6,
  duration: 200,
  container: "matroska",
  video: {
    codec: "h264",
    width: 1920,
    height: 1080,
    sar: "1:1",
    rotation: 0,
    fps: 24,
    bits: 8,
    chroma: "420",
    hdr: "",
  },
  audio: [
    { stream: 1, codec: "flac", profile: "", channels: 6, lang: "jpn", title: "" },
    { stream: 2, codec: "aac", profile: "", channels: 2, lang: "tha", title: "" },
  ],
  subs: [{ stream: 3, codec: "ass", lang: "tha", title: "", text: true }],
  chapters: 6,
  fonts: 0,
  cover: true,
} as unknown as EncodeSource;
const item = (id: string, spec: VideoEncodeSpec = HQ.spec, o: Partial<EncodeItem> = {}) =>
  ({
    id,
    job: { src: "D:\\หนัง\\ก.mkv", outDir: "", name: "", spec, tracks: [], cut: null },
    preset: HQ.id,
    presetName: HQ.name,
    title: id,
    state: "wait",
    source,
    estimate: { bytes: 1, low: 1, high: 1, fps: 1, seconds: 1 },
    ...o,
  }) as EncodeItem;
const crf = (n: number): VideoEncodeSpec => ({
  ...HQ.spec,
  video: { ...HQ.spec.video, rate: { ...HQ.spec.video.rate, crf: n } },
});
const convert = (id: string): AudioRule => ({ ...preset(id).spec.audio, mode: "convert" });

it("ชื่อเสียงที่แปลงบอกชนิด ค่า และหน่วย", () => {
  const text = (id: string) => soundText(preset(id).spec.audio.spec);
  expect(text("general-h264-fast")).toBe("AAC 192 kbps 2.0 ch");
  expect(text("devices-tv-4k-hdr")).toBe("E-AC-3 640 kbps");
  expect(text("devices-tv-1080p")).toBe("AC-3 640 kbps");
  expect(text("production-prores-422")).toBe("PCM 24 บิต");
  expect(text("preservation-ffv1-flac")).toMatch(/^FLAC Level \d$/);
});

it("สรุปเสียงนับแทร็กที่คัดลอก แปลง และเอาออก", () => {
  const a = item("ก");
  expect(audioNow(a.job.spec, a)).toBe("คัดลอก 2 แทร็ก");
  const aac = convert("general-h264-fast");
  a.job.tracks = withPick([], { stream: 1, keep: true, audio: aac });
  expect(audioNow(a.job.spec, a)).toBe("AAC 192 kbps 2.0 ch และคัดลอก 1 แทร็ก");
  a.job.tracks = withPick(a.job.tracks, { stream: 2, keep: false, audio: null });
  expect(audioNow(a.job.spec, a)).toBe("AAC 192 kbps 2.0 ch");
  a.job.tracks = withPick(a.job.tracks, { stream: 1, keep: false, audio: null });
  expect(audioNow(a.job.spec, a)).toBe("ไม่เอาเสียง");
});

it("แถวสรุปเทียบของเดิมกับของใหม่ ของที่ต้นฉบับไม่มีขึ้นขีด", () => {
  const rows = Object.fromEntries(outRows(HQ.spec, null, item("ก")).map((r) => [r.field, r]));
  expect(rows.bits).toMatchObject({ old: "8 บิต 4:2:0", now: "10 บิต 4:2:0" });
  expect(rows.size).toMatchObject({ old: "1920 × 1080", now: "1920 × 1080", why: "" });
  expect(rows.subs).toMatchObject({ now: "1 แทร็ก" });
  expect(rows.fonts).toMatchObject({ old: "—", now: "—", none: true });
  expect(sourceLine(source)).toBe("H.264 1920 × 1080 8 บิต");
});

it("ชื่อตัวเข้ารหัสตัดเฉพาะชนิดภาพที่ซ้ำทั้งคำ ชื่อที่มีชนิดภาพอยู่ในตัวต้องครบ", () => {
  const name = (id: string, label: string, format: string) => {
    const spec = { ...HQ.spec, video: { ...HQ.spec.video, encoder: id } },
      table = { codecs: [{ id, label, format }], containers: [] } as unknown as EncodeTable;
    return outRows(spec, table, item("ก")).find((r) => r.field === "video")?.now;
  };
  expect(name("svt-av1", "SVT-AV1", "AV1")).toBe("AV1 SVT-AV1");
  expect(name("hevc_nvenc", "NVENC H.265", "H.265")).toBe("H.265 NVENC");
  expect(name("x265", "x265", "H.265")).toBe("H.265 x265");
  expect(name("vp9", "VP9", "VP9")).toBe("VP9");
});

it("ข้อจำกัดของเว็บเตือนเมื่อยาวเกินหรือเฟรมเรตต่ำ ช่วงที่ตัดนับเฉพาะช่วงนั้น", () => {
  const { limits } = preset("web-tiktok-reels-shorts-9x16"),
    a = item("ก");
  expect(limitTexts(limits, a)).toHaveLength(2);
  expect(limitTexts(limits, a)[0]).toBe("YouTube Shorts รับยาวไม่เกิน 3 นาที แต่เรื่องนี้ยาว 3 นาที 20 วินาที");
  a.job.cut = [10, 40];
  expect(limitTexts(limits, a)).toEqual(["Instagram Reels กำหนดไว้ 30 fps แต่เรื่องนี้ 24 fps"]);
});

it("ความยาวกับเปอร์เซ็นต์ที่เล็กลง", () => {
  expect([longText(45), longText(200), longText(1500), longText(7680), longText(7200)]).toEqual([
    "45 วินาที",
    "3 นาที 20 วินาที",
    "25 นาที",
    "2 ชั่วโมง 8 นาที",
    "2 ชั่วโมง",
  ]);
  expect([savedPercent(100, 38), savedPercent(100, 114), savedPercent(0, 5)]).toEqual([62, -14, 0]);
});

it("แก้จากชุดแล้วจำชุดเดิมได้ คืนค่าเท่าเดิมกลับเป็นชุดนั้น แม้ชื่อซ้ำกันคนละกลุ่ม", () => {
  const changed = withSpec(fromPreset(HQ), crf(24), []);
  expect(changed).toMatchObject({ preset: "", presetName: "แก้จาก Matroska H.265 HQ" });
  expect(originOf(changed, [])?.id).toBe(HQ.id);
  expect(withSpec(changed, crf(HQ.spec.video.rate.crf), [])).toMatchObject({ preset: HQ.id, presetName: HQ.name });
});

it("เทียบค่าไม่สนลำดับช่อง และช่องว่างของ Rust เท่ากับไม่มีช่อง", () => {
  expect(sameSpec({ a: 1, b: { c: null } }, { b: {}, a: 1 })).toBe(true);
  expect(sameSpec({ a: 1 }, { a: 2 })).toBe(false);
  expect(sameSpec([1, 2], [1, 2, 3])).toBe(false);
});

it("ตั้งทั้งคิวไม่แตะเรื่องที่ตั้งเองไว้ ไม่มีเรื่องไหนใช้ค่าที่จำไว้ใช้ค่าที่เรื่องส่วนใหญ่ใช้", () => {
  const items = [item("ก"), item("ข", crf(16)), item("ค")],
    whole = wholeQueue(items, fromPreset(HQ));
  expect(whole.follow.map((x) => x.id)).toEqual(["ก", "ค"]);
  expect(whole.own.map((x) => x.id)).toEqual(["ข"]);
  const other = wholeQueue(items, { spec: crf(40), preset: "", presetName: "" });
  expect(other.chosen).toEqual(chosenOf(items[0]!));
});

it("ค่าที่เพิ่งแก้ทาบบนคิวเก่า ขนาดที่คาดไว้ไม่ติดมา เรื่องที่กำลังทำไม่ถูกทาบ", () => {
  const items = [item("ก"), item("ข", HQ.spec, { state: "work" }), item("ค")],
    seen = withEdits(items, [{ ids: ["ก", "ข"], spec: crf(30) }]);
  expect(seen.map((x) => x.job.spec.video.rate.crf)).toEqual([30, 20, 20]);
  expect(seen[0]!.estimate).toBeNull();
  expect(seen[2]).toBe(items[2]);
  expect(mergeEdit({ ids: ["ก"], preset: "x" }, { ids: ["ก"], spec: crf(30) })).toMatchObject({ preset: "x" });
  expect(mergeEdit({ ids: ["ก"] }, { ids: ["ข"] })).toBeNull();
});

it("แปดบิตเก็บ HDR ไม่ได้ แถวบิตไม่เขียนว่า HDR10", () => {
  const hdr = { ...source, video: { ...source.video, bits: 10, hdr: "hdr10" } } as EncodeSource,
    bitsRow = (bits: number, mode: "keep" | "sdr") => {
      const spec = { ...HQ.spec, video: { ...HQ.spec.video, bits, hdr: mode } } as VideoEncodeSpec;
      return outRows(spec, null, item("ก", spec, { source: hdr })).find((r) => r.field === "bits")?.now;
    };
  expect(bitsRow(10, "keep")).toBe("10 บิต 4:2:0 HDR10");
  expect(bitsRow(8, "keep")).toBe("8 บิต 4:2:0");
  expect(bitsRow(8, "sdr")).toBe("8 บิต 4:2:0 SDR");
});
