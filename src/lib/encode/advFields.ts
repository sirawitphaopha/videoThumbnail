/* ช่องทั้งหมดของหน้าตั้งค่าละเอียดของตัวเข้ารหัสหนึ่งตัว (BUGS ข้อ 1075) · ฟังก์ชันล้วน ไม่รู้จักหน้าจอ
   ค่าของตัวเข้ารหัสมาจาก data/fields · ที่โปรแกรมเติมเองคือวิธีคุมคุณภาพ เครื่องเล่นปลายทาง และช่องที่ข้อมูลของตัวนั้นไม่มี
   ตัวที่ไม่มีไฟล์ค่าละเอียด เช่น VP9 ProRes ได้ช่องจากตารางตัวเข้ารหัสแทน */
import type { EncodeCodec, VideoSpec } from "../api";
import { BINDS, MODE_NAME, resetBind } from "./advBinds";
import { realMode, withRate } from "./aim";
import { COLOR_CHOICES } from "./colorTags";
import { qualityWord } from "./describe";
import { defaultExe } from "./exeDefault";
import {
  ENCODE_DEVICES,
  badValue,
  type EncodeField,
  type EncodeFields,
  type FieldChoice,
  type FieldTab,
} from "./fields";

/** label ชื่อบนจอของช่องที่โปรแกรมเติมเอง · tipId กล่องคำอธิบายในทะเบียน ไม่มีคือใช้ความหมายในข้อมูล */
export type AdvField = Omit<EncodeField, "choices"> & {
  label?: string;
  own?: boolean;
  tipId?: string;
  /** ค่าที่ตัวเข้ารหัสที่เพิ่มเองมีเพิ่ม ไม่อยู่ในคู่มือของโปรแกรม (exeFields.ts) */
  added?: boolean;
  /** ตัวที่เลือกอยู่ไม่มีค่านี้ สลับไปตัวนี้แล้วใช้ได้ · id ว่างคือยังไม่มีในเครื่อง */
  swap?: { id: string; title: string };
  choices?: (FieldChoice & { group?: string })[];
};
export type AdvRow = { field: AdvField; depth: number };

const SETUP = "ชุดค่าและมาตรฐาน",
  QUALITY = "คุณภาพ",
  KEYS = "เฟรมหลัก",
  DEVICE = "เครื่องเล่นปลายทาง";
const SOURCE = "ตามต้นฉบับ";
const names = (list: (string | number)[], say = String as (v: string) => string): FieldChoice[] =>
  list.map((v) => ({ value: String(v), label: say(String(v)) }));

/** ช่องที่คุมค่ากลาง ตัวเลือกกับช่วงมาจากตารางตัวเข้ารหัส ไม่ใช่จากคู่มือ */
function bound(f: AdvField, codec: EncodeCodec): AdvField {
  const { bind = "" } = f,
    pick = (choices: FieldChoice[], def: string): AdvField => ({
      ...f,
      kind: "choice",
      choices,
      def,
      words: undefined,
    });
  if (bind.startsWith("color.")) return pick(COLOR_CHOICES[bind.slice(6) as keyof typeof COLOR_CHOICES], SOURCE);
  switch (bind) {
    case "rate.crf": {
      const { min, max, step, default: def } = codec.crf,
        range = `${min} ถึง ${max}${step < 1 ? ` ทีละ ${step}` : ""}`;
      return { ...f, kind: "number", min, max, step, whole: step === 1, words: undefined, def: String(def), range };
    }
    case "rate.kbps":
      return { ...f, kind: "number", min: 1, max: 800000, step: 1, whole: true, unit: "kbps", def: "ไม่มี" };
    case "rate.maxKbps":
      return { ...f, kind: "number", min: 1, max: 800000, step: 1, whole: true, unit: "kbps", def: "ไม่จำกัด" };
    case "rate.bufKbps":
      return { ...f, kind: "number", min: 1, max: 2000000, step: 1, whole: true, unit: "kbit", def: "ตามเพดาน" };
    case "rate.passes":
      return pick(
        names(
          Array.from({ length: codec.passes }, (_, i) => i + 1),
          (n) => `${n} รอบ`,
        ),
        `${Math.min(2, codec.passes)} รอบ`,
      );
    case "rate.lossless":
      return codec.rates.includes("lossless")
        ? f
        : { ...f, use: "no", why: `โปรแกรมยังทำ Lossless ด้วย ${codec.label} ไม่ได้ ใช้ x265 หรือ FFV1 แทน` };
    case "bits":
      return pick(
        names(codec.bits, (b) => `${b} บิต`),
        SOURCE,
      );
    case "chroma":
      return pick(
        names(codec.chroma, (c) => c.split("").join(":")),
        SOURCE,
      );
    default:
      return f;
  }
}

