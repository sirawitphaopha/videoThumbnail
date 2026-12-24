/* ค่าที่ต่างจากชุด เป็นชื่อกับความหมายที่คนอ่าน (BUGS ข้อ 1105) · ฟังก์ชันล้วน ไม่รู้จักหน้าจอ
   ค่าของตัวเข้ารหัสอ่านจากช่องของหน้าตั้งค่าละเอียด (advFields.ts) ที่เหลือเป็นชื่อเดียวกับที่หน้า encode ใช้ */
import type { EncodedChange, EncodeTable, VideoEncodeSpec } from "../api";
import { advRows, sayValue, type AdvField } from "./advFields";
import { boxIn, codecIn, soundText } from "./describe";
import type { EncodeFields } from "./fields";
import { scoreName } from "./labScore";

/** from null คือบอกของเดิมไม่ได้ · code ชื่อที่ตัวเข้ารหัสใช้ เช่น aq-mode */
export type UsedRow = { name: string; label: string; code: string; what: string; from: string | null; to: string };

const UNSET = "ไม่ได้ตั้ง";
const onOff = (v: string) => (v === "1" ? "เปิด" : v === "0" ? "ปิด" : v);
const keep = (v: string) => (v === "1" ? "เก็บไว้" : "ไม่เอา");
type Plain = [label: string, say?: (v: string) => string];
const word = (words: Record<string, string>) => (v: string) => words[v] ?? v;

const PLAIN: Record<string, Plain> = {
  extra: ["ค่าที่พิมพ์เพิ่มเอง"],
  "rate.score.kind": ["แบบวัดของคะแนนที่ตั้ง", scoreName],
  "rate.score.value": ["คะแนนที่ตั้ง"],
  hdr: ["HDR", word({ keep: "เก็บ HDR", sdr: "แปลงเป็น SDR" })],
  subs: ["ซับ", keep],
  chapters: ["บท", keep],
  fonts: ["ฟอนต์", keep],
  cover: ["ปก", keep],
  "audio.mode": ["เสียง", word({ copy: "คัดลอก", convert: "แปลง", none: "ไม่เอาเสียง" })],
  "audio.alsoCopy": ["เก็บแทร็กเสียงเดิมด้วย", onOff],
  "picture.short": ["ด้านสั้นไม่เกิน"],
  "picture.aspect": ["สัดส่วนภาพ"],
  "picture.aspectFit": ["วิธีจัดภาพ", word({ crop: "ตัดส่วนเกิน", blur: "พื้นหลังเบลอ", pad: "เติมขอบดำ" })],
};
/** ตัวกรองภาพ กุญแจคือชื่อต่อจาก picture.filters. ท่อนแรก */
const FILTER: Record<string, Plain> = {
  scan: ["ภาพสลับเส้น", word({ deint: "แก้สลับเส้น", ivtc: "คืนฟิล์ม", ivtcAnime: "คืนฟิล์มแบบอนิเมะ" })],
  deint: ["ตัวกรองแก้สลับเส้น"],
  double: ["เฟรมเรตสองเท่า", onOff],
  onlyMarked: ["แก้เฉพาะเฟรมที่เป็น", onOff],
  fps: ["เฟรมเรต", word({ cfr: "คงที่", cap: "ไม่เกิน", smooth: "แทรกเฟรมให้ลื่น" })],
  scaler: ["วิธีย่อ"],
  enlarge: ["ขยายภาพที่เล็กกว่า", onOff],
  noise: ["ลดนอยส์"],
  deband: ["แก้สีเป็นขั้น"],
  deblock: ["แก้ภาพเป็นบล็อก"],
  sharpen: ["เพิ่มความคม"],
  chroma: ["เกลี่ยสี"],
  color: ["สี"],
  lut: ["LUT"],
  rotate: ["หมุนภาพ"],
  flip: ["กลับด้าน", word({ h: "ซ้ายเป็นขวา", v: "บนเป็นล่าง" })],
  pad: ["เติมขอบ"],
  fadeIn: ["จอดำต้นเรื่อง"],
  fadeOut: ["จอดำท้ายเรื่อง"],
  dedup: ["ลบเฟรมซ้ำ", onOff],
  deflicker: ["แก้ภาพวูบวาบ", onOff],
  deshake: ["กันภาพสั่น", onOff],
  logo: ["โลโก้"],
  text: ["ข้อความบนภาพ"],
  aspectX: ["ส่วนของภาพที่เก็บ"],
};
const PART: Record<string, string> = {
  kind: "วิธี",
  level: "ระดับ",
  mode: "แบบ",
  value: "ค่า",
  brightness: "ความสว่าง",
  contrast: "คอนทราสต์",
  saturation: "ความสด",
  gamma: "แกมมา",
  temperature: "อุณหภูมิสี",
  shadows: "เงา",
  mids: "กลาง",
  highs: "สว่าง",
  gray: "ขาวดำ",
  top: "บน",
  bottom: "ล่าง",
  left: "ซ้าย",
  right: "ขวา",
  size: "ขนาด",
  alpha: "ความทึบ",
  corner: "ตำแหน่ง",
  path: "ไฟล์",
  timecode: "รหัสเวลา",
};

function plainOf(name: string): Plain {
  const known = PLAIN[name];
  if (known) return known;
  const [key = "", ...rest] = name.replace(/^picture\.filters\./, "").split("."),
    [label, say] = FILTER[key] ?? [name];
  return [[label, ...rest.map((r) => PART[r] ?? r)].join(" "), say];
}

export function usedRows(
  changed: EncodedChange[],
  spec: VideoEncodeSpec,
  table: EncodeTable | null,
  data: EncodeFields | null,
): UsedRow[] {
  const codec = codecIn(table, spec.video.encoder),
    fields = new Map<string, AdvField>();
  for (const { field } of codec ? advRows(codec, data) : []) {
    if (field.bind) fields.set(field.bind, field);
    fields.set(field.name, field);
  }
  const say = (v: string, text: (v: string) => string) => (v === "" ? UNSET : text(v));
  const row = ({ name, from, to }: EncodedChange): UsedRow => {
    const f = fields.get(name);
    if (f) {
      const text = (v: string) => say(v, (x) => sayValue(f, x));
      return { name, label: f.label ?? "", code: f.label ? "" : f.name, what: f.what, from: text(from), to: text(to) };
    }
    const [label, text = String] =
      name === "encoder"
        ? (["ตัวเข้ารหัส", (v: string) => codecIn(table, v)?.label ?? v] as const)
        : name === "container"
          ? (["กล่องไฟล์", (v: string) => boxIn(table, v)?.label ?? v.toUpperCase()] as const)
          : plainOf(name);
    return { name, label, code: "", what: "", from: say(from, text), to: say(to, text) };
  };
  // ค่าแปลงเสียงมีหลายช่องย่อยที่อ่านแยกกันไม่รู้เรื่อง บอกเป็นชื่อเสียงที่ได้แถวเดียว
  const sound = changed.some((c) => c.name.startsWith("audio.spec")),
    rest = changed.filter((c) => !c.name.startsWith("audio.spec")).map(row);
  return sound
    ? [
        ...rest,
        { name: "audio.spec", label: "ค่าแปลงเสียง", code: "", what: "", from: null, to: soundText(spec.audio.spec) },
      ]
    : rest;
}
