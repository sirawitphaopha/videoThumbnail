/* ชิ้นเล็กของปกหนังผู้ใหญ่ ใช้ร่วมกันในหน้าตรวจทานปก หน้าต่างตั้งค่าปก และหน้าต่างดึงข้อมูล · แยกจาก SetAdultCovers.tsx (BUGS ข้อ 741) */
import { useEffect, useState, type ReactNode } from "react";
import type { CompareImg } from "../../components/ImageCompare";
import { type CoverRec, type Geometry } from "../../lib/api";
import { ADULT_COVER } from "../../lib/coverRatio";
import { coverUrl, uncropped } from "./coverState";
import { candImages, fileInfo, inUse } from "./JavCoverCands";
import type { Part } from "./pixelStage";
import type { Turn } from "./pixelTurn";

export const METHOD_LABEL: Record<string, string> = {
  // คำบอกผล ไม่ใช่คำที่ดูเหมือนยังทำอยู่ (BUGS ข้อ 418 พี่กัน "หาหรือยังไม่หา")
  ps: "ครอปตามปกเล็กของเว็บ",
  memory: "ครอปตามที่จำของค่าย",
  spine: "ครอปตามสันกล่อง",
  aspect: "ครอปตามสัดส่วนปกดีวีดี",
  portrait: "ปกตั้งอยู่แล้ว ไม่ต้องครอป",
  square: "รูปจัตุรัส ยังไม่ได้ครอป",
  // เครต jacket-split ดูแล้วไม่มีสันให้ตัด (BUGS ข้อ 785.1 787.1)
  noSpine: "ปกไม่มีสัน ยังไม่ได้ครอป",
  notCover: "รูปปกติ ยังไม่ได้ครอป",
  manual: "ครอปเอง",
  // ครอปตามใบหน้า (autocrop.rs รูปจัตุรัส FC2 ข้อ 583.9) เดิมไม่มีชื่อ ป้ายขึ้นคำดิบ face (BUGS ข้อ 584.21)
  face: "ครอปตามใบหน้า",
};

/** ครอปด้วยวิธีไหน · เรื่องที่ดึงไว้ก่อนจดรูปจัตุรัสเป็นปกตั้ง ดูจากขนาดจริงแทน (BUGS ข้อ 782) */
export function methodOf(rec: CoverRec): { text: string; sure: boolean } {
  const c = rec.cands?.find((x) => inUse(rec, x));
  const square = rec.method === "square" || (rec.method === "portrait" && !!c && c.w > c.h * 0.8);
  const key = square ? "square" : rec.method;
  // คนกดยืนยันโดยไม่ครอป คือตั้งใจใช้ทั้งรูป ไม่ใช่ยังไม่ได้ครอป (BUGS ข้อ 793)
  if (rec.confirmed && ["square", "noSpine", "notCover", "portrait"].includes(key))
    return { text: "ใช้ทั้งรูป", sure: true };
  return { text: METHOD_LABEL[key] ?? key, sure: (rec.confident && !square) || key === "manual" };
}
export const VERDICT: Record<string, string> = { same: "รูปเดียวกัน", near: "ใกล้กัน", different: "คนละรูป" };
/** รูปเต็มพร้อมกรอบที่ครอป ส่วนนอกกรอบมืดลง · กดแล้วเปิดตัวดูรูป */
export function CropFrame(p: {
  src: string;
  x: number;
  w: number;
  y?: number;
  h?: number;
  height: number;
  spine?: CoverRec["spine"];
  onOpen?: () => void;
}) {
  return (
    <button
      type="button"
      className="jcov-frame"
      style={{ height: p.height }}
      onClick={p.onOpen}
      title="กดดูรูปเต็ม"
      aria-label="ดูรูปเต็ม"
    >
      <img src={p.src} alt="" draggable={false} style={{ height: p.height }} />
      <span
        className="jcov-box"
        style={{
          left: `${p.x * 100}%`,
          width: `${p.w * 100}%`,
          top: `${(p.y ?? 0) * 100}%`,
          bottom: `${(1 - (p.y ?? 0) - (p.h ?? 1)) * 100}%`,
        }}
      />
      {p.spine && <span className="jcov-spine" style={{ left: `${p.spine.x * 100}%`, width: `${p.spine.w * 100}%` }} />}
    </button>
  );
}