const mine = (f: Pick<AdvField, "name" | "label" | "kind" | "group" | "what"> & Partial<AdvField>): AdvField => ({
  tab: "main",
  own: true,
  use: "yes",
  bind: f.name,
  def: "",
  tip: "",
  range: "",
  ...f,
});
/** ช่องที่โปรแกรมเติมเอง เรียงตามที่จะอยู่ในกลุ่ม · ช่องที่ข้อมูลของตัวเข้ารหัสมีอยู่แล้วถูกตัดออกทีหลัง */
function ownFields(codec: EncodeCodec, keysTab: FieldTab): AdvField[] {
  const by = (mode: EncodeCodec["rates"][number]) => codec.rates.includes(mode),
    sized = by("bitrate") || by("size");
  const all: (AdvField | false)[] = [
    mine({
      name: "rate.mode",
      label: "วิธีคุมคุณภาพ",
      kind: "choice",
      group: QUALITY,
      choices: codec.rates.map((value) => ({ value, label: MODE_NAME[value] })),
      // เลือกได้ในหัวข้อคุณภาพที่เดียว ที่นี่แค่บอกว่าใช้อยู่
      words: [{ value: "score", label: MODE_NAME.score }],
      def: codec.rates[0] ?? "",
      what: "เลือกว่าจะล็อกคุณภาพ บิตเรต หรือขนาดไฟล์",
      tipId: "encode.adv.mode",
    }),
    by("crf") &&
      mine({
        name: "rate.crf",
        label: qualityWord(codec),
        kind: "number",
        group: QUALITY,
        what: codec.crf.higherIsBetter ? "เลขมากชัดกว่า ไฟล์ใหญ่กว่า" : "เลขน้อยชัดกว่า ไฟล์ใหญ่กว่า",
        tipId: "encode.crf",
      }),
    by("bitrate") &&
      mine({
        name: "rate.kbps",
        label: "บิตเรตเฉลี่ย",
        kind: "number",
        group: QUALITY,
        what: "บิตเรตเฉลี่ยของภาพทั้งเรื่อง",
        tipId: "encode.bitrate",
      }),
    by("size") &&
      mine({
        name: "rate.sizeMb",
        label: "ขนาดไฟล์ไม่เกิน",
        kind: "number",
        group: QUALITY,
        min: 1,
        max: 500000,
        step: 1,
        unit: "MB",
        def: "ไม่มี",
        what: "โปรแกรมคิดบิตเรตให้จากขนาดไฟล์กับความยาวของเรื่อง",
        tipId: "encode.target",
      }),
    sized &&
      codec.passes > 1 &&
      mine({
        name: "rate.passes",
        label: "จำนวนรอบ",
        kind: "choice",
        group: QUALITY,
        what: "สองรอบแบ่งบิตได้ดีกว่า แต่ใช้เวลาเพิ่มเกือบเท่าตัว",
        tipId: "encode.adv.passes",
      }),
    codec.caps.length > 0 &&
      mine({
        name: "rate.maxKbps",
        label: "เพดานบิตเรต",
        kind: "number",
        group: QUALITY,
        what: "บิตเรตสูงสุดที่ยอมให้พุ่งในฉากยาก",
        tipId: "encode.adv.cap",
      }),
    codec.caps.length > 0 &&
      mine({
        name: "rate.bufKbps",
        label: "บัฟเฟอร์",
        kind: "number",
        group: QUALITY,
        what: "ช่วงที่ใช้คิดเพดาน ยิ่งใหญ่ยิ่งยอมให้พุ่งได้นาน",
        tipId: "encode.adv.cap",
      }),
    codec.bits.length > 0 &&
      mine({
        name: "bits",
        label: "บิต",
        kind: "choice",
        group: SETUP,
        what: "จำนวนบิตของสีในไฟล์ใหม่",
        tipId: "encode.bits",
      }),
    codec.chroma.length > 0 &&
      mine({
        name: "chroma",
        label: "ความละเอียดสี",
        kind: "choice",
        group: SETUP,
        what: codec.chroma.includes("420")
          ? "4:2:0 เล่นได้ทุกเครื่อง 4:4:4 เก็บสีครบทุกจุด"
          : "4:2:2 เก็บสีครึ่งหนึ่ง 4:4:4 เก็บสีครบทุกจุด",
        tipId: "encode.adv.chroma",
      }),
    mine({
      name: "keysAtChapters",
      label: "เฟรมหลักตรงต้นบท",
      kind: "switch",
      tab: keysTab,
      group: KEYS,
      def: "ปิด",
      what: "กดข้ามไปบทไหน ภาพขึ้นทันทีตรงเฟรมแรกของบทนั้น",
      tipId: "encode.adv.keys",
    }),
    mine({
      name: "device",
      label: "เครื่องที่จะเปิดดู",
      kind: "choice",
      group: DEVICE,
      def: "ไม่เจาะจง",
      choices: ENCODE_DEVICES.map((d) => ({ value: d.id, label: d.name, group: d.group })),
      what: "เลือกแล้วโปรแกรมเตือนเมื่อค่าที่ตั้งเกินที่เครื่องนั้นเล่นได้",
      tipId: "encode.adv.device",
    }),
  ];
  return all.filter((f): f is AdvField => !!f);
}

