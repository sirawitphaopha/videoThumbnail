/* ภาพตอนชี้ของเส้นเวลา ชี้ตรงไหนได้ภาพของเวลาไหน แยกจาก Timeline.tsx ตามตัวเฝ้าขนาดไฟล์ (BUGS ข้อ 1112 · กฎแบ่งไฟล์ ข้อ 173)
   ภาพมาจากภาพตัวอย่างที่ถอดไว้ทั้งเรื่องก่อน ไม่มีใช้ภาพคีย์เฟรม (peekCache.ts) */
import { useEffect, useState } from "react";
import { cachedPeek, framePeek, onPeekCached, startTrick, trickPeek, trickTime, wantPeek } from "./peekCache";
import type { TimelineProps } from "./Timeline";
import type { TimelineView } from "./useTimelineView";

/** ความสูงของภาพตอนชี้ (จุด) · กรอบรอบภาพ 4 จุด แถวเวลาใต้ภาพราว 17 จุด */
const PEEK_H = 108;

/** x ตำแหน่งเมาส์เทียบที่ว่างที่ภาพขึ้น w ความกว้างที่ว่าง · dragged กำลังลากช่วงจริงแล้ว เส้นชี้ตำแหน่งอยู่ตรงเวลาที่ลาก */
type Hover = { x: number; w: number; ms: number; key: number; dragged: boolean };

