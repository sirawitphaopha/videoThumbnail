/* เส้นเวลาของตัวเล่น (BUGS ข้อ 170 ขั้น 3 · ROADMAP 28.10 28.24.3 28.28.5)
   ชี้แล้วขึ้นภาพเล็กของจุดนั้นกับเวลา (ภาพจาก keyframe ใกล้สุด ขึ้นเร็ว อาจคลาดจากจุดที่ชี้นิดหน่อย 28.22.5)
   โหมดเลือกช่วงปิด กดหรือลากเพื่อไปเวลานั้น · เปิด กดแล้วได้ช่วงย้อน 1 วินาที ไปข้างหน้า 4 วินาที ลากปลายช่วงปรับได้ ยาวไม่เกิน 10 วินาที
   ใช้ทั้งในหน้าดูหนังและหน้าต่างเลือกเวลาของหน้าเฟรม · ticks ขีดจุดเปลี่ยนฉาก (เลขเฟรม)
   หน้าต่างเลือกเวลาใช้สองเส้น (BUGS ข้อ 175) เส้นทั้งเรื่อง กับเส้นใกล้ช่วงที่เลือก (from to) ที่ขีดคีย์เฟรมและปุ่มจับปลายช่วงใหญ่พอลาก
   ภาพตอนชี้ของทั้งสองเส้นขึ้นในที่ว่างที่หน้าต่างเว้นไว้ (peekIn) ไม่ลอยทับของข้างบน
   ตัวแปลงเวลา useTimelineView.ts · ภาพตอนชี้ useTimelinePeek.ts · กดกับลาก useTimelineDrag.ts · ชิ้นส่วนที่วาด TimelineParts.tsx */
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Framerate } from "../../lib/vidFrames";
import { clock, type Range } from "../framegrab/grabCalc";
import { TlLoadBar, TlMarks, TlPeek, TlRange, TlScale } from "./TimelineParts";
import { chapterAt } from "./useChapters";
import { useTimelineDrag } from "./useTimelineDrag";
import { useTimelinePeek } from "./useTimelinePeek";
import { useTimelineView } from "./useTimelineView";

export type TimelineProps = {
  movie: string;
  fr: Framerate;
  count: number;
  durMs: number;
  posMs: number;
  /** เวลาของไฟล์ที่ ffmpeg ใช้ (วินาที) จากเวลานับจากเฟรมแรก */
  toFile: (ms: number) => number;
  keys: number[];
  ticks?: number[];
  /** บทของหนัง เวลาเริ่มนับจากเฟรมแรก (มิลลิวินาที) ขีดเต็มความสูงแถบ ชี้แล้วภาพตอนชี้บอกชื่อบท แบบ MPC-HC (BUGS ข้อ 177.3) */
  chapters?: { ms: number; title: string }[];
  /** เฟรมที่กดหัวใจไว้ (เลขเฟรม) หัวใจสีชมพูบนเส้นตรงเฟรมนั้น (BUGS ข้อ 188.2 "ในเส้นเวลา ห้มีรูปหัวใจด้วย") */
  likes?: number[];
  range: Range | null;
  rangeMode: boolean;
  onSeek?: (ms: number, exact: boolean) => void;
  onRange: (r: Range) => void;
  /** ช่วงที่ตั้งด้วยคีย์ I กับ O ลากปลายแล้วยาวเกิน 10 วินาทีได้ ใช้จำฉาก (BUGS ข้อ 1112) */
  anyLength?: boolean;
  /** ของที่หน้าดูหนังวางเพิ่มบนเส้น · ชิ้นที่รับเมาส์เองติด data-wtlown */
  children?: ReactNode;
  /** ดูดจุดเริ่มจุดจบเข้าหาจุดเปลี่ยนฉาก (ขั้น 7) */
  snap?: (n: number) => number;
  label: string;
  /** ช่วงเวลาที่เส้นนี้แสดง (มิลลิวินาที) ไม่ส่ง = ทั้งเรื่อง */
  from?: number;
  to?: number;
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

export default function Timeline(p: TimelineProps) {
  const view = useTimelineView(p),
    peek = useTimelinePeek(p, view),
    { move, leave, down, drag } = useTimelineDrag(p, view, peek);
  const { bar, root, v0, v1, pct, place, inWin } = view,
    { shown } = peek,
    scaled = p.scale && view.width > 0,
    rest = p.markFrame != null ? p.fr.timeAt(p.markFrame) : null;
  const box = shown && (
    <TlPeek
      x={shown.x}
      img={shown.img}
      peekW={peek.peekW}
      waitW={peek.waitW}
      at={shown.at}
      chapName={chapterAt(p.chapters ?? [], shown.ms)}
    />
  );
  return (
    // เมาส์อยู่ใกล้เส้น ลงไปถึงแถวตัวเลขเวลา ภาพตอนชี้ขึ้นเหมือนชี้บนเส้น กดและลากได้เหมือนกัน (BUGS ข้อ 175.42 "ให้เนื้อที่ที่เอาเมาส์ไปอยู่ใกล้เเล้วมันขึ้นเฟรม ไม่เกินเลข")
    <div
      ref={root}
      className={"wtl" + (p.plain ? "" : " mpc") + (p.rangeMode ? " ranging" : "") + (scaled ? " scaled" : "")}
      data-wtl
      data-range-mode={p.rangeMode ? "1" : "0"}
      onMouseMove={move}
      onMouseLeave={leave}
      onMouseDown={down}
    >
      <div
        ref={bar}
        className="wtl-bar"
        role="slider"
        aria-label={p.label}
        aria-valuemin={Math.round(v0)}
        aria-valuemax={Math.round(v1)}
        aria-valuenow={Math.round(p.posMs)}
        aria-valuetext={clock(p.posMs)}
        tabIndex={-1}
        data-wtlbar
      >
        <div className="wtl-track" />
        {p.loadBar && <TlLoadBar movie={p.movie} durMs={p.durMs} fileOff={p.toFile(0) * 1000} pct={pct} />}
        {!p.plain && <div className="wtl-done" style={{ width: pct(p.posMs) }} />}
        <TlMarks p={p} view={view} />
        {p.range && <TlRange r={p.range} fr={p.fr} view={view} onHand={drag} />}
        {!p.plain && inWin(p.posMs) && <div className="wtl-head" style={place(p.posMs)} />}
        {/* ขีดตรงจุดที่เมาส์ชี้ บอกว่าภาพตอนชี้เป็นของตรงไหนบนเส้น (BUGS ข้อ 175.10) */}
        {shown && <div className="wtl-hover" style={place(shown.at)} data-wtlhover />}
        {/* ตอนไม่ได้ชี้ เส้นเดียวกันอยู่ตรงเฟรมที่ภาพในที่ว่างแสดงอยู่ (BUGS ข้อ 175.28) */}
        {!shown && rest !== null && inWin(rest) && (
          <div className="wtl-hover wtl-mark" style={place(rest)} data-wtlmark={p.markFrame} />
        )}
        {p.children}
      </div>
      {scaled && <TlScale view={view} />}
      {box && (p.peekIn ? createPortal(box, p.peekIn) : box)}
    </div>
  );
}