/** ตัวเข้ารหัสที่ไม่มีไฟล์ค่าละเอียด มีแค่ที่ตารางตัวเข้ารหัสบอก */
function plainFields({ speedParam, presets, tunes, profiles }: EncodeCodec): AdvField[] {
  const f = (name: string, list: string[], what: string): AdvField[] =>
    name && list.length
      ? [
          {
            name,
            tab: "main",
            group: SETUP,
            kind: "choice",
            choices: names(list),
            def: "ตามตัวเข้ารหัส",
            use: "yes",
            what,
            tip: "",
            range: list.join(" "),
          },
        ]
      : [];
  return [
    ...f(speedParam, presets, "ความเร็วแลกกับประสิทธิภาพการบีบ เลขมากเร็วกว่า"),
    ...f("tune", tunes, "ปรับให้เข้ากับชนิดภาพ"),
    ...f("profile", profiles, "ชนิดย่อยของไฟล์ ชนิดที่คุณภาพสูงกว่าไฟล์ใหญ่กว่า"),
  ];
}

/** วางช่องที่โปรแกรมเติมเข้ากลุ่มของมัน วิธีคุมคุณภาพอยู่หัวกลุ่ม ที่เหลือต่อท้าย กลุ่มที่ไม่มีต่อท้ายแท็บ */
function place(given: AdvField[], own: AdvField[]): AdvField[] {
  const out = [...given];
  for (const f of own) {
    const same = (x: AdvField) => x.tab === f.tab && x.group === f.group,
      first = out.findIndex(same),
      last = out.map((x) => x.tab === f.tab && (first < 0 || same(x))).lastIndexOf(true);
    out.splice(f.name === "rate.mode" && first >= 0 ? first : last + 1, 0, f);
  }
  return out;
}

/** ลูกอยู่ใต้แม่เมื่ออยู่กลุ่มเดียวกัน แม่อยู่คนละที่ ลูกอยู่ที่เดิม */
function nested(fields: AdvField[]): AdvRow[] {
  const here = new Set(fields.map((f) => f.name)),
    under = new Map<string, AdvField[]>();
  for (const f of fields) {
    const p = f.parent?.name ?? "",
      key = here.has(p) && p !== f.name ? p : "";
    under.set(key, [...(under.get(key) ?? []), f]);
  }
  const kids = (name: string, depth: number): AdvRow[] =>
    (under.get(name) ?? []).flatMap((field) => [{ field, depth }, ...kids(field.name, depth + 1)]);
  return kids("", 0);
}

/** ทุกแถวของตัวเข้ารหัส เรียงตามแท็บ กลุ่ม แล้วแม่ลูก */
export function advRows(codec: EncodeCodec, data: EncodeFields | null): AdvRow[] {
  if (codec.id === "copy") return [];
  const given: AdvField[] = data?.fields ?? plainFields(codec),
    has = new Set(given.map((f) => f.bind)),
    fields = place(
      given,
      ownFields(codec, data ? "frame" : "main").filter((f) => !has.has(f.bind)),
    ).map((f) => bound(f, codec));
  const parts = new Map<string, AdvField[]>();
  for (const f of fields) {
    const key = `${f.tab} ${f.group}`;
    parts.set(key, [...(parts.get(key) ?? []), f]);
  }
  return [...parts.values()].flatMap(nested);
}

/* ---------- อ่านกับเขียนค่า ว่างคือไม่ได้ตั้ง ---------- */
export const readField = (v: VideoSpec, f: AdvField): string =>
  f.bind ? (BINDS[f.bind]?.get(v) ?? "") : (v.params[f.name] ?? "");

