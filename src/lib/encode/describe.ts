/* ไฟล์จะออกมาเป็นอะไร เป็นข้อความสั้นที่คนอ่าน (BUGS ข้อ 1069) · ฟังก์ชันล้วน ไม่รู้จักหน้าจอ
   กฎว่าใส่ได้ไหมเป็นของ Rust (venc_check) ที่นี่บอกแค่ว่าตั้งไว้อย่างไร */
import type {
  AudioRule,
  EncodeCodec,
  EncodeContainer,
  EncodeItem,
  EncodeSource,
  EncodeSpec,
  EncodeTable,
  SourceAudio,
  TrackPick,
  VideoEncodeSpec,
} from "../api";
import { codecOf, convertLabel, polished } from "../codecs";
import { ftName } from "../ftypes";
import { fpsText } from "./fps";
import { chromaOf, outSize, sizeWhy } from "./picture";
import type { DynamicRow } from "../api/dynamic";

export const NONE = "—";
export const codecIn = (t: EncodeTable | null, id: string): EncodeCodec | undefined =>
  t?.codecs.find((c) => c.id === id);
/** คำเรียกเลขคุณภาพ ตัวของการ์ดจอไม่ได้เรียกว่า crf */
export const qualityWord = (codec: EncodeCodec | undefined) => (codec?.hardware ? "ค่าคุณภาพ" : "crf");
export const boxIn = (t: EncodeTable | null, id: string): EncodeContainer | undefined =>
  t?.containers.find((c) => c.id === id);
export const extOf = (path: string) => /\.([^.\\/]+)$/.exec(path)?.[1]?.toUpperCase() ?? "";

const CH: Record<number, string> = { 1: "1.0", 2: "2.0", 3: "2.1", 6: "5.1", 7: "6.1", 8: "7.1" };
export const channelText = (n: number) => (CH[n] ? `${CH[n]} ch` : `${n} ch`);
const HDR: Record<string, string> = {
  hdr10: "HDR10",
  hdr10plus: "HDR10+",
  hlg: "HLG",
  pq: "HDR PQ",
  dv: "Dolby Vision",
};
export const hdrText = (hdr: string) => HDR[hdr] ?? "";
/** ความสว่างของไฟล์ใหม่ · dynamic คือคำตอบของ Rust ว่าข้อมูลรายฉากไปด้วยไหม ยังไม่รู้ถือว่าเท่าต้นฉบับ */
function hdrNow(v: EncodeSource["video"], dynamic: DynamicRow[] | undefined): string {
  if (!dynamic || (!v.dv && !v.plus)) return hdrText(v.hdr);
  const kept = dynamic.filter((r) => r.fate !== "drop").map((r) => r.kind);
  if (kept.includes("dv")) return hdrText("dv");
  if (kept.includes("plus")) return hdrText("hdr10plus");
  return hdrText(v.transfer === "arib-std-b67" ? "hlg" : "hdr10");
}
const chromaText = (c: string) => (c ? c.split("").join(":") : "");

