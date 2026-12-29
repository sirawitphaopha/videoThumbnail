/* กล่องที่หยิบออกจากชั้นมาไว้กลางจอ หมุน เปิด และเล่นจากแผ่น (BUGS ข้อ 1385)
   ชั้นข้างหลังหรี่ลง · Esc หรือกดที่ว่าง ปิดฝาแล้วลอยกลับที่เดิม · คลิกขวาได้เมนูเดียวกับบนชั้น */
import { Book, BookOpen, Info, Play, Undo2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useEscClose } from "../../../lib/popup";
import { useLatestRef } from "../../../lib/useLatestRef";
import CasePick from "./CasePick";
import type { FilmInfo } from "./dvdFilm";
import { type Film, makeStage, type Spot, type Stage } from "./dvdStage";

/** แถบชื่อกับปุ่มใต้กล่องสูงเท่านี้ */
const BAR = 128;
export type OutBox = { info: FilmInfo; film: Film; from: Spot };

export default function BoxOut({
  out,
  missing,
  side,
  home,
  onTaken,
  onHome,
  onPlay,
  onDetail,
  detail,
  color,
}: {
  out: OutBox | null;
  /** ไฟล์หนังหาไม่เจอ เล่นไม่ได้ */
  missing: boolean;
  /** แผงรายละเอียดทางขวากินที่กี่จุด */
  side: number;
  /** ที่เดิมของกล่องบนจอ */
  home: () => Spot;
  /** กล่องขึ้นกลางจอแล้ว ช่องบนชั้นว่างได้ */
  onTaken: () => void;
  onHome: () => void;
  onPlay: () => void;
  onDetail: () => void;
  detail: boolean;
  /** สีกล่อง รหัสใน caseColors.ts */
  color: string;
}) {
  const box = useRef<HTMLDivElement>(null),
    first = useRef<HTMLButtonElement>(null);
  const [stage, setStage] = useState<Stage | null>(null),
    [open, setOpen] = useState(false),
    [leaving, setLeaving] = useState(false);
  const shown = !!out && !leaving;
  const close = () => {
    if (!stage || !shown) return;
    setLeaving(true);
    stage.leave(home(), () => {
      setLeaving(false);
      onHome();
    });
  };
  const live = useLatestRef({ missing, close, onPlay, onTaken });
  useEscClose(shown, close);

  // เตรียมเวทีไว้ตอนเครื่องว่าง กดหยิบกล่องแรกแล้วไม่ต้องรอ
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let gone = false,
      made: Stage | null = null;
    const id = requestIdleCallback(
      () =>
        void makeStage(el, {
          onOpen: setOpen,
          onPlay: () => live.current.onPlay(),
          onBlank: () => live.current.close(),
          canPlay: () => !live.current.missing,
        }).then((s) => {
          if (gone) return s.dispose();
          made = s;
          setStage(s);
        }),
      { timeout: 1500 },
    );
    return () => {
      gone = true;
      cancelIdleCallback(id);
      made?.dispose();
    };
  }, [live]);

  useEffect(() => {
    if (!stage || !out) return;
    stage.show(out.film);
    stage.enter(out.from);
    live.current.onTaken();
    first.current?.focus({ preventScroll: true });
  }, [stage, out, live]);
  useEffect(() => stage?.room(side, BAR), [stage, side]);
  useEffect(() => stage?.tint(color), [stage, color]);

  const i = out?.info,
    why = missing ? "เล่นไม่ได้ หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : "";
  return (
    <div
      className={"dvd-out" + (shown ? " on" : "") + (out ? " busy" : "")}
      role="dialog"
      aria-label={i ? `กล่อง ${i.code}` : "กล่องดีวีดี"}
      aria-hidden={!out}
      inert={!out}
      data-dvdout={i?.id}
      data-mid={i?.id}
    >
      <div ref={box} className="dvd-out-cv" />
      <div className="dvd-out-bar" style={{ right: side }}>
        <div className="dvd-out-name">
          <b className="jcode">{i?.code}</b>
          <span className="dvd-out-title">{i?.title === i?.code ? "" : i?.title}</span>
          <span className="dvd-out-who">{i?.who}</span>
        </div>
        <div className="dvd-out-acts">
          <button
            ref={first}
            type="button"
            className="btn btn-ghost btn-sm"
            data-dvd="open"
            onClick={() => stage?.open(!stage.isOpen())}
          >
            {open ? <Book size={15} aria-hidden /> : <BookOpen size={15} aria-hidden />}
            {open ? "ปิดกล่อง" : "เปิดกล่อง"}
          </button>
          <button
            type="button"
            className="btn btn-main btn-sm"
            data-dvd="play"
            aria-disabled={missing || undefined}
            onClick={() => stage?.play()}
          >
            <Play size={15} aria-hidden />
            เล่น
          </button>
          <button
            type="button"
            className={"btn btn-ghost btn-sm" + (detail ? " pressed" : "")}
            data-dvd="detail"
            aria-pressed={detail}
            onClick={onDetail}
          >
            <Info size={15} aria-hidden />
            รายละเอียด
          </button>
          <button type="button" className="btn btn-ghost btn-sm" data-dvd="back" title="Esc" onClick={close}>
            <Undo2 size={15} aria-hidden />
            เก็บเข้าชั้น
          </button>
          <CasePick />
        </div>
        <div className="dvd-out-hint" data-dvd-why={why || undefined}>
          {why || "ลากเพื่อหมุน เลื่อนล้อเพื่อซูม กดที่กล่องเพื่อเปิด"}
        </div>
      </div>
    </div>
  );
}
