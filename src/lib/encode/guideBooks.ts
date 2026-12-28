/* เล่มอื่นของคู่มือ encode นอกจากค่าของตัวเข้ารหัส (แผน encode ชั้น 3.1)
   เรื่องควรรู้กับตัวกรองภาพมาจากกล่อง ⓘ ชุดตั้งต้นกับเครื่องเล่นมาจากข้อมูลที่โปรแกรมใช้จริง แก้ที่เดียวเปลี่ยนทั้งสองที่ */
import type { EncodePreset, VideoEncodeSpec } from "../api";
import { TIP_FILES, type TipEntry } from "../tips";
import { aimText } from "./aim";
import { ruleText } from "./describe";
import type { GpuParam, GpuParams, GpuTool } from "./data";
import type { DeviceCodec, EncodeDevice } from "./fields";
import type { GuideBook, GuideItem, GuidePart } from "./guide";

const TIPS = TIP_FILES.encode ?? {};
/** ชื่อบนหน้าต่างซ้ำกันได้ จึงใช้รหัสกล่องเป็นตัวหา · ⓘ ของหน้า encode ส่งรหัสนี้มาแล้วไปตรงหัวข้อ */
export type TipItem = GuideItem & { tip: string };

function tipItem(id: string, t: TipEntry): TipItem {
  return {
    tip: id,
    k: t.title ?? id,
    w: t.w.replace(/\n/g, " "),
    ...(t.r && { t: t.r }),
    ...(t.p && { pro: t.p }),
    ...(t.c && { con: t.c }),
    ...(t.o?.length && { v: t.o }),
  };
}
const partOf = (title: string, ids: string[]): GuidePart => ({
  title,
  items: ids.flatMap((id) => (TIPS[id] ? [tipItem(id, TIPS[id])] : [])),
});
const e = (...names: string[]) => names.map((n) => `encode.${n}`);
const p = (...names: string[]) => names.map((n) => `encode.pic.${n}`);
/** กล่องที่เติมค่าลงป้ายตัวแปรเป็นแบบของค่าทีละตัว คู่มือมีเล่มของตัวเข้ารหัสอยู่แล้ว */
export const isBlank = (id: string) => /\{[A-Za-z_]\w*\}/.test(JSON.stringify(TIPS[id] ?? {}));
/** กล่องของหน้าตั้งค่าละเอียดขึ้นครบเอง เพิ่มกล่องใหม่ไม่ต้องมาเติมที่นี่ */
const ADVANCED = Object.keys(TIPS).filter((id) => id.startsWith("encode.adv.") && !isBlank(id));

export const BASICS: GuideBook = {
  id: "basics",
  words: true,
  label: "เรื่องควรรู้",
  intro: "คำอธิบายจากปุ่ม ⓘ ในหน้า encode และชั้นไฟล์ที่แปลง รวมไว้ที่เดียว",
  parts: [
    partOf("เลือกให้ตรงงาน", e("preset", "container", "tracks", "delay", "langs")),
    partOf("คุณภาพกับขนาดไฟล์", e("quality", "crf", "score", "bitrate", "target")),
    partOf("ลองค่าและคะแนนภาพ", e("lab.room", "lab.kinds")),
    partOf("ภาพ", e("bits", "hdr", "size", "view")),
    partOf("ไฟล์ที่ได้", e("split")),
    partOf("เสียงที่แปลง", e("codec.eac3", "codec.pcm")),
    partOf("คิว", e("worth", "know", "segments", "rehearse", "jobs", "priority", "after", "watch")),
    partOf("ตัวเข้ารหัสต้นฉบับ", e("exe.list", "exe.pick")),
    partOf("ชั้นไฟล์ที่แปลง", e("shelf.saved", "shelf.kbps", "shelf.ram", "shelf.proof", "shelf.covers")),
    ...(ADVANCED.length ? [partOf("หน้าตั้งค่าละเอียด", ADVANCED)] : []),
  ],
};
export const FILTERS: GuideBook = {
  id: "filters",
  words: true,
  label: "ตัวกรองภาพ",
  intro: "ทุกตัวปิดไว้ตั้งแต่แรก เปิดในหน้าต่างปรับภาพแล้วเห็นภาพก่อนกับหลังทันที",
  parts: [
    partOf("ภาพรวม", p("window", "found")),
    partOf("ขอบและขนาด", p("crop", "short", "enlarge", "scaler", "aspect", "pad")),
    partOf("ภาพสลับเส้นและเฟรมเรต", p("scan", "deint", "double", "marked", "fps", "dedup", "fade")),
    partOf("ทำความสะอาดและคมชัด", p("noise", "deblock", "deband", "deflicker", "deshake", "sharpen")),
    partOf("สี", p("chroma", "gamma", "temperature", "grade", "lut")),
    partOf("ซับและข้อความ", p("burn", "timecode")),
  ],
};

/** แบ่งบทตามกลุ่ม ลำดับกลุ่มตามที่เจอครั้งแรก */
function grouped<T>(list: T[], groupOf: (x: T) => string, item: (x: T) => GuideItem): GuidePart[] {
  const parts = new Map<string, GuidePart>();
  for (const x of list) {
    const title = groupOf(x),
      part = parts.get(title) ?? { title, items: [] };
    part.items.push(item(x));
    parts.set(title, part);
  }
  return [...parts.values()];
}

