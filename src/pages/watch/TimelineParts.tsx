/* ชิ้นส่วนที่วาดของเส้นเวลา แยกจาก Timeline.tsx (BUGS ข้อ 203.69 1112 · กฎแบ่งไฟล์ BUGS ข้อ 173)
   TlPeek กล่องภาพตอนชี้พร้อมเวลาและชื่อบท · TlMarks ขีดกับหัวใจบนเส้น · TlRange แถบช่วงที่เลือกกับปุ่มจับปลาย
   TlLoadBar แถบสีอ่านภาพตัวอย่างทั้งเรื่องถึงไหนแล้ว · TlScale เวลากำกับใต้เส้น */
import { useLayoutEffect, useRef, useState } from "react";
import { IcLike, LIKE_PINK } from "../../components/icons";
import type { Framerate } from "../../lib/vidFrames";
import { clock, type Range } from "../framegrab/grabCalc";
import { trickProgress } from "./peekCache";
import { hidePeekWin, showPeekWin, usesPeekWin } from "./peekWin";
import type { TimelineProps } from "./Timeline";
import { marks, niceStep, spreadTicks, TICK_GAP } from "./timelineCalc";
import type { TimelineView } from "./useTimelineView";

/** กล่องภาพตอนชี้ · img null คือภาพยังไม่มา · at เวลาของภาพที่เห็น (BUGS ข้อ 203.60.3) */
export function TlPeek(p: {
  x: number;
  img: string | null;
  peekW: number;
  waitW: string;
  at: number;
  chapName: string;
}) {
  const box = useRef<HTMLDivElement>(null),
    [win, setWin] = useState(false);
  // บนภาพหนัง กล่องนี้มีไว้วัดตำแหน่ง ที่ตาเห็นอยู่ในหน้าต่างลอย (peekWin.ts)
  const show = () => {
    const on = usesPeekWin(box.current);
    if (on !== win) setWin(on);
    if (on && box.current) showPeekWin(box.current);
  };
  useLayoutEffect(show);
  useLayoutEffect(() => hidePeekWin, []);
  return (
    <div
      ref={box}
      className="wtl-peek"
      style={{ left: p.x }}
      data-wtlpeek
      data-overmpv
      data-peekwin={win ? "" : undefined}
    >
      {/* ภาพยังไม่มา ขึ้นกล่องขนาดเท่าภาพพร้อมตัวหมุน (BUGS ข้อ 175.1 เดิมเป็นกล่องดำเปล่า ดูเหมือนค้าง) */}
      {p.img ? (
        <span className="wtl-peekimg">
          {/* ถอดภาพให้เสร็จก่อนวาด เลื่อนเร็วแล้วกรอบไม่ดำแวบระหว่างรอภาพใหม่ (BUGS ข้อ 1260) */}
          <img
            src={p.img}
            alt=""
            crossOrigin="anonymous"
            decoding="sync"
            onLoad={show}
            style={{ width: p.peekW }}
            data-wtlexact="1"
          />
        </span>
      ) : (
        <span className="wtl-peekwait" style={{ width: p.waitW }} role="status" aria-label="กำลังโหลดภาพ" data-wtlwait>
          <span className="spinner" />
        </span>
      )}
      <b>{clock(p.at, false)}</b>
      {p.chapName && (
        <span className="wtl-chapname" data-wtlchapname>
          {p.chapName}
        </span>
      )}
    </div>
  );
}

/** ขีดคีย์เฟรม ขีดจุดเปลี่ยนฉาก หัวใจ และขีดบท */
export function TlMarks({ p, view }: { p: TimelineProps; view: TimelineView }) {
  const { width, v0, frac, place, inWin } = view;
  const at = (n: number) => p.fr.timeAt(n);
  const keyMs = p.keyLines ? p.keys.map(at).filter(inWin) : [],
    showKeys = keyMs.length > 0 && width > 0 && keyMs.length <= width / 4;
  // ขีดจุดเปลี่ยนฉาก ถี่จนชนกันเว้นให้ห่างอย่างน้อย TICK_GAP จุดบนจอ ไม่กลายเป็นแถบทึบ (BUGS ข้อ 175.100)
  const ticks = spreadTicks(
    (p.ticks ?? []).filter((n) => inWin(at(n))),
    (n) => frac(at(n)) * width,
    TICK_GAP,
  );
  const chapters = (p.chapters ?? []).filter((c) => inWin(c.ms) && c.ms > v0);
  return (
    <>
      {showKeys && keyMs.map((ms) => <i key={ms} className="wtl-key" style={place(ms)} data-wtlkey />)}
      {ticks.map((n) => (
        <i key={n} className="wtl-tick" style={place(at(n))} data-wtltick={n} />
      ))}
      {(p.likes ?? [])
        .map(at)
        .filter(inWin)
        .map((ms) => (
          <span key={ms} className="wtl-like" style={place(ms)} data-wtllike={Math.round(ms)}>
            <IcLike size={12} fill stroke={LIKE_PINK} />
          </span>
        ))}
      {chapters.map((c) => (
        <i key={c.ms} className="wtl-chap" style={place(c.ms)} data-wtlchap={Math.round(c.ms)} />
      ))}
    </>
  );
}