export function useTimelinePeek(p: TimelineProps, { bar, frameAt, keyBefore }: TimelineView) {
  const [hover, setHover] = useState<Hover | null>(null);
  const [, setVer] = useState(0);
  // ภาพตอนชี้ ใช้ keyframe ก่อนจุดที่ชี้เป็นตัวแทน ขอทันทีที่ชี้คีย์เฟรมใหม่ คิวถอดเก็บแค่จุดล่าสุด (BUGS ข้อ 175.14 peekCache.ts)
  useEffect(() => onPeekCached(() => setVer((v) => v + 1)), []);
  // ภาพตัวอย่างทั้งเรื่องถอดล่วงหน้าเบื้องหลังตั้งแต่เส้นเวลาขึ้นจอ (BUGS ข้อ 175.71 แบบ Plex กับ Jellyfin)
  useEffect(() => {
    startTrick(p.movie);
  }, [p.movie]);
  const trick = hover && !p.exactFrames ? trickPeek(p.movie, p.toFile(hover.ms)) : null;
  useEffect(() => {
    // มีภาพที่ถอดล่วงหน้าแล้ว ไม่ต้องเปิด ffmpeg ถอดจุดนี้ใหม่
    if (hover && !trick && !p.rough) wantPeek(p.movie, hover.key, p.toFile(p.fr.timeAt(hover.key)), PEEK_H);
  }, [hover?.key, p.movie, !!trick, p.rough]); // eslint-disable-line react-hooks/exhaustive-deps

  /** ภาพของจุดที่ชี้ ยังไม่มาเป็น null ขึ้นกล่องรอพร้อมตัวหมุน ไม่เอาภาพของจุดอื่นที่ใกล้ที่สุดมาแทน ภาพนั้นอาจเป็นคนละฉาก ดูแล้วเข้าใจผิด
      (BUGS ข้อ 175.43 "ซีนที่มีวงกลมหมุนโหลด ไม่ใช่ซีนที่กำลังดูอยู่ตอนนี้ มันจะเข้าใจผิด") */
  const imgOf = (h: Hover) => {
    // เส้นใกล้ช่วงที่เลือกใช้ภาพตรงเฟรมที่ชี้ (BUGS ข้อ 175.22)
    if (p.exactFrames) return framePeek(p.movie, frameAt(h.ms));
    return trick ?? (p.rough ? null : cachedPeek(p.movie, h.key));
  };
  /** เวลาบนเส้นของภาพที่ขึ้นตอนชี้จุด ms · กดแล้วไปเฟรมของภาพนั้น ภาพหลังกดตรงกับภาพตอนชี้ (BUGS ข้อ 186)
      ภาพตัวอย่างใช้เวลาของภาพบวกครึ่งเฟรมให้ตกในเฟรมนั้นแน่นอน · ภาพคีย์เฟรมใช้เวลาของคีย์เฟรม · ภาพตรงเฟรมหรือยังไม่มีภาพใช้จุดที่ชี้ */
  const shownMs = (ms: number) => {
    if (p.exactFrames) return ms;
    const off = p.toFile(ms) * 1000 - ms,
      tf = trickTime(p.movie, p.toFile(ms));
    const half = 500 / (p.fr.value || 24);
    // เส้นชี้ตำแหน่งตอนชี้อยู่ตรงเวลาของภาพที่เห็น (ไม่ใช่ตรงเมาส์) กดแล้วช่วงตกตรงเส้นนั้น ขีดไม่เลื่อนหลังกด และภาพหลังกดตรงภาพตอนชี้
    // (BUGS ข้อ 203.60.3 รอบก่อนแก้ข้อ 203.60 ด้วยการกดไปตรงเมาส์เมื่อภาพห่างเกิน 2 จุด ได้ภาพจริงคนละภาพกับภาพตอนชี้ ปัญหาข้อ 186 กลับมา)
    if (tf != null) return Math.max(0, Math.min(p.durMs, tf - off + half));
    if (p.rough) return ms;
    const k = keyBefore(frameAt(ms));
    return cachedPeek(p.movie, k) ? p.fr.timeAt(k) + half : ms;
  };
  const peeking = !!hover;
  useEffect(() => {
    p.onPeek?.(peeking);
  }, [peeking]); // eslint-disable-line react-hooks/exhaustive-deps

  /** ตำแหน่งภาพตอนชี้วัดเทียบที่ว่างที่ภาพขึ้น (peekIn) หรือเทียบเส้นเอง */
  const peekAt = (clientX: number, ms: number, dragged = false) => {
    const host = (p.peekIn ?? bar.current!).getBoundingClientRect();
    setHover({ x: clientX - host.left, w: host.width, ms, key: keyBefore(frameAt(ms)), dragged });
  };
  const hide = () => setHover(null);

  // กล่องภาพตอนชี้กว้างเท่าภาพจริง ใกล้ปลายเส้นเวลาไม่เลื่อนออกนอกขอบ (ภาพโดนตัดครึ่ง BUGS ข้อ 175.2)
  const peekW = Math.round(PEEK_H * (p.aspect && p.aspect > 0.2 && p.aspect < 5 ? p.aspect : 16 / 9));
  // กล่องรอภาพกว้างตามความสูงจริง หน้าเลือกช่วงตั้ง --peek-h (ข้อ 179.4) เดิมกว้าง 108 ตายตัวได้แท่งแคบ 192 × 198 (BUGS ข้อ 201.2.2)
  const waitW = `calc(var(--peek-h, ${PEEK_H}px) * ${(peekW / PEEK_H).toFixed(4)})`;
  const inside = (h: Hover) => Math.max(peekW / 2 + 4, Math.min(h.w - peekW / 2 - 4, h.x));
  const shown = hover && {
    ms: hover.ms,
    img: imgOf(hover),
    /** เวลาของเส้นชี้ตำแหน่งกับเวลาบนป้ายภาพตอนชี้ ตรงภาพที่เห็น · ระหว่างลากใช้เวลาตามช่วงที่ลาก (BUGS ข้อ 203.60.3)
        กดค้างเฉย ๆ ยังไม่นับว่าลาก เส้นอยู่ตรงภาพที่เห็นเหมือนตอนชี้ */
    at: hover.dragged ? hover.ms : shownMs(hover.ms),
    x: p.peekFixed ? hover.w / 2 : inside(hover),
  };
  return { shown, peekW, waitW, shownMs, peekAt, hide };
}
export type TimelinePeek = ReturnType<typeof useTimelinePeek>;
