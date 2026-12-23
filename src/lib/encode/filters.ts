/* ค่าที่หน้าต่างปรับภาพกำลังแก้ หมวดไหนเปิดอยู่ ปิดทั้งหมวด และคำสั้นที่บอกว่าปรับอะไรไว้ (BUGS ข้อ 1074)
   ฟังก์ชันล้วน ไม่รู้จักหน้าจอ */
import type { Burn, Edges, EncodeItem, EncodeJob, EncodeLook, PictureFilters, PictureSpec } from "../api";
import { FILTERS_OFF, filtersOf, NO_EDGES } from "./filtersOff";
import { rateText } from "./fps";
import { sameSpec } from "./same";

/** ค่าที่หน้าต่างกำลังแก้ ภาพไปกับชุด ขอบกับซับเป็นของเรื่องนั้นเรื่องเดียว */
export type PicDraft = {
  short: number;
  aspect: string;
  aspectFit: string;
  filters: PictureFilters;
  crop: Edges | null;
  burn: Burn | null;
};
export const draftOf = (p: PictureSpec, own: Pick<EncodeJob, "crop" | "burn"> = {}): PicDraft => ({
  short: p.short,
  aspect: p.aspect,
  aspectFit: p.aspectFit,
  filters: filtersOf(p),
  crop: own.crop ?? null,
  burn: own.burn ?? null,
});
export const pictureOf = ({ short, aspect, aspectFit, filters }: PicDraft): PictureSpec => ({
  short,
  aspect,
  aspectFit,
  filters,
});

const { deint, double, onlyMarked } = FILTERS_OFF;
/** ช่องลูกที่ช่องแม่ปิดอยู่กลับเป็นค่าตั้งต้น ปิดแล้วจึงตรงกับชุดเดิมทุกช่อง ไม่ขึ้นว่าแก้จากชุด */
export function tidy(d: PicDraft): PicDraft {
  const f = d.filters,
    crop = d.crop && Object.values(d.crop).some(Boolean) ? d.crop : null,
    // ชุดเดิมบางชุดไม่บอกวิธี ว่างคือตัดข้าง
    aspectFit = d.aspect ? d.aspectFit : "",
    cutting = !!d.aspect && aspectFit !== "pad" && aspectFit !== "blur";
  return {
    ...d,
    crop,
    aspectFit,
    filters: {
      ...f,
      ...(f.scan === "deint" ? {} : { deint, double, onlyMarked }),
      fps: f.fps.mode ? f.fps : FILTERS_OFF.fps,
      noise: f.noise.kind ? f.noise : FILTERS_OFF.noise,
      sharpen: f.sharpen.kind ? f.sharpen : FILTERS_OFF.sharpen,
      scaler: d.short || d.aspect ? f.scaler : FILTERS_OFF.scaler,
      aspectX: cutting ? f.aspectX : FILTERS_OFF.aspectX,
      logo: f.logo?.path ? f.logo : null,
      text: f.text?.value || f.text?.timecode ? f.text : null,
    },
  };
}

/* ---------- หมวด ---------- */
export const PIC_TABS = ["crop", "size", "scan", "fps", "clean", "sharp", "color", "text"] as const;
export type PicTab = (typeof PIC_TABS)[number];
const KEYS: Record<PicTab, (keyof PictureFilters)[]> = {
  crop: [],
  size: ["scaler", "enlarge", "rotate", "flip", "pad", "aspectX"],
  scan: ["scan", "deint", "double", "onlyMarked"],
  fps: ["fps", "dedup", "fadeIn", "fadeOut"],
  clean: ["noise", "deblock", "deband", "deflicker", "deshake"],
  sharp: ["sharpen", "chroma"],
  color: ["color", "lut"],
  text: ["logo", "text"],
};
export const tabOn = (d: PicDraft, tab: PicTab): boolean =>
  KEYS[tab].some((k) => !sameSpec(d.filters[k], FILTERS_OFF[k])) ||
  (tab === "crop" && !!d.crop) ||
  (tab === "text" && !!d.burn) ||
  (tab === "size" && (d.short > 0 || !!d.aspect));

/** ปิดทั้งหมวด หมวดอื่นคงเดิม */
export function tabOff(d: PicDraft, tab: PicTab): PicDraft {
  const off = Object.fromEntries(KEYS[tab].map((k) => [k, FILTERS_OFF[k]])),
    next = { ...d, filters: { ...d.filters, ...off } };
  if (tab === "crop") return { ...next, crop: null };
  if (tab === "text") return { ...next, burn: null };
  if (tab === "size") return { ...next, short: 0, aspect: "", aspectFit: "" };
  return next;
}

