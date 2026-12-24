/* ช่องของหน้าตั้งค่าละเอียดที่คุมค่ากลางของงาน ไม่ได้ลง params (BUGS ข้อ 1075) · ชื่อมาจากช่อง bind ในข้อมูล fields
   ทุกค่าอ่านและเขียนเป็นข้อความ ว่างคือไม่ได้ตั้ง · แก้เลขของวิธีคุมไหน งานเปลี่ยนไปคุมด้วยวิธีนั้นเอง ไม่ต้องไปเลือกวิธีก่อน */
import type { ColorTag, EncodeCodec, EncodeRate, VideoSpec } from "../api";
import { realMode, withRate as rateWith } from "./aim";

type Bind = { get: (v: VideoSpec) => string; set: (v: VideoSpec, text: string) => VideoSpec };
type Mode = EncodeRate["mode"];

const withRate = (v: VideoSpec, patch: Partial<EncodeRate>): VideoSpec => ({ ...v, rate: rateWith(v.rate, patch) });
const orBlank = (n: number) => (n ? String(n) : "");
/** เลขที่ใส่แล้วงานคุมด้วยวิธีนี้ ล้างเลขแล้ววิธีคงเดิม */
const steering = (key: "crf" | "kbps" | "sizeMb", mode: Mode, get: Bind["get"]): Bind => ({
  get,
  set: (v, text) => withRate(v, { [key]: Number(text), ...(text ? { mode } : {}) }),
});
const amount = (key: "passes" | "maxKbps" | "bufKbps"): Bind => ({
  get: (v) => orBlank(v.rate[key]),
  set: (v, text) => withRate(v, { [key]: Number(text) }),
});
const tag = (key: keyof ColorTag): Bind => ({
  get: (v) => v.color[key],
  set: (v, text) => ({ ...v, color: { ...v.color, [key]: text } }),
});

export const BINDS: Record<string, Bind> = {
  "rate.mode": { get: (v) => v.rate.mode, set: (v, text) => withRate(v, { mode: text as Mode }) },
  "rate.crf": steering("crf", "crf", (v) => String(v.rate.crf)),
  "rate.kbps": steering("kbps", "bitrate", (v) => orBlank(v.rate.kbps)),
  "rate.sizeMb": steering("sizeMb", "size", (v) => orBlank(v.rate.sizeMb)),
  "rate.passes": amount("passes"),
  "rate.maxKbps": amount("maxKbps"),
  "rate.bufKbps": amount("bufKbps"),
  "rate.lossless": {
    get: (v) => (v.rate.mode === "lossless" ? "1" : "0"),
    set: (v, text) =>
      text === "1" ? withRate(v, { mode: "lossless" }) : v.rate.mode === "lossless" ? withRate(v, { mode: "crf" }) : v,
  },
  bits: { get: (v) => orBlank(v.bits), set: (v, text) => ({ ...v, bits: Number(text) }) },
  chroma: { get: (v) => v.chroma, set: (v, chroma) => ({ ...v, chroma }) },
  "color.primaries": tag("primaries"),
  "color.transfer": tag("transfer"),
  "color.matrix": tag("matrix"),
  "color.range": tag("range"),
  device: { get: (v) => v.device ?? "", set: (v, device) => ({ ...v, device }) },
  keysAtChapters: {
    get: (v) => (v.keysAtChapters ? "1" : "0"),
    set: (v, text) => ({ ...v, keysAtChapters: text === "1" }),
  },
};

export const MODE_NAME: Record<Mode, string> = {
  crf: "ล็อกคุณภาพ",
  bitrate: "บิตเรตเฉลี่ย",
  size: "จำกัดขนาดไฟล์",
  lossless: "Lossless",
  fixed: "ตามชนิดของตัวเข้ารหัส",
  score: "ตั้งคะแนน",
};
/** ช่องที่ใส่เลขแล้วเปลี่ยนวิธีคุม คืนค่าช่องนั้นจึงต้องคืนวิธีคุมด้วย */
const STEERS: Record<string, Mode> = {
  "rate.crf": "crf",
  "rate.kbps": "bitrate",
  "rate.sizeMb": "size",
  "rate.lossless": "lossless",
};
export function resetBind(v: VideoSpec, base: VideoSpec, bind: string): VideoSpec {
  const b = BINDS[bind];
  if (!b) return v;
  const next = b.set(v, b.get(base)),
    mode = STEERS[bind];
  return mode ? withRate(next, { mode: v.rate.mode === mode ? base.rate.mode : v.rate.mode }) : next;
}

const NOW: Record<Mode, string> = {
  crf: "ตอนนี้ล็อกคุณภาพอยู่",
  bitrate: "ตอนนี้คุมด้วยบิตเรตเฉลี่ย",
  size: "ตอนนี้จำกัดขนาดไฟล์อยู่",
  lossless: "ตอนนี้เป็น Lossless",
  fixed: "ขนาดมากับชนิดของตัวเข้ารหัส",
  score: "ตอนนี้ตั้งคะแนนให้โปรแกรมหา crf",
};
/** วิธีคุมคุณภาพตอนนี้ไม่ได้ใช้ช่องนี้เพราะอะไร */
export function idleBind(bind: string | undefined, { rate }: VideoSpec, codec: EncodeCodec): string | null {
  const mine = STEERS[bind ?? ""];
  if (mine && mine !== "lossless" && mine !== rate.mode)
    return `ไม่ได้ใช้ เพราะ${NOW[rate.mode]} ใส่เลขแล้วจะเปลี่ยนมาคุมด้วยช่องนี้`;
  if (bind === "rate.passes" && rate.mode !== "bitrate" && rate.mode !== "size")
    return "ใช้เมื่อคุมด้วยบิตเรตหรือขนาดไฟล์เท่านั้น";
  if ((bind === "rate.maxKbps" || bind === "rate.bufKbps") && !codec.caps.includes(realMode(rate.mode)))
    return `${codec.label} ใช้ช่องนี้ไม่ได้ เพราะ${NOW[rate.mode]}`;
  if (bind === "rate.bufKbps" && !rate.maxKbps) return "ไม่มีผล จนกว่าจะตั้งเพดานบิตเรตด้วย";
  return null;
}

/** เลือกวิธีคุมแล้วแต่ยังไม่ได้ใส่เลขของวิธีนั้น */
export function missingBind(bind: string | undefined, { rate }: VideoSpec): string | null {
  if (bind === "rate.kbps" && rate.mode === "bitrate" && !rate.kbps) return "ยังไม่ได้ใส่บิตเรต";
  if (bind === "rate.sizeMb" && rate.mode === "size" && !rate.sizeMb) return "ยังไม่ได้ใส่ขนาดไฟล์";
  return null;
}
