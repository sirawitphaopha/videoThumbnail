/* ไอคอน ชื่อ และตัวเลือกของหน้าต่างทำภาพเคลื่อนไหว ที่เดียว (BUGS ข้อ 1113 1073) */
import type { DdOption } from "../../../components/dropdown/types";
import {
  IbFrameNext,
  IbFramePrev,
  IbLoop,
  IbPlay,
  IbShiftTime,
  IbSwap,
  IbTools,
  IcGallery,
} from "../../../components/icons";
import { IcGlobe, IcGrain, IcNothing, IcSparkle } from "../../../components/icons/encode";
import type { AnimKind, AnimSpec } from "../../../lib/api/anim";
import { evenRate, EFFORT, fpsCap } from "../../../lib/scene/animSpec";

type Mark = (p: { size?: number }) => React.ReactElement;
const S = 14;

export const KIND_MARK: Record<AnimKind, Mark> = { gif: IcGallery, webp: IcGlobe, avif: IcSparkle };
export const KIND_SAY: Record<AnimKind, string> = {
  gif: "เปิดได้ทุกที่ ไฟล์ใหญ่ที่สุด",
  webp: "เปิดได้ในเบราว์เซอร์ เล็กกว่า GIF มาก",
  avif: "เล็กที่สุดและสีดีที่สุด โปรแกรมเก่าเปิดไม่ได้",
};

const THREE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });
/** 11.988 ไม่มีศูนย์ท้าย */
export const num = (v: number) => THREE.format(v);

export const PLAYS: DdOption<AnimSpec["play"]>[] = [
  { value: "forward", label: "เล่นตรง", icon: <IbPlay size={S} /> },
  { value: "back", label: "เล่นย้อน", icon: <IbFramePrev size={S} /> },
  { value: "bounce", label: "ไปแล้วกลับ", icon: <IbSwap size={S} /> },
];
export const LOOPS: DdOption<string>[] = [0, 1, 2, 3, 5, 10, 20].map((n) => ({
  value: String(n),
  label: n ? `${n} รอบ` : "วนตลอด",
  icon: n ? <IbFrameNext size={S} /> : <IbLoop size={S} />,
}));

/** เฟรมเรตที่เลือกได้ แบบที่หนังเรื่องนี้เกินเพดานของชนิดนั้นจางพร้อมเหตุผล */
export function rateOptions(kind: AnimKind, film: number | null): DdOption<AnimSpec["fps"]["mode"]>[] {
  const cap = fpsCap(kind),
    icon = <IbShiftTime size={S} />,
    over = (rate: number) => (rate > cap ? `ได้ ${num(rate)} เฟรมต่อวินาที เกินเพดาน ${cap}` : undefined),
    say = (rate: number) => (film ? num(rate) : undefined);
  return [
    { value: "half", label: "ครึ่งหนึ่งของหนัง", note: say((film ?? 0) / 2), off: over((film ?? 0) / 2), icon },
    { value: "same", label: "เท่าหนัง", note: say(film ?? 0), off: over(film ?? 0), icon },
    { value: "own", label: "กำหนดเอง", icon: <IbTools size={S} /> },
  ];
}
/** เปลี่ยนมากำหนดเอง เริ่มจากค่าที่เว้นเฟรมเท่ากัน */
export const firstOwn = (kind: AnimKind, film: number | null) => evenRate(kind, film ?? 24);

/** ชื่อแบบไล่สีตาม paletteuse ของ ffmpeg ตรงตัว · ว่างคือให้ gifski เลือกเอง */
export const DITHERS: DdOption<string>[] = [
  { value: "", label: "อัตโนมัติ", note: "gifski", icon: <IcSparkle size={S} /> },
  { value: "none", label: "ไม่ไล่สี", icon: <IcNothing size={S} /> },
  ...(
    [
      ["sierra2_4a", "ค่าตั้งต้นของ ffmpeg"],
      ["floyd_steinberg", ""],
      ["sierra2", ""],
      ["sierra3", ""],
      ["burkes", ""],
      ["atkinson", ""],
      ["heckbert", "แบบง่าย"],
      ["bayer", "ลายตาราง"],
    ] as const
  ).map(([value, note]) => ({ value, label: value, note: note || undefined, icon: <IcGrain size={S} /> })),
];
export const BITS: DdOption<string>[] = [
  { value: "8", label: "8 บิต", note: "เปิดได้กว้างกว่า", icon: <IcGrain size={S} /> },
  { value: "10", label: "10 บิต", note: "ไล่สีเนียนกว่า", icon: <IcSparkle size={S} /> },
];

/** บอกเป็นชื่อที่เครื่องมือตัวนั้นใช้ */
export function effortText(kind: AnimKind, v: number): string {
  if (kind === "gif") return ["เร็ว", "ปกติ", "ละเอียด"][v] ?? "";
  return kind === "webp" ? `ระดับ ${v}` : `preset ${EFFORT.avif.most - v}`;
}