/** ปกตั้งที่ได้จากกรอบ แสดงจากรูปเดียว ไม่มีไฟล์ใหม่ */
export function TallPreview(p: {
  src: string;
  x: number;
  w: number;
  y?: number;
  h?: number;
  height: number;
  ratio: number;
  /** กว้างน้อยสุด สันกล่องแคบกว่าปกมาก */
  min?: number;
}) {
  const y = p.y ?? 0,
    h = p.h ?? 1;
  const width = Math.max(p.min ?? 40, Math.round((p.height * p.w * p.ratio) / h));
  const pos = p.w >= 1 ? 0 : (p.x / (1 - p.w)) * 100;
  const posY = h >= 1 ? 0 : (y / (1 - h)) * 100;
  return (
    <span
      className="jcov-tall"
      style={{
        width,
        height: p.height,
        backgroundImage: `url("${p.src}")`,
        backgroundSize: `${100 / p.w}% ${100 / h}%`,
        backgroundPosition: `${pos}% ${posY}%`,
      }}
    />
  );
}

/** สันกล่องคู่กับปกตั้ง ตัดจากรูปเดียวกัน · ไม่มีสันขึ้นแค่ปกตั้ง (BUGS ข้อ 761)
    size ขนาดปก ใส่แล้วเขียนคำว่าสันกับปกไว้กึ่งกลางใต้รูปของตัวเอง (ข้อ 764.1) */
export function SpinePair(p: {
  rec: CoverRec;
  src: string;
  height: number;
  ratio: number;
  flat?: Geometry | null;
  size?: string;
  /** ปุ่มครอปเอง ขึ้นในช่องของเรื่องที่ไม่มีสัน (BUGS ข้อ 790) */
  byHand?: ReactNode;
  /** กดปกหรือสันแล้วดูเต็มจอ */
  onOpen?: (at: "crop" | "spine") => void;
}) {
  const { rec, src, height, ratio, flat } = p;
  if (uncropped(rec))
    return (
      <span
        className="jcov-nocrop small"
        style={{ width: Math.max(p.byHand ? 148 : 0, Math.round(height * ADULT_COVER)), height }}
        data-jcov-nocrop
      >
        ไม่มีสัน ยังไม่ครอป
        {p.byHand}
      </span>
    );
  const tall = <TallPreview src={src} x={rec.x} w={rec.w} y={flat?.y} h={flat?.h} height={height} ratio={ratio} />;
  const open = (at: "crop" | "spine", name: string, pic: ReactNode) =>
    p.onOpen ? (
      <button
        type="button"
        className="jcov-frame"
        title={`กดดู${name}แบบเต็มจอ`}
        aria-label={`ดู${name}`}
        onClick={() => p.onOpen?.(at)}
        data-jcov-tall-open={at}
      >
        {pic}
      </button>
    ) : (
      pic
    );
  return (
    <span className="jcov-pair">
      {rec.spine && (
        <span className="jcov-cap" data-jcov-spine>
          {open(
            "spine",
            "สันกล่อง",
            <TallPreview src={src} x={rec.spine.x} w={rec.spine.w} height={height} ratio={ratio} min={4} />,
          )}
          {p.size && <span className="small jcov-res">สัน</span>}
        </span>
      )}
      <span className="jcov-cap">
        {open("crop", "ปกตั้งที่ครอป", tall)}
        {p.size && (
          <span className="small jcov-res" data-jcov-res="crop">
            ปก {p.size}
          </span>
        )}
      </span>
    </span>
  );
}

/** ขนาดจริงของรูป ยังโหลดไม่เสร็จหรือเปลี่ยนรูปแล้วเป็นว่าง */
export function useNatural(src: string): { w: number; h: number } | null {
  const [pic, setPic] = useState<{ src: string; w: number; h: number } | null>(null);
  useEffect(() => {
    if (!src) return;
    const i = new Image();
    i.onload = () => setPic({ src, w: i.naturalWidth, h: i.naturalHeight });
    i.src = src;
  }, [src]);
  return pic?.src === src ? pic : null;
}