/** ชื่อกับค่าของเสียงที่แปลง เช่น AAC 192 kbps 2.0 ch */
export function soundText(s: EncodeSpec): string {
  const c = codecOf(s.codec),
    byRate = ["opus", "ac3"].includes(c.id) || (c.id === "aac" && !(s.encoder === "qaac" && s.p.mode === "TVBR")),
    mp3Rate = c.id === "mp3" && (s.p.mode === "CBR" || s.p.mode === "ABR"),
    label = c.id === "flac" && !c.send ? `FLAC Level ${s.p.level ?? 5}` : convertLabel(s);
  return [
    label + (byRate || mp3Rate ? " kbps" : ""),
    s.channels ? channelText(s.channels) : "",
    polished(s.polish) ? "แต่งเสียง" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** กฎเสียงของชุด ใช้ตอนตั้งหลายเรื่องพร้อมกัน */
export const ruleText = (r: AudioRule) =>
  r.mode === "none"
    ? "ไม่เอาเสียง"
    : r.mode === "copy"
      ? "คัดลอกทุกแทร็ก"
      : `${soundText(r.spec)}${r.alsoCopy ? " และเก็บแทร็กเดิม" : ""}`;

/* ---------- แทร็กทีละแทร็ก ---------- */
export const pickOf = (tracks: TrackPick[], stream: number) => tracks.find((t) => t.stream === stream);
/** กฎที่ใช้กับแทร็กเสียงนี้จริง เอาออกคือ none */
export function audioRuleOf(it: EncodeItem, stream: number): AudioRule {
  const p = pickOf(it.job.tracks, stream);
  return p && !p.keep ? { ...it.job.spec.audio, mode: "none" } : (p?.audio ?? it.job.spec.audio);
}
export const subKept = (it: EncodeItem, stream: number) => pickOf(it.job.tracks, stream)?.keep ?? it.job.spec.subs;
/** ค่าที่ตั้งไว้ของแทร็กนี้ ยังไม่ได้ตั้งได้ค่าตามกฎของชุด */
export const pickNow = (it: EncodeItem, stream: number, keep: boolean): TrackPick =>
  pickOf(it.job.tracks, stream) ?? { stream, keep, audio: null };
/** เปลี่ยนแทร็กเดียว แทร็กอื่นคงเดิม */
export const withPick = (tracks: TrackPick[], p: TrackPick): TrackPick[] =>
  pickOf(tracks, p.stream) ? tracks.map((t) => (t.stream === p.stream ? p : t)) : [...tracks, p];

const audioName = (a: SourceAudio) => `${ftName("audio", a.codec, a.profile)} ${channelText(a.channels)}`;

/* ---------- แถวของ ไฟล์จะออกมาเป็น ---------- */
export type OutField = "container" | "video" | "bits" | "size" | "audio" | "subs" | "chapters" | "fonts" | "cover";
/** why เหตุสั้น ๆ ใต้ค่า · none คือไฟล์ใหม่ไม่มีของนี้ */
export type OutRow = { field: OutField; old: string; now: string; why?: string; none?: boolean };

const count = (n: number, unit: string) => (n ? `${n} ${unit}` : NONE);

/** ชื่อตัวเข้ารหัสที่ไม่ซ้ำชนิดภาพ NVENC H.265 เหลือ NVENC · ตัดเฉพาะทั้งคำ SVT-AV1 ต้องอยู่ครบ */
const besides = ({ label, format }: EncodeCodec) =>
  label
    .split(" ")
    .filter((word) => word !== format)
    .join(" ");

/** ค่าใหม่ที่ไม่ต้องรู้ต้นฉบับ */
function plan(spec: VideoEncodeSpec, table: EncodeTable | null) {
  const codec = codecIn(table, spec.video.encoder),
    box = boxIn(table, spec.container),
    exact = spec.video.rate.mode === "lossless";
  return { codec, box, exact, raw: spec.container === "raw" };
}

export function outRows(
  spec: VideoEncodeSpec,
  table: EncodeTable | null,
  it: EncodeItem | null,
  dynamic?: DynamicRow[],
): OutRow[] {
  const { codec, box, exact, raw } = plan(spec, table),
    src = it?.source ?? null,
    v = src?.video,
    bits = exact || !spec.video.bits ? (v?.bits ?? 0) : spec.video.bits,
    chroma = v ? chromaOf(spec, v) : exact ? "" : spec.video.chroma,
    crop = it?.job.crop,
    sdr = spec.video.hdr === "sdr",
    out = v ? outSize(spec.picture, v, chroma, crop) : null,
    kept = (on: boolean, can: boolean | undefined) => on && can !== false && !raw;
  // ความเร็วที่เป็นคำอ่านรู้เรื่องเอง (slow) ที่เป็นเลขต้องบอกชื่อค่า (preset 4)
  const pace = codec?.speedParam ? spec.video.params[codec.speedParam] : undefined,
    speed = pace && /^\d/.test(pace) ? `${codec?.speedParam} ${pace}` : pace;
  const format = codec ? [codec.format, besides(codec), speed].filter(Boolean).join(" ") : spec.video.encoder;
  return [
    {
      field: "container",
      old: it ? extOf(it.job.src) || NONE : NONE,
      now: raw ? `วิดีโอล้วน${codec?.rawExt ? ` .${codec.rawExt}` : ""}` : (box?.label ?? spec.container.toUpperCase()),
    },
    { field: "video", old: v ? `${ftName("video", v.codec)} ${fpsText(v.fps)}` : NONE, now: format },
    {
      field: "bits",
      old: v ? [`${v.bits} บิต`, chromaText(v.chroma), hdrText(v.hdr)].filter(Boolean).join(" ") : NONE,
      // HDR ต้อง 10 บิตขึ้นไป 8 บิตไม่เขียนว่า HDR ข้อห้ามใต้แถวบอกเหตุผลเอง
      now: bits
        ? [`${bits} บิต`, chromaText(chroma), !v?.hdr ? "" : sdr ? "SDR" : bits < 10 ? "" : hdrNow(v, dynamic)]
            .filter(Boolean)
            .join(" ")
        : "ตามต้นฉบับ",
    },
    {
      field: "size",
      old: v ? `${v.width} × ${v.height}` : NONE,
      now: out ? `${out.w} × ${out.h}` : pictureText(spec),
      why: v ? sizeWhy(spec.picture, v, chroma, crop) : "",
    },
    { field: "audio", old: src ? audioOld(src) : NONE, now: raw ? NONE : audioNow(spec, it), none: raw },
    keepRow(
      "subs",
      src && count(src.subs.length, "แทร็ก"),
      it?.source ? subsNow(it) : null,
      !raw && (spec.subs || !!it?.source),
    ),
    keepRow("chapters", src && count(src.chapters, "บท"), null, kept(spec.chapters, box?.chapters)),
    keepRow("fonts", src && count(src.fonts, "ไฟล์"), null, kept(spec.fonts, box?.fonts)),
    keepRow("cover", src && (src.cover ? "มี" : NONE), null, kept(spec.cover, box?.cover)),
  ];
}

/** ของที่เลือกได้แค่เอาไปหรือไม่เอา · ต้นฉบับไม่มีก็ไม่ต้องบอกว่าเก็บ */
function keepRow(field: OutField, old: string | null, now: string | null, on: boolean): OutRow {
  const text = old === NONE ? NONE : on ? (now ?? old ?? "เก็บไว้") : "ไม่เอา";
  return { field, old: old ?? NONE, now: text, none: text === "ไม่เอา" || text === NONE };
}
function subsNow(it: EncodeItem): string {
  const all = it.source?.subs ?? [],
    n = all.filter((s) => subKept(it, s.stream)).length;
  return !all.length ? NONE : !n ? "ไม่เอา" : n === all.length ? `${n} แทร็ก` : `${n} จาก ${all.length} แทร็ก`;
}
const audioOld = (s: EncodeSource) =>
  !s.audio.length
    ? NONE
    : s.audio.length === 1
      ? audioName(s.audio[0]!)
      : `${s.audio.length} แทร็ก ${audioName(s.audio[0]!)}`;

/** เสียงของไฟล์ใหม่ เช่น แปลง 1 คัดลอก 1 หรือ AAC 192 kbps */
export function audioNow(spec: VideoEncodeSpec, it: EncodeItem | null): string {
  if (!it?.source) return ruleText(spec.audio);
  const rules = it.source.audio.map((a) => audioRuleOf(it, a.stream)).filter((r) => r.mode !== "none"),
    made = rules.filter((r) => r.mode === "convert"),
    copied = rules.length - made.length;
  if (!it.source.audio.length) return NONE;
  if (!rules.length) return "ไม่เอาเสียง";
  const names = [...new Set(made.map((r) => soundText(r.spec)))],
    extra = made.some((r) => r.alsoCopy) ? " และเก็บแทร็กเดิม" : "";
  if (!made.length) return `คัดลอก ${copied} แทร็ก`;
  // จำนวนนำหน้าเหมือนฝั่งต้นฉบับ อ่านเทียบกันได้คำต่อคำ
  const convert =
    names.length === 1 ? `${made.length > 1 ? `${made.length} แทร็ก ` : ""}${names[0]}` : `แปลง ${made.length} แทร็ก`;
  return copied ? `${convert} และคัดลอก ${copied} แทร็ก` : convert + extra;
}

function pictureText(spec: VideoEncodeSpec): string {
  const { short, aspect } = spec.picture;
  return [aspect, short ? `ด้านสั้นไม่เกิน ${short}` : ""].filter(Boolean).join(" ") || "ตามต้นฉบับ";
}

/* ---------- บรรทัดเดียวในคิว ของเดิม → ของใหม่ ---------- */
export const sourceLine = (s: EncodeSource) =>
  [ftName("video", s.video.codec), `${s.video.width} × ${s.video.height}`, `${s.video.bits} บิต`, hdrText(s.video.hdr)]
    .filter(Boolean)
    .join(" ");

export function targetLine(it: EncodeItem, table: EncodeTable | null): string {
  const spec = it.job.spec,
    v = it.source?.video,
    { codec, box, exact, raw } = plan(spec, table),
    bits = exact || !spec.video.bits ? v?.bits : spec.video.bits,
    out = v && outSize(spec.picture, v, chromaOf(spec, v), it.job.crop),
    resized = v && out && (out.w !== v.width || out.h !== v.height);
  return [
    codec?.format ?? spec.video.encoder,
    resized ? `${out.w} × ${out.h}` : "",
    bits ? `${bits} บิต` : "",
    raw ? "วิดีโอล้วน" : (box?.label ?? ""),
  ]
    .filter(Boolean)
    .join(" ");
}

/* ---------- ข้อจำกัดของเว็บปลายทาง (รายงานข้อ 12.13) เตือนอย่างเดียว เว็บเปลี่ยนกฎได้ ---------- */
export type Limit = { on: string; maxSeconds?: number; minFps?: number };
export function limitTexts(limits: Limit[] | undefined, it: EncodeItem): string[] {
  const s = it.source;
  if (!limits || !s) return [];
  const seconds = it.job.cut ? Math.min(it.job.cut[1], s.duration) - it.job.cut[0] : s.duration;
  return limits.flatMap((l) => [
    ...(l.maxSeconds && seconds > l.maxSeconds
      ? [`${l.on} รับยาวไม่เกิน ${l.maxSeconds / 60} นาที แต่เรื่องนี้ยาว ${longText(seconds)}`]
      : []),
    ...(l.minFps && s.video.fps < l.minFps ? [`${l.on} กำหนดไว้ ${l.minFps} fps แต่เรื่องนี้ ${fpsText(s.video.fps)}`] : []),
  ]);
}

/** ความยาวกับเวลาที่เหลือ เช่น 2 ชั่วโมง 8 นาที */
export function longText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds)),
    h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60);
  if (h) return m ? `${h} ชั่วโมง ${m} นาที` : `${h} ชั่วโมง`;
  if (m) return m < 10 && s % 60 ? `${m} นาที ${s % 60} วินาที` : `${m} นาที`;
  return `${s} วินาที`;
}
/** เล็กลงกี่เปอร์เซ็นต์ ค่าติดลบคือใหญ่ขึ้น */
export const savedPercent = (from: number, to: number) => (from > 0 ? Math.round((1 - to / from) * 100) : 0);
