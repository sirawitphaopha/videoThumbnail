/* ขนาดกับภาพของภาพค้างในส่วนเลือกช่วง วัดที่ว่าง หาภาพตรงเฟรม จำภาพล่าสุดไว้แสดงแทนระหว่างรอ · แยกจาก RestPeek.tsx */
import { useEffect, useState } from "react";
import { vidApi, type VidTable } from "../../lib/api";
import { seekOf, type Framerate } from "../../lib/vidFrames";
import { cachedPeek, framePeek, onPeekCached } from "../watch/peekCache";
import { COS, LAP, SIDE, TUCK } from "./RestSides";

const PEEK_H = 108;
/** ภาพค้างสูงตามที่ว่าง ไม่ต่ำกว่าภาพตอนชี้ ไม่เกิน 720 จุด (ขอภาพจากหนังตามความสูงนี้ ภาพไม่แตก BUGS ข้อ 179) */
const REST_MAX = 720;

export function useRestImage(p: {
  movie: string;
  table: VidTable;
  fr: Framerate;
  n: number;
  aspect: number;
  band: HTMLDivElement | null;
  onStep?: (d: number) => void;
}) {
  const [, setVer] = useState(0);
  const [bw, setBw] = useState(0);
  const [bh, setBh] = useState(0);
  const [shot, setShot] = useState<{ a: number; url: string } | null>(null);
  /** ภาพที่ขึ้นล่าสุดกับเวลาของภาพนั้น เลือกจุดใหม่แล้วภาพเดิมค้างจนภาพใหม่มา สลับทีเดียว ไม่ขึ้นตัวหมุนคั่น (BUGS ข้อ 175.104 "เอาออกจากตอนเลือกเเตกเฟรมด้วย") */
  const [last, setLast] = useState<{ movie: string; img: string; ms: number } | null>(null);
  useEffect(() => onPeekCached(() => setVer((v) => v + 1)), []);
  useEffect(() => {
    const el = p.band;
    if (!el) return;
    const take = () => {
      setBw(el.clientWidth);
      setBh(el.clientHeight);
    };
    const ro = new ResizeObserver(take);
    ro.observe(el);
    take();
    return () => ro.disconnect();
  }, [p.band]);
  // ความสูงของภาพค้างตามที่ว่าง หักบรรทัดเวลาใต้ภาพ ภาพกว้างไม่เกินที่ว่าง (BUGS ข้อ 179)
  const ar = p.aspect > 0.2 && p.aspect < 5 ? p.aspect : 16 / 9;
  // มีแถบเฟรมข้างเคียง (179.19 179.23) ภาพกลางกว้างไม่เกินครึ่งหนึ่งของที่ว่าง เหลือที่ซ้ายขวาให้เฟรมข้างเคียงใหญ่ขึ้น
  const restH = Math.max(
    PEEK_H,
    Math.min(REST_MAX, p.table.h || REST_MAX, bh - 40, Math.floor((p.onStep ? bw * 0.52 : bw - 24) / ar)),
  );
  // เฟรมข้างเคียงสอดหลังขอบภาพกลาง TUCK ซ้อนกันเอง LAP เอียงแล้วกว้าง COS เท่า ช่องลูกศร 50 จุด (179.27 ลูกศรชิดขอบ) สูงไม่เกิน 80% ของภาพกลาง (RestSides.tsx)
  // ("ภาพตัวอย่าง เราบอกว่าใหญ่กว่านี้" 179.23)
  // เผื่อขอบใกล้ที่ขยายตามมุมมองอีก 10% (วัดที่จอ 1920 เดิมล้นใต้ลูกศร)
  const vwMax = (bw / 2 - 56 - (restH * ar) / 2) / (0.5 - TUCK + (1 - LAP) * (SIDE - 1) + 0.5);
  const sideH = Math.max(40, Math.floor(Math.min(restH * 0.8, vwMax / (COS * 1.18) / ar)));
  // ขอภาพเป็นขั้นละ 120 จุด ย่อขยายหน้าต่างทีละนิดไม่ขอภาพใหม่ทุกจุด
  const reqH = Math.min(p.table.h || REST_MAX, Math.ceil(restH / 120) * 120);
  // ภาพตอนชี้เส้นเวลาสูงเท่าภาพค้าง ภาพแตกได้ (BUGS ข้อ 179.4 พี่กันสั่ง "เอาภาพนี้ขยายให้เต็มเลย เเตกไม่เป็นไร") · ตั้งตัวแปร --peek-h บนที่ว่าง สไตล์ใน framegrab.css
  useEffect(() => {
    if (p.band && bh) {
      p.band.style.setProperty("--peek-h", `${restH}px`);
      p.band.style.setProperty("--lab-gap", `${Math.max(0, Math.round((bh - restH) / 2))}px`);
    }
  }, [p.band, restH, bh]);
  // ภาพตรงเฟรมเริ่มของช่วง ขอหลังช่วงนิ่ง 120 ms (พิมพ์เวลาทีละตัวไม่ขอทุกตัว) คำตอบของช่วงเก่าที่มาทีหลังไม่ใช้
  useEffect(() => {
    if (!bh) return;
    let live = true;
    const a = p.n;
    const tm = setTimeout(() => {
      vidApi.frames(p.movie, seekOf(p.table, a), 1, reqH).then(
        (v) => {
          if (live && v[0]) setShot({ a, url: v[0] });
        },
        () => {},
      );
    }, 120);
    return () => {
      live = false;
      clearTimeout(tm);
    };
  }, [p.movie, p.n, reqH, bh > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const keys = p.table.keys;
  let key = 0;
  for (let lo = 0, hi = keys.length - 1; lo <= hi;) {
    const m = (lo + hi) >> 1;
    if (keys[m] <= p.n) {
      key = keys[m];
      lo = m + 1;
    } else hi = m - 1;
  }
  // ภาพตรงเฟรมจากที่ถอดไว้ของเส้นใกล้ช่วงที่เลือกขึ้นทันที ไม่ต้องรอขอภาพแยก (BUGS ข้อ 175.22)
  const exact = (shot?.a === p.n ? shot.url : null) ?? framePeek(p.movie, p.n);
  // ใช้ภาพคีย์เฟรมได้เฉพาะเมื่อจุดเริ่มอยู่ตรงคีย์เฟรมนั้นพอดี ไม่เอาภาพของจุดอื่นมาแทน อาจเป็นคนละฉาก (BUGS ข้อ 175.43)
  const img = exact ?? (key === p.n ? cachedPeek(p.movie, key) : null);
  const at = p.fr.timeAt(p.n);
  // จำภาพล่าสุดไว้แสดงแทนระหว่างรอภาพของเฟรมใหม่
  if (img && (last?.img !== img || last.ms !== at || last.movie !== p.movie)) setLast({ movie: p.movie, img, ms: at });
  const shown = img ? { movie: p.movie, img, ms: at } : last?.movie === p.movie ? last : null;
  const ms = shown?.ms ?? at;
  return { bw, bh, ar, restH, sideH, reqH, img, shown, ms };
}