/** ค่าหลักของชุด คนรู้ค่าดูแล้วเลือกได้โดยไม่ต้องเปิดชุด */
function presetFacts({ container, video, audio, picture }: VideoEncodeSpec): [string, string][] {
  const { rate } = video,
    how = {
      crf: `crf ${rate.crf}`,
      bitrate: `${rate.kbps.toLocaleString("en-US")} kbps`,
      size: `ไฟล์ไม่เกิน ${rate.sizeMb} MB`,
      lossless: "lossless",
      score: rate.score ? `ตั้งคะแนน ${aimText(rate.score)}` : "",
      fixed: "",
    }[rate.mode];
  return [
    ["ภาพ", [how, video.bits ? `แบบ ${video.bits} บิต` : "บิตเท่าต้นฉบับ"].filter(Boolean).join(" ")],
    ...(picture.short ? [["ขนาดภาพ", `ด้านสั้นไม่เกิน ${picture.short}`] as [string, string]] : []),
    ["กล่องไฟล์", container.toUpperCase()],
    ["เสียง", ruleText(audio)],
  ];
}
export function presetBook(presets: EncodePreset[]): GuideBook {
  return {
    id: "presets",
    words: true,
    label: "ชุดตั้งต้น",
    intro: `ชุดที่มากับโปรแกรม ${presets.length} ชุด เลือกแล้วปรับต่อและบันทึกเป็นชุดของฉันได้`,
    parts: grouped(
      presets,
      (x) => x.group,
      (x) => ({ k: x.name, w: x.note, facts: presetFacts(x.spec) }),
    ),
  };
}

const KINDS = { h264: "H.264", hevc: "H.265", av1: "AV1", vp9: "VP9" };
const HDR_NAMES: Record<string, string> = { hdr10: "HDR10", hdr10plus: "HDR10+", hlg: "HLG", dv: "Dolby Vision" };
/** เครื่องเล่นรับอะไรได้ · ช่องที่ผู้ผลิตไม่ได้บอกไม่เดา */
export function codecText(c: DeviceCodec): string {
  const size = c.maxW && c.maxH ? `ขนาดไม่เกิน ${c.maxW} × ${c.maxH}` : "",
    fps = c.maxFps ? `${size ? "ที่" : "ไม่เกิน"} ${c.maxFps} fps` : "",
    levels = Object.entries(c.levelIn ?? {}).map(([box, level]) => `ในไฟล์ ${box.toUpperCase()} ได้แค่ ${level}`);
  return [
    c.profile,
    c.level && `ระดับ ${c.level}`,
    ...levels,
    `แบบ ${c.bits} บิต`,
    size,
    fps,
    c.maxKbps && `บิตเรตสูงสุด ${c.maxKbps.toLocaleString("en-US")} kbps`,
    c.hdr === null
      ? "HDR ผู้ผลิตไม่ได้บอก"
      : c.hdr.length
        ? `รับ ${c.hdr.map((h) => HDR_NAMES[h] ?? h).join(" ")}`
        : "ไม่รับ HDR",
  ]
    .filter(Boolean)
    .join(" ");
}
export function deviceBook(devices: EncodeDevice[]): GuideBook {
  return {
    id: "devices",
    words: true,
    label: "เครื่องเล่น",
    intro: `เพดานของเครื่องเล่น ${devices.length} แบบ เลือกในหน้าตั้งค่าละเอียดแล้วโปรแกรมเตือนเมื่อเกิน`,
    parts: grouped(
      devices,
      (d) => d.group,
      (d) => ({
        k: d.name,
        w: d.note || "ค่าจากหน้าสเปกของผู้ผลิต",
        v: Object.entries(d.codecs).map(([id, c]) => [KINDS[id as keyof typeof KINDS], codecText(c)]),
        ...(d.containers && { facts: [["กล่องไฟล์", d.containers.map((x) => x.toUpperCase()).join(" ")]] }),
      }),
    ),
  };
}

/** ค่าที่ติดกันและเขียนเหมือนกันทุกช่องรวมเป็นหัวข้อเดียว เช่น input output raw y4m */
function joined(items: GuideItem[]): GuideItem[] {
  const out: GuideItem[] = [];
  const same = (i: GuideItem) => JSON.stringify({ ...i, k: "" });
  for (const i of items) {
    const last = out[out.length - 1];
    if (last && same(last) === same(i)) out[out.length - 1] = { ...last, k: `${last.k} ${i.k}` };
    else out.push(i);
  }
  return out;
}
const BRANDS: Record<GpuTool, string> = { NVEncC: "NVIDIA", QSVEncC: "Intel", VCEEncC: "AMD" };
/** ค่าของโปรแกรมแปลงด้วยการ์ดจอทั้งสามตัว ตัวที่ ffmpeg มีเหมือนกันบอกชื่อใน ffmpeg ด้วย */
export function toolBook({ tools, items }: GpuParams): GuideBook {
  const item = (x: GpuParam): GuideItem => ({
    k: x.name,
    w: x.what,
    ...(x.tip && { t: x.tip }),
    ...(x.subs?.length && { v: x.subs.map((s): [string, string] => [s.name, s.what]) }),
    facts: (
      [
        ["ใช้กับ", x.tools.length === tools.length ? "" : x.tools.map((t) => BRANDS[t]).join(" ")],
        ["รับ", x.range],
        ["ไม่ตั้งใช้", x.default],
        ["ชื่อใน ffmpeg", [...new Set(Object.values(x.ffmpeg ?? {}))].join(" ")],
      ] as [string, string][]
    ).filter((f) => f[1]),
  });
  return {
    id: "cards",
    label: "โปรแกรมการ์ดจอ",
    intro: `${tools.join(" ")} เป็นโปรแกรมแยกที่มีตัวกรองภาพและวิธีอ่านไฟล์ของตัวเอง โปรแกรมนี้ยังไม่ได้เรียกใช้`,
    parts: grouped(items, (x) => x.group, item).map((p) => ({ ...p, items: joined(p.items) })),
  };
}
