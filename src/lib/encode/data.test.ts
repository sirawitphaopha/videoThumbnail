/* ข้อสำคัญของข้อมูลระบบ encode (BUGS ข้อ 1068) · ตรวจละเอียดทุกชุดทุกค่าอยู่ scripts/check-encode-data.mjs */
import { expect, it } from "vitest";
import { cardsFor, type Vals } from "../codecAdv";
import { CODECS } from "../codecs";
import { ENCODE_PRESETS, encoderParams, gpuParams } from "./data";

it("ชุดตั้งต้นครบ 55 ชุด id ไม่ซ้ำ", () => {
  expect(ENCODE_PRESETS).toHaveLength(55);
  expect(new Set(ENCODE_PRESETS.map((p) => p.id)).size).toBe(55);
});

it("ชุด lossless ใช้บิตกับสีเท่าต้นฉบับ", () => {
  const lossless = ENCODE_PRESETS.filter((p) => p.spec.video.rate.mode === "lossless");
  expect(lossless).toHaveLength(4);
  for (const p of lossless) expect([p.id, p.spec.video.bits, p.spec.video.chroma]).toEqual([p.id, 0, ""]);
});

it("ค่าแปลงเสียงมีช่องเท่าที่แผงตั้งค่าเสียงส่งเอง", () => {
  // จำนวนช่องกับบิตเป็นช่องของ EncodeSpec เอง ไม่อยู่ใน p · eac3 ใช้การ์ดเดียวกับ ac3
  const own = ["channels", "bits", "rate"];
  for (const { id, spec } of ENCODE_PRESETS) {
    const { codec, encoder, p } = spec.audio.spec,
      card = CODECS.find((c) => c.id === (codec === "eac3" ? "ac3" : codec));
    if (!card) {
      expect([id, codec, p]).toEqual([id, "pcm", {}]);
      continue;
    }
    const keys = cardsFor(card.id, encoder, p as Vals).map((k) => k.key);
    expect([id, Object.keys(p).sort()]).toEqual([id, keys.filter((k) => !own.includes(k)).sort()]);
  }
});

it("โหลดค่าของตัวเข้ารหัสได้ ตัวที่ไม่มีไฟล์ค่าได้ null", async () => {
  const x265 = await encoderParams("x265");
  expect(x265?.ffmpegEncoder).toBe("libx265");
  expect(x265?.items.find((i) => i.name === "ctu-info")?.ffmpeg).toBe("warn");
  expect(await encoderParams("prores")).toBeNull();
  expect((await gpuParams()).items.length).toBe(378);
});
