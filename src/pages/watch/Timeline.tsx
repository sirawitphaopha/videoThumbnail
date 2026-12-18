/* เส้นเวลาของตัวเล่น (BUGS ข้อ 170 ขั้น 3 · ROADMAP 28.10 28.24.3 28.28.5)
   ชี้แล้วขึ้นภาพเล็กของจุดนั้นกับเวลา (ภาพจาก keyframe ใกล้สุด ขึ้นเร็ว อาจคลาดจากจุดที่ชี้นิดหน่อย 28.22.5)
   โหมดเลือกช่วงปิด กดหรือลากเพื่อไปเวลานั้น · เปิด กดแล้วได้ช่วงย้อน 1 วินาที ไปข้างหน้า 4 วินาที ลากปลายช่วงปรับได้ ยาวไม่เกิน 10 วินาที
   ใช้ทั้งในหน้าดูหนังและหน้าต่างเลือกเวลาของหน้าเฟรม · ticks ขีดจุดเปลี่ยนฉาก (เลขเฟรม)
   หน้าต่างเลือกเวลาใช้สองเส้น (BUGS ข้อ 175) เส้นทั้งเรื่อง กับเส้นใกล้ช่วงที่เลือก (from to) ที่ขีดคีย์เฟรมและปุ่มจับปลายช่วงใหญ่พอลาก
   ภาพตอนชี้ของทั้งสองเส้นขึ้นในที่ว่างที่หน้าต่างเว้นไว้ (peekIn) ไม่ลอยทับของข้างบน */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Framerate } from "../../lib/vidFrames";
import { capRange, clock, MAX_SPAN_MS, rangeAround, spanMs, type Range } from "../framegrab/grabCalc";
import { marks, niceStep, spreadTicks, TICK_GAP } from "./timelineCalc";
import { IcLike, LIKE_PINK } from "../../components/icons";
import { cachedPeek, framePeek, onPeekCached, startTrick, trickPeek, trickTime, wantPeek } from "./peekCache";
import { TlLoadBar, TlPeek, TlRange } from "./TimelineParts";
import { chapterAt } from "./useChapters";