/** อ่านภาพตัวอย่างทั้งเรื่องถึงไหนแล้ว ตอนเพิ่งเปิดหนัง ครบแล้วจางหาย (BUGS ข้อ 203.64 "เราอยากให้มันมีสีกำลังเพิ่มขึ้นเรื่อยๆ")
    fileOff เวลาของไฟล์ที่เฟรมแรก (มิลลิวินาที) · pct แปลงเวลาเป็นตำแหน่งบนเส้น */
export function TlLoadBar(p: { movie: string; durMs: number; fileOff: number; pct: (ms: number) => string }) {
  const g = trickProgress(p.movie);
  if (!g) return null;
  const at = Math.min(p.durMs, g.done ? p.durMs : Math.max(0, g.ms - p.fileOff));
  return (
    <div
      className={"wtl-load" + (g.done ? " done" : "")}
      style={{ width: p.pct(at) }}
      title={g.done ? undefined : `กำลังอ่านภาพตัวอย่าง ${Math.round((at / p.durMs) * 100)}%`}
      data-wtlload={g.done ? "done" : Math.round(at)}
    />
  );
}

/** ช่วงแคบกว่านี้ (จุด) วาดเป็นขีดเดียว ไม่วาดปุ่มจับสองข้างที่จะทับกันเป็นก้อน (BUGS ข้อ 175.4) */
const TINY_PX = 18;

/** แถบช่วงที่เลือก · แคบกว่าเกณฑ์เป็นขีดกว้างอย่างน้อย 4 จุดไม่มีปุ่มจับ · ปลายที่อยู่นอกเส้นไม่มีปุ่มจับ · onHand ตัวเริ่มลากปลายช่วง */
export function TlRange(p: {
  r: Range;
  fr: Framerate;
  view: TimelineView;
  onHand: (side: "a" | "b") => (e: React.MouseEvent) => void;
}) {
  const { v0, v1, frac, pct, width } = p.view,
    a = p.fr.timeAt(p.r.a),
    b = p.fr.timeAt(p.r.b + 1);
  if (b < v0 || a > v1) return null;
  const id = `${p.r.a}-${p.r.b}`,
    span = `calc(${pct(b)} - ${pct(a)})`;
  if (width > 0 && (frac(b) - frac(a)) * width < TINY_PX)
    return (
      <div
        className="wtl-range tiny"
        style={{ left: pct(a), width: `max(4px, ${span})` }}
        data-wtlrange={id}
        data-wtltiny
      />
    );
  return (
    <div className="wtl-range" style={{ left: pct(a), width: span }} data-wtlrange={id}>
      {a >= v0 && (
        <span
          className="wtl-hand a"
          onMouseDown={p.onHand("a")}
          role="slider"
          aria-label="จุดเริ่มของช่วง"
          aria-valuenow={p.r.a}
          tabIndex={-1}
          data-wtlhand="a"
        />
      )}
      {b <= v1 && (
        <span
          className="wtl-hand b"
          onMouseDown={p.onHand("b")}
          role="slider"
          aria-label="จุดจบของช่วง"
          aria-valuenow={p.r.b}
          tabIndex={-1}
          data-wtlhand="b"
        />
      )}
    </div>
  );
}

/** เวลากำกับใต้เส้น ตัวแรกชิดซ้าย ตัวท้ายชิดขวา ไม่ล้นขอบ */
export function TlScale({ view }: { view: TimelineView }) {
  const { v0, v1, width, frac, place } = view;
  return (
    <div className="wtl-scale" aria-hidden="true" data-wtlscale>
      {marks(v0, v1, niceStep(v1 - v0, width)).map((ms) => {
        const f = frac(ms);
        return (
          <span key={ms} className={f < 0.04 ? "first" : f > 0.96 ? "last" : undefined} style={place(ms)}>
            {clock(ms, false)}
          </span>
        );
      })}
    </div>
  );
}