/** รูปทุกแบบของเรื่องนี้ ปกที่ใช้อยู่ขึ้นก่อน ใช้ทั้งตัวดูรูป (ปุ่มสลับ) และหน้าต่างเทียบรูป (BUGS ข้อ 406 406.1) */
export type LocalCover = { path: string; vsChosen: { dhash: number; ahash: number; verdict: string } | null };
export function imagesOf(rec: CoverRec, local: LocalCover[] = []): CompareImg[] {
  const out: CompareImg[] = [];
  const add = (label: string, f?: string | null) => {
    const u = coverUrl(f, rec.at);
    if (f && u && !out.some((o) => o.src === u)) out.push({ label, src: u, info: fileInfo(f) });
  };
  // มีรายการปกจากทุกเว็บแล้วใช้รายการนั้น ไฟล์ที่เหมือนกันเป๊ะรวมเป็นปกเดียวแล้ว · ปกดาวน์โหลดกับปกดีวีดีที่เป็นไฟล์เดียวกันจึงไม่ขึ้นสองปุ่ม (BUGS ข้อ 749.2)
  const cands = candImages(rec);
  if (cands.length) out.push(...cands);
  else {
    const both: [string, string | null][] = [
      ["ปกกล่องดีวีดี", rec.dvd],
      [rec.watermark ? "ปกจากเว็บ" : "ปกฉบับดาวน์โหลด", rec.digital],
    ];
    if (rec.chosen === "digital") both.reverse();
    const twin = rec.between?.verdict === "same" && rec.digital && rec.dvd;
    both.slice(0, twin ? 1 : 2).forEach(([label, f]) => add(label, f));
  }
  add("ปกเดิมในเครื่อง", rec.existingPath);
  // รูปที่พี่กันโหลดไว้เองในโฟลเดอร์ที่ตั้ง (BUGS ข้อ 411)
  local.forEach((l, i) => add(local.length > 1 ? `รูปที่โหลดไว้ ${i + 1}` : "รูปที่โหลดไว้", l.path));
  return out;
}
export const VIEW_NOTE = (rec: CoverRec) =>
  [
    rec.between ? `ปกสองแบบต่างกัน ${rec.between.dhash} บิต (${VERDICT[rec.between.verdict]})` : "",
    rec.existing ? `ปกเดิมต่างจากปกจากเว็บ ${rec.existing.dhash} บิต (${VERDICT[rec.existing.verdict]})` : "",
  ]
    .filter(Boolean)
    .join(" และ ");

/** ปุ่มครอปสองปุ่ม ใช้ทั้งการ์ด หน้าต่างตั้งค่าปก และใต้ปกในแผงรายละเอียด (BUGS ข้อ 745 874) */
export const CROP_FINE_TIP = "ลากขอบกรอบทีละจุดภาพ ซูมดูใกล้ ๆ ได้";
export const CROP_TURN_TIP = "เปิดหน้าต่างครอปแบบปกติ หมุน พลิก เอียง และเติมขอบได้";

const PAD = "#f6dbe5";
export const isTurned = <T extends Turn>(g: T | null | undefined): g is T =>
  !!g && (g.rotate !== 0 || g.flip || Math.abs(g.tilt ?? 0) >= 0.001);

/** กรอบของรายการนี้ นับบนรูปที่หมุนพลิกเอียงแล้ว */
export const partOfRec = (rec: CoverRec): Part =>
  rec.geo ? { x: rec.geo.x, w: rec.geo.w, y: rec.geo.y, h: rec.geo.h } : { x: rec.x, w: rec.w };

/** ค่าครอปเต็มชุดของรายการนี้ ใช้กับหน้าต่างหมุนพลิกเอียงและตัวดูรูป */
export const geoOfRec = (rec: CoverRec): Geometry =>
  rec.geo ?? { rotate: 0, flip: false, mode: "free", x: rec.x, y: 0, w: rec.w, h: 1, pad: PAD, tilt: 0, aspect: "" };

/** กรอบที่ครอปเองเป็นค่าที่ส่งไปเก็บ · สูงเต็มภาพส่งแค่ขอบซ้ายขวา กรอบเตี้ยกว่าภาพหรือรูปที่หมุนไว้ส่งค่าครอปเต็มชุด (BUGS ข้อ 404.1)
    เดิมส่งหมุน 0 ทุกครั้ง รูปที่หมุนหรือพลิกไว้แล้วมาครอปเองต่อ การหมุนหายไปเงียบ ๆ (BUGS ข้อ 741) */
export function cropPatch(rec: CoverRec, p: Required<Part>): { x: number; w: number } | { geo: Geometry } {
  const turn = isTurned(rec.geo) ? rec.geo : null;
  if (!turn && p.y <= 0.0005 && p.h >= 0.9995) return { x: p.x, w: p.w };
  return {
    geo: {
      rotate: turn?.rotate ?? 0,
      flip: turn?.flip ?? false,
      tilt: turn?.tilt ?? 0,
      mode: "free",
      pad: PAD,
      aspect: "",
      ...p,
    },
  };
}