export type TimelineProps = {
  movie: string; fr: Framerate; count: number; durMs: number; posMs: number;
  /** เวลาของไฟล์ที่ ffmpeg ใช้ (วินาที) จากเวลานับจากเฟรมแรก */
  toFile: (ms: number) => number;
  keys: number[];
  ticks?: number[];
  /** บทของหนัง เวลาเริ่มนับจากเฟรมแรก (มิลลิวินาที) ขีดเต็มความสูงแถบ ชี้แล้วภาพตอนชี้บอกชื่อบท แบบ MPC-HC (BUGS ข้อ 177.3) */
  chapters?: { ms: number; title: string }[];
  /** เฟรมที่กดหัวใจไว้ (เลขเฟรม) หัวใจสีชมพูบนเส้นตรงเฟรมนั้น (BUGS ข้อ 188.2 "ในเส้นเวลา ห้มีรูปหัวใจด้วย") */
  likes?: number[];
  range: Range | null; rangeMode: boolean;
  onSeek?: (ms: number, exact: boolean) => void;
  onRange: (r: Range) => void;
  /** ดูดจุดเริ่มจุดจบเข้าหาจุดเปลี่ยนฉาก (ขั้น 7) */
  snap?: (n: number) => number;
  label: string;
  /** ช่วงเวลาที่เส้นนี้แสดง (มิลลิวินาที) ไม่ส่ง = ทั้งเรื่อง */
  from?: number; to?: number;
  /** ขีดเวลากำกับใต้เส้น (BUGS ข้อ 175.9) */
  scale?: boolean;
  /** ขีดเส้นบางที่คีย์เฟรมทุกตัวในช่วงที่แสดง ถ้าไม่ถี่เกิน 1 เส้นต่อ 4 จุด (BUGS ข้อ 175.3) */
  keyLines?: boolean;
  /** ไม่วาดแถบที่ดูไปแล้วกับวงกลมตำแหน่ง (หน้าต่างเลือกเวลาบอกช่วงด้วยแถบสีของช่วงอย่างเดียว BUGS ข้อ 175.4) */
  plain?: boolean;
  /** แถบสีบนเส้นบอกว่าอ่านภาพตัวอย่างทั้งเรื่องถึงไหนแล้ว ค่อย ๆ เพิ่มจนเต็มแล้วจางหาย (BUGS ข้อ 203.64) */
  loadBar?: boolean;
  /** ที่ว่างที่ภาพตอนชี้ขึ้น ไม่ส่ง = ลอยเหนือเส้น */
  peekIn?: HTMLElement | null;
  /** เริ่มชี้หรือเลิกชี้ (ที่ว่างของภาพซ่อนคำแนะนำตอนมีภาพ) */
  onPeek?: (on: boolean) => void;
  /** เฟรมที่ภาพในที่ว่างแสดงอยู่ตอนไม่ได้ชี้ ขีดเส้นบางตรงเฟรมนั้น ชี้อยู่แล้วเส้นย้ายไปตรงเฟรมที่ชี้ (BUGS ข้อ 175.28) */
  markFrame?: number | null;
  /** ภาพตอนชี้อยู่นิ่งกลางที่ว่าง ไม่เลื่อนตามเมาส์ (เส้นใกล้ช่วงที่เลือก BUGS ข้อ 175.27) */
  peekFixed?: boolean;
  /** ภาพตอนชี้เป็นภาพตรงเฟรมที่ชี้ จากภาพทุกเฟรมที่ถอดไว้ (peekCache loadFramePeeks) ไม่ใช่ภาพคีย์เฟรม (BUGS ข้อ 175.22) */
  exactFrames?: boolean;
  /** ลากแถบช่วงหรือปุ่มจับไปใกล้เส้นคีย์เฟรมในระยะ 8 จุด ปลายช่วงดูดไปติดเส้นนั้น (BUGS ข้อ 175.19) */
  snapKeys?: boolean;
  /** เริ่มลากหรือปล่อยเมาส์ (ลากแถบช่วงหรือปุ่มจับปลายช่วง) หน้าต่างเลือกช่วงไม่เลื่อนเส้นใกล้ช่วงที่เลือกระหว่างลาก */
  onDrag?: (on: boolean) => void;
  /** สัดส่วนภาพของหนัง กล่องรอภาพตอนชี้กว้างเท่าภาพจริง ภาพมาแล้วกล่องไม่เปลี่ยนขนาด */
  aspect?: number;
  /** ตารางเฟรมยังไม่มา fr เป็นอัตราเฟรมโดยประมาณ ยังไม่รู้คีย์เฟรม ไม่ถอดภาพตอนชี้จากคีย์เฟรม ใช้ได้เฉพาะภาพตัวอย่างทั้งเรื่อง (BUGS ข้อ 682.2) */
  rough?: boolean;
};

/** ความสูงของภาพตอนชี้ (จุด) · กรอบรอบภาพ 4 จุด แถวเวลาใต้ภาพราว 17 จุด */
const PEEK_H = 108;
/** ช่วงแคบกว่านี้ (จุด) วาดเป็นขีดเดียว ไม่วาดปุ่มจับสองข้างที่จะทับกันเป็นก้อน (BUGS ข้อ 175.4) */
const TINY_PX = 18;