/* ---------- คำสั้น ---------- */
const SCAN = { "": "", deint: "แก้สลับเส้น", ivtc: "คืนฟิล์ม", ivtcAnime: "คืนฟิล์ม" };
/** ปรับอะไรไว้บ้าง เรียงตามลำดับที่ทำจริง ว่างคือไม่ได้ปรับ */
export function adjusted(d: PicDraft): string[] {
  const f = d.filters,
    { gray, ...tone } = f.color,
    { gray: _gray, ...flat } = FILTERS_OFF.color;
  const list: [unknown, string][] = [
    [f.scan, SCAN[f.scan]],
    [d.crop, "ตัดขอบ"],
    [f.noise.kind, "ลดนอยส์"],
    [f.deblock, "แก้บล็อก"],
    [f.rotate, `หมุน ${f.rotate}°`],
    [f.flip, "กลับด้าน"],
    [d.aspect, `สัดส่วน ${d.aspect}`],
    [d.short, `ด้านสั้น ${d.short}`],
    [f.deband, "แก้สีเป็นขั้น"],
    [f.sharpen.kind, "เพิ่มความคม"],
    [f.chroma, "เกลี่ยสี"],
    [!sameSpec(tone, flat), "ปรับสี"],
    [gray, "ขาวดำ"],
    [f.lut, "LUT"],
    [d.burn, "ฝังซับ"],
    [f.logo, "โลโก้"],
    [f.text?.value, "ข้อความ"],
    [f.text?.timecode, "รหัสเวลา"],
    [f.fadeIn || f.fadeOut, "จอดำหัวท้าย"],
    [f.dedup, "ลบเฟรมซ้ำ"],
    [f.deflicker, "แก้ภาพวูบวาบ"],
    [f.deshake, "กันภาพสั่น"],
    [f.fps.mode, f.fps.mode === "cap" ? `ไม่เกิน ${rateText(f.fps.value)}` : rateText(f.fps.value)],
    [!sameSpec(f.pad, NO_EDGES), "เติมขอบ"],
  ];
  return list.filter(([on]) => on).map(([, text]) => text);
}

/* ---------- ขอบ ---------- */
export type Side = keyof Edges;
export const SIDES: Side[] = ["top", "bottom", "left", "right"];
export const SIDE_NAME: Record<Side, string> = { top: "บน", bottom: "ล่าง", left: "ซ้าย", right: "ขวา" };
/** ด้านที่เป็นเลขคี่แต่สีเก็บครึ่งความละเอียดจึงตัดไม่ได้ · 4:2:2 ห้ามเฉพาะซ้ายขวา 4:4:4 ตัดได้ทุกเลข */
export const needsEven = (side: Side, chroma: string) =>
  chroma === "420" || (chroma === "422" && (side === "left" || side === "right"));
export const oddSides = (crop: Edges | null, chroma: string): Side[] =>
  crop ? SIDES.filter((s) => crop[s] % 2 === 1 && needsEven(s, chroma)) : [];
export const edgesText = (e: Edges) => SIDES.map((s) => `${SIDE_NAME[s]} ${e[s]}`).join(" ");

/* ---------- ที่โปรแกรมหาให้ ---------- */
/** ยังไม่มีผล ใช้แทนเพื่อไม่ต้องเช็กทุกจุด */
export const NO_LOOK: EncodeLook = {
  crop: null,
  scan: { kind: "unknown", order: "", share: 0, text: "" },
  black: { start: 0, end: 0 },
};
/** ขอบดำที่เจอจริง ไม่มีขอบได้ null */
export function barsOf(look: EncodeLook | null | undefined): (Edges & { sure: boolean }) | null {
  const c = look?.crop;
  return c && SIDES.some((s) => c[s] > 0) ? c : null;
}
export const edgesOf = ({ top, bottom, left, right }: Edges): Edges => ({ top, bottom, left, right });

type ScanFix = Pick<PictureFilters, "scan" | "onlyMarked"> & { label: string };
/** วิธีแก้ที่ตรงกับภาพที่เจอ · ปนกันแก้เฉพาะเฟรมที่เป็น คืนฟิล์มทั้งเรื่องแล้วช่วงที่เป็นวิดีโอจะกระตุก */
export function scanFix(look: EncodeLook | null | undefined, anime = false): ScanFix | null {
  switch (look?.scan.kind) {
    case "interlaced":
      return { scan: "deint", onlyMarked: false, label: "แก้สลับเส้น" };
    case "telecine":
      return { scan: anime ? "ivtcAnime" : "ivtc", onlyMarked: false, label: "คืนฟิล์ม" };
    case "mixed":
      return { scan: "deint", onlyMarked: true, label: "แก้เฉพาะเฟรมที่เป็น" };
    default:
      return null;
  }
}
/** เรื่องนี้ปรับภาพอะไรไว้บ้าง */
export const adjustedOf = ({ job }: Pick<EncodeItem, "job">) => adjusted(draftOf(job.spec.picture, job));
