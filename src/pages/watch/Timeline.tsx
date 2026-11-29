/* เส้นเวลาของตัวเล่น (BUGS ข้อ 170 ขั้น 3 · ROADMAP 28.10 28.24.3 28.28.5)
   ชี้แล้วขึ้นภาพเล็กของจุดนั้นกับเวลา (ภาพจาก keyframe ใกล้สุด ขึ้นเร็ว อาจคลาดจากจุดที่ชี้นิดหน่อย 28.22.5)
   โหมดเลือกช่วงปิด กดหรือลากเพื่อไปเวลานั้น · เปิด กดแล้วได้ช่วงย้อน 1 วินาที ไปข้างหน้า 4 วินาที ลากปลายช่วงปรับได้ ยาวไม่เกิน 10 วินาที
   ใช้ทั้งในหน้าดูหนังและหน้าต่างเลือกเวลาของหน้าเฟรม · ticks ขีดจุดเปลี่ยนฉาก (เลขเฟรม) */
import { useEffect, useRef, useState } from "react";
import { grabApi } from "../../lib/api";
import type { Framerate } from "../../lib/vidFrames";
import { capRange, clock, MAX_SPAN_MS, rangeAround, spanMs, type Range } from "../framegrab/grabCalc";

/** ภาพตอนชี้ที่ขอแล้ว ตามหนังกับเฟรม keyframe */
const peeks = new Map<string, string>();
const PEEK_MAX = 300;

export type TimelineProps = {
  movie: string; fr: Framerate; count: number; durMs: number; posMs: number;
  /** เวลาของไฟล์ที่ ffmpeg ใช้ (วินาที) จากเวลานับจากเฟรมแรก */
  toFile: (ms: number) => number;
  keys: number[];
  ticks?: number[];
  range: Range | null; rangeMode: boolean;
  onSeek?: (ms: number, exact: boolean) => void;
  onRange: (r: Range) => void;
  /** ดูดจุดเริ่มจุดจบเข้าหาจุดเปลี่ยนฉาก (ขั้น 7) */
  snap?: (n: number) => number;
  label: string;
};

export default function Timeline(p: TimelineProps) {
  const bar = useRef<HTMLDivElement | null>(null);
  const [hover, setHover] = useState<{ x: number; ms: number; key: number } | null>(null);
  const [img, setImg] = useState<string | null>(null);
  const pct = (ms: number) => `${(Math.max(0, Math.min(p.durMs, ms)) / Math.max(1, p.durMs)) * 100}%`;
  const msAt = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.max(0, Math.min(p.durMs, ((clientX - r.left) / Math.max(1, r.width)) * p.durMs));
  };
  const frameAt = (ms: number) => Math.max(0, Math.min(p.count - 1, p.fr.frameAt(ms)));
  const keyBefore = (n: number) => { let k = 0; for (const x of p.keys) { if (x <= n) k = x; else break; } return k; };

  // ภาพตอนชี้ ขอหลังเมาส์นิ่ง 60 ms · ใช้ keyframe ก่อนจุดที่ชี้เป็นตัวแทน ชี้ในช่วงเดียวกันไม่ขอใหม่
  useEffect(() => {
    if (!hover) return;
    const k = `${p.movie}|${hover.key}`;
    const hit = peeks.get(k);
    if (hit) { setImg(hit); return; }
    setImg(null);
    let live = true;
    const tm = setTimeout(() => {
      grabApi.peek(p.movie, p.toFile(p.fr.timeAt(hover.key)), 108).then((u) => {
        peeks.set(k, u);
        if (peeks.size > PEEK_MAX) peeks.delete(peeks.keys().next().value as string);
        if (live) setImg(u);
      }, () => {});
    }, 60);
    return () => { live = false; clearTimeout(tm); };
  }, [hover?.key, p.movie]); // eslint-disable-line react-hooks/exhaustive-deps

  const move = (e: React.MouseEvent) => { const ms = msAt(e.clientX); setHover({ x: e.clientX - bar.current!.getBoundingClientRect().left, ms, key: keyBefore(frameAt(ms)) }); };
  const down = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const ms = msAt(e.clientX);
    if (p.rangeMode) { p.onRange(rangeAround(p.fr, p.count, ms)); return; }
    p.onSeek?.(ms, false);
    const mv = (m: MouseEvent) => p.onSeek?.(msAt(m.clientX), false);
    const up = (m: MouseEvent) => { window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up); p.onSeek?.(msAt(m.clientX), true); };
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
      const r = side === "a" ? { a: Math.min(n, r0.b), b: r0.b } : { a: r0.a, b: Math.max(n, r0.a) };
      // ยาวเกิน 10 วินาที ปลายอีกข้างตามมา (ลากจุดเริ่มถอยหลัง จุดจบหดตาม · ลากจุดจบไปข้างหน้า จุดเริ่มเลื่อนตาม)
      if (side === "a") p.onRange(capRange(p.fr, p.count, r));
      else { let a = r.a; while (a < r.b && spanMs(p.fr, { a, b: r.b }) > MAX_SPAN_MS) a++; p.onRange({ a, b: r.b }); }
    };
    const up = () => { window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", mv);
    window.addEventListener("mouseup", up);
  };
  const ra = p.range ? p.fr.timeAt(p.range.a) : 0, rb = p.range ? p.fr.timeAt(p.range.b + 1) : 0;
  return (
    <div className={"wtl" + (p.rangeMode ? " ranging" : "")} data-wtl data-range-mode={p.rangeMode ? "1" : "0"}>
      <div ref={bar} className="wtl-bar" role="slider" aria-label={p.label} aria-valuemin={0} aria-valuemax={Math.round(p.durMs)} aria-valuenow={Math.round(p.posMs)}
        aria-valuetext={clock(p.posMs)} tabIndex={-1} onMouseMove={move} onMouseLeave={() => setHover(null)} onMouseDown={down} data-wtlbar>
        <div className="wtl-track" />
        <div className="wtl-done" style={{ width: pct(p.posMs) }} />
        {(p.ticks ?? []).map((n) => <i key={n} className="wtl-tick" style={{ left: pct(p.fr.timeAt(n)) }} data-wtltick={n} />)}
        {p.range && <div className="wtl-range" style={{ left: pct(ra), width: `calc(${pct(rb)} - ${pct(ra)})` }} data-wtlrange={`${p.range.a}-${p.range.b}`}>
          <span className="wtl-hand a" onMouseDown={drag("a")} role="slider" aria-label="จุดเริ่มของช่วง" aria-valuenow={p.range.a} tabIndex={-1} data-wtlhand="a" />
          <span className="wtl-hand b" onMouseDown={drag("b")} role="slider" aria-label="จุดจบของช่วง" aria-valuenow={p.range.b} tabIndex={-1} data-wtlhand="b" />
        </div>}
        <div className="wtl-head" style={{ left: pct(p.posMs) }} />
      </div>
      {hover && <div className="wtl-peek" style={{ left: hover.x }} data-wtlpeek>
        {img ? <img src={img} alt="" /> : <span className="wtl-peekwait" />}
        <b>{clock(hover.ms, false)}</b>
      </div>}
    </div>
  );
}