export default function Timeline(p: TimelineProps) {
  const bar = useRef<HTMLDivElement | null>(null);
  /** กรอบนอกรวมแถวตัวเลขเวลา เป็นพื้นที่รับเมาส์ (BUGS ข้อ 175.42) */
  const root = useRef<HTMLDivElement | null>(null);
  const [bw, setBw] = useState(0);
  const [hover, setHover] = useState<{ x: number; w: number; ms: number; key: number } | null>(null);
  const [, setVer] = useState(0);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBw(el.clientWidth));
    ro.observe(el);
    setBw(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const v0 = Math.max(0, p.from ?? 0), v1 = Math.max(v0 + 1, Math.min(p.durMs, p.to ?? p.durMs));
  const frac = (ms: number) => (Math.max(v0, Math.min(v1, ms)) - v0) / (v1 - v0);
  const pct = (ms: number) => `${frac(ms) * 100}%`;
  const inWin = (ms: number) => ms >= v0 && ms <= v1;
  const msAt = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect();
    return v0 + Math.max(0, Math.min(1, (clientX - r.left) / Math.max(1, r.width))) * (v1 - v0);
  };
  const frameAt = (ms: number) => Math.max(0, Math.min(p.count - 1, p.fr.frameAt(ms)));
  const keyBefore = (n: number) => { let k = 0; for (const x of p.keys) { if (x <= n) k = x; else break; } return k; };
  /** คีย์เฟรมที่ใกล้เฟรม n ที่สุด ถ้าห่างบนจอไม่เกิน 8 จุด ไม่งั้นคืน n เดิม (BUGS ข้อ 175.19) */
  const snapKey = (n: number) => {
    if (!p.snapKeys || !p.keys.length) return n;
    const w = bar.current?.clientWidth ?? 0;
    if (!w) return n;
    let lo = 0, hi = p.keys.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (p.keys[m] < n) lo = m + 1; else hi = m; }
    const k = [p.keys[lo - 1], p.keys[lo]].filter((x) => x != null).sort((x, y) => Math.abs(x - n) - Math.abs(y - n))[0];
    const px = Math.abs(p.fr.timeAt(k) - p.fr.timeAt(n)) / (v1 - v0) * w;
    return px <= 8 ? k : n;
  };

  // ภาพตอนชี้ ใช้ keyframe ก่อนจุดที่ชี้เป็นตัวแทน ขอทันทีที่ชี้คีย์เฟรมใหม่ คิวถอดเก็บแค่จุดล่าสุด (BUGS ข้อ 175.14 peekCache.ts)
  useEffect(() => onPeekCached(() => setVer((v) => v + 1)), []);
  // ภาพตัวอย่างทั้งเรื่องถอดล่วงหน้าเบื้องหลังตั้งแต่เส้นเวลาขึ้นจอ (BUGS ข้อ 175.71 แบบ Plex กับ Jellyfin)
  useEffect(() => { startTrick(p.movie); }, [p.movie]);
  const trick = hover && !p.exactFrames ? trickPeek(p.movie, p.toFile(hover.ms)) : null;
  useEffect(() => {
    // มีภาพที่ถอดล่วงหน้าแล้ว ไม่ต้องเปิด ffmpeg ถอดจุดนี้ใหม่
    if (hover && !trick && !p.rough) wantPeek(p.movie, hover.key, p.toFile(p.fr.timeAt(hover.key)), PEEK_H);
  }, [hover?.key, p.movie, !!trick, p.rough]); // eslint-disable-line react-hooks/exhaustive-deps
  // เส้นใกล้ช่วงที่เลือกใช้ภาพตรงเฟรมที่ชี้ (BUGS ข้อ 175.22) ยังไม่มีใช้เฟรมข้าง ๆ แล้วภาพคีย์เฟรม
  const hf = hover ? frameAt(hover.ms) : 0;
  const fexact = hover && p.exactFrames ? framePeek(p.movie, hf) : null;
  const exact = p.exactFrames ? fexact : hover ? trick ?? (p.rough ? null : cachedPeek(p.movie, hover.key)) : null;
  // ภาพตรงจุดยังไม่มา ขึ้นกล่องรอพร้อมตัวหมุน ไม่เอาภาพของจุดอื่นที่ใกล้ที่สุดมาแทน ภาพนั้นอาจเป็นคนละฉาก ดูแล้วเข้าใจผิด
  // (BUGS ข้อ 175.43 "ซีนที่มีวงกลมหมุนโหลด ไม่ใช่ซีนที่กำลังดูอยู่ตอนนี้ มันจะเข้าใจผิด")
  const img = exact;
  /** เวลาบนเส้นของภาพที่ขึ้นตอนชี้จุด ms · กดแล้วไปเฟรมของภาพนั้น ภาพหลังกดตรงกับภาพตอนชี้ (BUGS ข้อ 186)
      ภาพตัวอย่างใช้เวลาของภาพบวกครึ่งเฟรมให้ตกในเฟรมนั้นแน่นอน · ภาพคีย์เฟรมใช้เวลาของคีย์เฟรม · ภาพตรงเฟรมหรือยังไม่มีภาพใช้จุดที่ชี้ */
  const shownMs = (ms: number) => {
    if (p.exactFrames) return ms;
    const off = p.toFile(ms) * 1000 - ms, tf = trickTime(p.movie, p.toFile(ms));
    const half = 500 / (p.fr.value || 24);
    // เส้นชี้ตำแหน่งตอนชี้อยู่ตรงเวลาของภาพที่เห็น (ไม่ใช่ตรงเมาส์) กดแล้วช่วงตกตรงเส้นนั้น ขีดไม่เลื่อนหลังกด และภาพหลังกดตรงภาพตอนชี้
    // (BUGS ข้อ 203.60.3 รอบก่อนแก้ข้อ 203.60 ด้วยการกดไปตรงเมาส์เมื่อภาพห่างเกิน 2 จุด ได้ภาพจริงคนละภาพกับภาพตอนชี้ ปัญหาข้อ 186 กลับมา)
    if (tf != null) return Math.max(0, Math.min(p.durMs, tf - off + half));
    if (p.rough) return ms;
    const k = keyBefore(frameAt(ms));
    return cachedPeek(p.movie, k) ? p.fr.timeAt(k) + half : ms;
  };
  const peeking = !!hover;
  useEffect(() => { p.onPeek?.(peeking); }, [peeking]); // eslint-disable-line react-hooks/exhaustive-deps

  // ตำแหน่งภาพตอนชี้วัดเทียบที่ว่างที่ภาพขึ้น (peekIn) หรือเทียบเส้นเอง
  const peekAt = (clientX: number, ms: number) => {
    const host = (p.peekIn ?? bar.current!).getBoundingClientRect();
    setHover({ x: clientX - host.left, w: host.width, ms, key: keyBefore(frameAt(ms)) });
  };
  /** กำลังลากแถบช่วงหรือปุ่มจับ เมาส์ออกนอกเส้นแล้วภาพตอนชี้ยังอยู่ (BUGS ข้อ 175.13) */
  const dragging = useRef(false);
  /** เวลาของเส้นชี้ตำแหน่งกับเวลาบนป้ายภาพตอนชี้ ตรงภาพที่เห็น · ระหว่างลากใช้เวลาตามช่วงที่ลาก (BUGS ข้อ 203.60.3) */
  /** ลากจริงแล้ว (ขยับเกินเกณฑ์ หรือลากปลายช่วง) · กดค้างเฉย ๆ ยังไม่นับ เส้นอยู่ตรงภาพที่เห็นเหมือนตอนชี้ */
  const dragMoved = useRef(false);
  const hoverAt = !hover ? 0 : dragging.current && dragMoved.current ? hover.ms : shownMs(hover.ms);
  const move = (e: React.MouseEvent) => { if (!dragging.current) peekAt(e.clientX, msAt(e.clientX)); };
  const leave = () => { if (!dragging.current) setHover(null); };
  /** เริ่มลาก เคอร์เซอร์ค้างทั้งหน้าจนปล่อยเมาส์ ไม่หายตอนเมาส์ออกนอกแถบสี (BUGS ข้อ 175.13) · kind grab ลากทั้งช่วง ew ลากปุ่มจับปลายช่วง */
  const startDrag = (kind: "grab" | "ew", mv: (m: MouseEvent) => void, onUp?: (m: MouseEvent) => void) => {
    dragging.current = true;
    dragMoved.current = false;
    const cls = kind === "grab" ? "wtl-drag-grab" : "wtl-drag-ew";
    document.documentElement.classList.add(cls);
    p.onDrag?.(true);
    const up = (m: MouseEvent) => {
      window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up);
      document.documentElement.classList.remove(cls);
      dragging.current = false; p.onDrag?.(false);
      onUp?.(m);
      // ปล่อยบนเส้น ภาพตามจุดที่ชี้ต่อ ปล่อยนอกเส้น ภาพหาย
      const r = root.current?.getBoundingClientRect();
      if (r && m.clientX >= r.left && m.clientX <= r.right && m.clientY >= r.top && m.clientY <= r.bottom) peekAt(m.clientX, msAt(m.clientX)); else setHover(null);
    };
    window.addEventListener("mousemove", mv);
    window.addEventListener("mouseup", up);
  };
  // กล่องภาพตอนชี้กว้างเท่าภาพจริง ใกล้ปลายเส้นเวลาไม่เลื่อนออกนอกขอบ (ภาพโดนตัดครึ่ง BUGS ข้อ 175.2)
  const peekW = Math.round(PEEK_H * (p.aspect && p.aspect > 0.2 && p.aspect < 5 ? p.aspect : 16 / 9));
  const waitW = `calc(var(--peek-h, ${PEEK_H}px) * ${(peekW / PEEK_H).toFixed(4)})`; // กล่องรอภาพกว้างตามความสูงจริง หน้าเลือกช่วงตั้ง --peek-h (ข้อ 179.4) เดิมกว้าง 108 ตายตัวได้แท่งแคบ 192 × 198 (BUGS ข้อ 201.2.2)
  const peekX = !hover ? 0 : p.peekFixed ? hover.w / 2 : Math.max(peekW / 2 + 4, Math.min(hover.w - peekW / 2 - 4, hover.x));
  const down = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const ms = shownMs(msAt(e.clientX));
    if (p.rangeMode) {
      // กดบนแถบช่วงแล้วลาก ช่วงเลื่อนตามเมาส์ ความยาวเท่าเดิม · กดที่อื่นได้ช่วงรอบจุดนั้นแล้วลากต่อได้ (BUGS ข้อ 175.11 เดิมกดได้อย่างเดียว ลากไม่ไป)
      const onRange = p.range && ms >= p.fr.timeAt(p.range.a) && ms <= p.fr.timeAt(p.range.b + 1);
      const fresh = rangeAround(p.fr, p.count, ms);
      const r0 = onRange ? p.range! : fresh;
      if (!onRange) p.onRange(r0);
      const len = r0.b - r0.a, off = ms - p.fr.timeAt(r0.a), x0 = e.clientX;
      // ระหว่างลาก ภาพตอนชี้เป็นภาพตรงเส้นหลัก (ห่างหัวช่วงเท่าเดิม) ไม่มีเส้นหลักใช้หัวช่วง (BUGS ข้อ 175.45)
      const lead = p.markFrame != null && p.range ? Math.max(0, Math.min(len, p.markFrame - p.range.a)) : 0;
      let moved = false;
      // ระหว่างลาก ภาพตอนชี้เป็นภาพที่จุดเริ่มของช่วง ตามไปทุกจังหวะ
      const mv = (m: MouseEvent) => {
        if (Math.abs(m.clientX - x0) < 3 && !moved) return;
        moved = true; dragMoved.current = true;
        const a = Math.max(0, Math.min(p.count - 1 - len, snapKey(frameAt(msAt(m.clientX) - off))));
        p.onRange({ a, b: a + len });
        peekAt(m.clientX, p.fr.timeAt(a + lead));
      };
      // กดบนแถบสีแล้วปล่อยโดยไม่ลาก ช่วงย้ายไปรอบจุดที่กดเหมือนกดที่อื่นบนเส้น (BUGS ข้อ 175.41 "ทำไมเรากดตรงกลางเเล้วเเถบมันไม่เลื่อน")
      const click = () => { if (onRange && !moved) p.onRange(fresh); };
      // กดลงแล้วเส้นชี้ตำแหน่งอยู่ที่เมาส์เหมือนเดิม ย้ายไปตามช่วงเฉพาะตอนลากจริง (ใน mv) · เดิมกดลงแล้วเส้นสีเข้มกระโดดไปที่จุดหลักของช่วง ปล่อยแล้วกลับ
      // เห็นขีดขยับ 1 ถึง 3 จุดทุกครั้งที่กด (BUGS ข้อ 203.60.2 "ยังขยับเหมือนเดิมตอนเมาส์รูปมือมันกำลงไป")
      startDrag("grab", mv, click);
      return;
    }
    // กดเฉย ๆ ไปเฟรมตรงครั้งเดียวตอนปล่อยปุ่ม ลากแล้วค่อยไปทีละคีย์เฟรมระหว่างลาก (BUGS ข้อ 175.103 "ทำไมเรากดที่เส้นเวลา ภาพมันเปลี่ยนไปมา"
    // เดิมกดลงสั่งไปคีย์เฟรมก่อนแล้วปล่อยสั่งไปเฟรมตรงอีกรอบ ภาพขึ้นสองภาพติดกัน)
    const x0 = e.clientX; let dragged = false;
    const mv = (m: MouseEvent) => { if (!dragged && Math.abs(m.clientX - x0) < 3) return; dragged = true; p.onSeek?.(msAt(m.clientX), false); };
    const up = (m: MouseEvent) => { window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up); p.onSeek?.(dragged ? msAt(m.clientX) : shownMs(msAt(m.clientX)), true); };
    window.addEventListener("mousemove", mv);
    window.addEventListener("mouseup", up);
  };
  /** ลากปลายช่วง · side a จุดเริ่ม b จุดจบ */
  const drag = (side: "a" | "b") => (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    const r0 = p.range!;
    const mv = (m: MouseEvent) => {
      let n = frameAt(msAt(m.clientX));
      // จุดเริ่มดูดเข้าเฟรมแรกของฉาก จุดจบดูดเข้าเฟรมสุดท้ายก่อนฉากถัดไป (ผู้ช่วยตรวจทาน ข้อ 13)
      if (p.snap) n = side === "a" ? p.snap(n) : p.snap(n + 1) - 1;
      // ปลายเริ่มดูดเข้าคีย์เฟรม ปลายจบดูดเข้าเฟรมสุดท้ายก่อนคีย์เฟรม (BUGS ข้อ 175.19)
      if (p.snapKeys) n = side === "a" ? snapKey(n) : snapKey(n + 1) - 1;
      const r = side === "a" ? { a: Math.min(n, r0.b), b: r0.b } : { a: r0.a, b: Math.max(n, r0.a) };
      // ยาวเกิน 10 วินาที ปลายอีกข้างตามมา (ลากจุดเริ่มถอยหลัง จุดจบหดตาม · ลากจุดจบไปข้างหน้า จุดเริ่มเลื่อนตาม)
      if (side === "a") p.onRange(capRange(p.fr, p.count, r));
      else { let a = r.a; while (a < r.b && spanMs(p.fr, { a, b: r.b }) > MAX_SPAN_MS) a++; p.onRange({ a, b: r.b }); }
      // ภาพตอนชี้เป็นภาพตรงปลายที่ลากอยู่ · นับว่าลากจริงแล้ว เส้นตามปลายที่ลาก
      dragMoved.current = true;
      peekAt(m.clientX, p.fr.timeAt(n));
    };
    startDrag("ew", mv);
  };
  const ra = p.range ? p.fr.timeAt(p.range.a) : 0, rb = p.range ? p.fr.timeAt(p.range.b + 1) : 0;
  const rangeOn = !!p.range && rb >= v0 && ra <= v1;
  const tiny = rangeOn && bw > 0 && (frac(rb) - frac(ra)) * bw < TINY_PX;
  const keyMs = p.keyLines ? p.keys.map((n) => p.fr.timeAt(n)).filter(inWin) : [];
  const showKeys = keyMs.length > 0 && bw > 0 && keyMs.length <= bw / 4;
  const scaleMs = p.scale && bw ? marks(v0, v1, niceStep(v1 - v0, bw)) : [];
  // ขีดจุดเปลี่ยนฉาก ถี่จนชนกันเว้นให้ห่างอย่างน้อย TICK_GAP จุดบนจอ ไม่กลายเป็นแถบทึบ (BUGS ข้อ 175.100)
  const tickNs = spreadTicks((p.ticks ?? []).filter((n) => inWin(p.fr.timeAt(n))), (n) => frac(p.fr.timeAt(n)) * bw, TICK_GAP);
  const chaps = (p.chapters ?? []).filter((c) => inWin(c.ms) && c.ms > v0);
  const chapName = hover ? chapterAt(p.chapters ?? [], hover.ms) : "";
  const peek = hover && <TlPeek x={peekX} img={img} exact={!!exact} peekW={peekW} waitW={waitW} at={hoverAt} chapName={chapName} />;
  return (
    // เมาส์อยู่ใกล้เส้น ลงไปถึงแถวตัวเลขเวลา ภาพตอนชี้ขึ้นเหมือนชี้บนเส้น กดและลากได้เหมือนกัน (BUGS ข้อ 175.42 "ให้เนื้อที่ที่เอาเมาส์ไปอยู่ใกล้เเล้วมันขึ้นเฟรม ไม่เกินเลข")
    <div ref={root} className={"wtl" + (p.plain ? "" : " mpc") + (p.rangeMode ? " ranging" : "") + (scaleMs.length ? " scaled" : "")} data-wtl data-range-mode={p.rangeMode ? "1" : "0"}
      onMouseMove={move} onMouseLeave={leave} onMouseDown={down}>
      <div ref={bar} className="wtl-bar" role="slider" aria-label={p.label} aria-valuemin={Math.round(v0)} aria-valuemax={Math.round(v1)} aria-valuenow={Math.round(p.posMs)}
        aria-valuetext={clock(p.posMs)} tabIndex={-1} data-wtlbar>
        <div className="wtl-track" />
        {p.loadBar && <TlLoadBar movie={p.movie} durMs={p.durMs} fileOff={p.toFile(0) * 1000} pct={pct} />}
        {!p.plain && <div className="wtl-done" style={{ width: pct(p.posMs) }} />}
        {showKeys && keyMs.map((ms) => <i key={ms} className="wtl-key" style={{ left: pct(ms) }} data-wtlkey />)}
        {tickNs.map((n) => <i key={n} className="wtl-tick" style={{ left: pct(p.fr.timeAt(n)) }} data-wtltick={n} />)}
        {(p.likes ?? []).map((n) => p.fr.timeAt(n)).filter(inWin).map((ms) => <span key={ms} className="wtl-like" style={{ left: pct(ms) }} data-wtllike={Math.round(ms)}><IcLike size={12} fill stroke={LIKE_PINK} /></span>)}
        {chaps.map((c) => <i key={c.ms} className="wtl-chap" style={{ left: pct(c.ms) }} data-wtlchap={Math.round(c.ms)} />)}
        {rangeOn && p.range && <TlRange r={p.range} left={pct(ra)} right={pct(rb)} tiny={tiny} handA={ra >= v0} handB={rb <= v1} onHand={drag} />}
        {!p.plain && inWin(p.posMs) && <div className="wtl-head" style={{ left: pct(p.posMs) }} />}
        {/* ขีดตรงจุดที่เมาส์ชี้ บอกว่าภาพตอนชี้เป็นของตรงไหนบนเส้น (BUGS ข้อ 175.10) */}
        {hover && <div className="wtl-hover" style={{ left: pct(hoverAt) }} data-wtlhover />}
        {/* ตอนไม่ได้ชี้ เส้นเดียวกันอยู่ตรงเฟรมที่ภาพในที่ว่างแสดงอยู่ (BUGS ข้อ 175.28) */}
        {!hover && p.markFrame != null && inWin(p.fr.timeAt(p.markFrame)) && <div className="wtl-hover wtl-mark" style={{ left: pct(p.fr.timeAt(p.markFrame)) }} data-wtlmark={p.markFrame} />}
      </div>
      {scaleMs.length > 0 && <div className="wtl-scale" aria-hidden="true" data-wtlscale>
        {scaleMs.map((ms) => { const f = frac(ms); return <span key={ms} className={f < 0.04 ? "first" : f > 0.96 ? "last" : undefined} style={{ left: pct(ms) }}>{clock(ms, false)}</span>; })}
      </div>}
      {peek && (p.peekIn ? createPortal(peek, p.peekIn) : peek)}
    </div>
  );
}