export function writeField(v: VideoSpec, f: AdvField, text: string): VideoSpec {
  if (f.bind) return BINDS[f.bind]?.set(v, text) ?? v;
  const { [f.name]: _old, ...rest } = v.params;
  return { ...v, params: text === "" ? rest : { ...rest, [f.name]: text } };
}
export const resetField = (v: VideoSpec, base: VideoSpec, f: AdvField): VideoSpec =>
  f.bind ? resetBind(v, base, f.bind) : writeField(v, f, readField(base, f));

const one = (text: string) => (text.trim() === "" || Number.isNaN(Number(text)) ? text.trim() : String(Number(text)));
/** รูปที่ส่งจริง 0.10 กับ 0.1 เป็นค่าเดียวกัน */
export function tidyValue(f: AdvField, text: string): string {
  if (f.words?.some((w) => w.value === text)) return text;
  if (f.kind === "number") return one(text);
  if (f.kind === "parts")
    return text
      .split(f.join ?? ":")
      .map(one)
      .join(f.join ?? ":");
  if (f.kind === "matrix") return text.split(",").map(one).join(",");
  return text.trim();
}
export const sameValue = (f: AdvField, a: string, b: string) => a === b || tidyValue(f, a) === tidyValue(f, b);

/** ใส่ค่านี้ไม่ได้เพราะอะไร null คือใส่ได้ */
export function wrongValue(f: AdvField, text: string): string | null {
  return text.trim() === "" ? "ยังไม่ได้ใส่ค่า ไม่อยากตั้งให้กดคืนค่า" : badValue(f, text);
}

/* ---------- ค่าเป็นคำที่คนอ่าน ---------- */
const labelOf = (list: FieldChoice[] | undefined, value: string) => list?.find((c) => c.value === value)?.label;
export function sayValue(f: AdvField, value: string): string {
  const word = labelOf(f.words, value);
  if (word) return word;
  if (f.kind === "switch") return value === (f.on ?? "1") ? "เปิด" : value === (f.off ?? "0") ? "ปิด" : value;
  if (f.kind === "choice") return f.many ? value.split(",").join(" ") : (labelOf(f.choices, value) ?? value);
  return value;
}
/** ค่าที่ใช้เมื่อไม่ตั้ง · known คือค่าที่ตัวเข้ารหัสใช้จริงกับความเร็วและ tune นี้ ไม่รู้แน่ใช้ที่คู่มือเขียน */
export function sayDefault(f: AdvField, known: string | undefined): string {
  if (known !== undefined && !f.bind) return sayValue(f, known);
  return !f.def || f.def.startsWith("แล้วแต่") ? "ตามความเร็วที่เลือก" : sayValue(f, f.def);
}

/** ชุดในโปรแกรมกับชุดรุ่นเก่าไม่มีช่องเครื่องเล่นปลายทางกับตัวเข้ารหัสที่เพิ่มเอง แต่ Rust ส่งมาให้ครบเสมอ */
export const whole = (v: VideoSpec): VideoSpec => ({ ...v, device: v.device ?? "", exe: v.exe ?? "" });

/** ค่าเริ่มต้นเมื่อสลับไปตัวเข้ารหัสที่ชุดไม่ได้ใช้ · เลข crf ของแต่ละตัวคนละมาตรา จึงเริ่มที่ค่ากลางของตัวนั้น ที่เหลือตามชุดเท่าที่ตัวนั้นรับ */
export function freshVideo(codec: EncodeCodec, from: VideoSpec): VideoSpec {
  const only = <T>(list: T[], now: T, none: T) => (list.includes(now) ? now : list.length === 1 ? list[0]! : none),
    // หนังแทบทุกเรื่องเป็น 4:2:0 ตัวที่ไม่รับแบบนั้นจึงใช้ตามต้นฉบับไม่ได้ เริ่มที่แบบแรกที่รับ
    plain = !codec.chroma.length || codec.chroma.includes("420");
  const { rate } = from;
  return {
    ...whole(from),
    encoder: codec.id,
    exe: defaultExe(codec.id),
    rate: withRate(rate, {
      mode: codec.rates.includes(realMode(rate.mode)) ? rate.mode : (codec.rates[0] ?? "crf"),
      crf: codec.crf.default,
      passes: Math.min(rate.passes, codec.passes),
      maxKbps: 0,
      bufKbps: 0,
    }),
    bits: only(codec.bits, from.bits, 0),
    chroma: only(codec.chroma, from.chroma, plain ? "" : codec.chroma[0]!),
    params: {},
    extra: "",
  };
}
