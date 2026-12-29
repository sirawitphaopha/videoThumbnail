/* กล่องที่หยิบออกจากชั้นมาไว้กลางจอ หมุน เปิด และเล่นจากแผ่น (BUGS ข้อ 1385)
   ชั้นข้างหลังหรี่ลง · Esc หรือกดที่ว่าง ปิดฝาแล้วลอยกลับที่เดิม · คลิกขวาได้เมนูเดียวกับบนชั้น
   ลูกศรซ้ายขวาเปลี่ยนเรื่อง ใบเดิมลอยกลับชั้นพร้อมกับที่ใบใหม่ลอยออกมา จึงมีสองเวทีสลับกัน (BUGS ข้อ 1400) */
import { Book, BookOpen, ChevronLeft, ChevronRight, Info, Play, Undo2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useEscClose } from "../../../lib/popup";
import { useLatestRef } from "../../../lib/useLatestRef";
import CasePick from "./CasePick";
import type { FilmInfo } from "./dvdFilm";
import { type Film, makeStage, type Spot, type Stage, type Swap } from "./dvdStage";

/** แถบชื่อกับปุ่มใต้กล่องสูงเท่านี้ */
const BAR = 128;
export type OutBox = { info: FilmInfo; film: Film; from: Spot };
/** เวทีกับผืนของมัน · land มีเฉพาะตอนใบบนเวทีกำลังลอยกลับ เรียกแล้วชั้นรับช่วงทันที */
type Side = { stage: Stage; el: HTMLElement; land: (() => void) | null };

export default function BoxOut({
  out,
  missing,
  side,
  home,
  near,
  onStep,
  onTaken,
  onLand,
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
  home: (id: string) => Spot;
  /** เรื่องก่อนหน้ากับถัดไปบนชั้น ว่างคือสุดชั้นแล้ว */
  near: { prev: string; next: string };
  onStep: (by: -1 | 1) => void;
  /** กล่องขึ้นกลางจอแล้ว ช่องบนชั้นว่างได้ */
  onTaken: () => void;
  /** กล่องถึงที่เดิมแล้ว ชั้นรับช่วงวาดต่อ */
  onLand: (box: OutBox) => void;
  onHome: () => void;
  onPlay: () => void;
  onDetail: () => void;
  detail: boolean;
  /** สีกล่อง รหัสใน caseColors.ts */
  color: string;
}) {
  const holder = useRef<HTMLDivElement>(null),
    first = useRef<HTMLButtonElement>(null);
  /** สองเวทีสร้างแล้วกี่อัน ตัวเวทีอยู่ใน made */
  const made = useRef<Side[]>([]);
  const [ready, setReady] = useState(0),
    [turn, setTurn] = useState(0),
    [dir, setDir] = useState<-1 | 1>(1),
    [open, setOpen] = useState(false),
    [leaving, setLeaving] = useState(false);
  const shown = !!out && !leaving;
  /** เวทีที่อยู่ข้างหน้า */
  const front = () => made.current[turn]?.stage;
  /** ใบบนเวทีนี้ลอยกลับชั้น ถึงแล้วเรียก done */
  const sendHome = (s: Side, was: OutBox, done?: () => void, swap?: Swap) => {
    const land = () => {
      if (s.land !== land) return;
      s.land = null;
      onLand(was);
      // ชั้นวาดกล่องใบนี้เสร็จก่อนแล้วค่อยซ่อนใบกลางจอ ซ่อนพร้อมกันแล้วช่องว่างแวบหนึ่งเฟรม (BUGS ข้อ 1399.4)
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!s.land && s !== made.current[live.current.turn]) s.el.style.visibility = "hidden";
          done?.();
        }),
      );
    };
    s.land = land;
    s.stage.leave(home(was.info.id), land, swap);
  };
  const close = () => {
    const s = made.current[turn];
    if (!s || !out || leaving) return;
    setLeaving(true);
    sendHome(s, out, () => {
      setLeaving(false);
      onHome();
    });
  };
  const live = useLatestRef({ missing, close, onPlay, onTaken, onLand, sendHome, turn, dir });
  useEscClose(shown, close);

  // เตรียมเวทีไว้ตอนเครื่องว่าง กดหยิบกล่องแรกแล้วไม่ต้องรอ · เวทีที่สองสร้างหลังหยิบกล่องแรก คนที่ไม่หยิบไม่เสียหน่วยความจำ
  const want = out || ready > 1 ? 2 : 1;
  useEffect(() => {
    const at = holder.current;
    if (!at || made.current.length >= want) return;
    let gone = false;
    const id = requestIdleCallback(
      () => {
        const el = document.createElement("div");
        el.className = "dvd-out-cv";
        // ซ่อนแบบยังมีขนาด ผืนวาดพร้อมใช้ตั้งแต่เฟรมแรก
        if (want > 1) el.style.visibility = "hidden";
        at.appendChild(el);
        void makeStage(el, {
          onOpen: setOpen,
          onPlay: () => live.current.onPlay(),
          onBlank: () => live.current.close(),
          canPlay: () => !live.current.missing,
        }).then((s) => {
          if (gone) {
            s.dispose();
            return el.remove();
          }
          made.current = [...made.current, { stage: s, el, land: null }];
          setReady(made.current.length);
        });
      },
      { timeout: 1500 },
    );
    return () => {
      gone = true;
      cancelIdleCallback(id);
    };
  }, [live, want]);
  useEffect(
    () => () => {
      for (const s of made.current) {
        s.stage.dispose();
        s.el.remove();
      }
      made.current = [];
      setReady(0);
    },
    [],
  );

  /** ใบที่อยู่กลางจอตอนนี้ */
  const was = useRef<OutBox | null>(null),
    /** ใบเก่ากำลังปิดฝา ใบใหม่ยังไม่ออก */
    waiting = useRef(false);
  useEffect(() => {
    const sides = made.current;
    if (!ready || was.current === out) return;
    const old = was.current;
    if (!out) {
      was.current = null;
      return;
    }
    was.current = out;
    const other = sides.length > 1 ? (turn + 1) % 2 : turn,
      to = old ? other : turn,
      s = sides[to]!;
    // เวทีนี้ยังส่งใบก่อนกลับไม่ถึง ให้ชั้นรับไปเลย
    s.land?.();
    const enter = (swap?: Swap) => {
      waiting.current = false;
      s.el.style.visibility = "";
      s.stage.show(out.film);
      s.stage.enter(out.from, swap);
      live.current.onTaken();
    };
    setTurn(to);
    if (old && to !== turn) {
      const back = sides[turn]!,
        side = live.current.dir;
      // ใบใหม่ออกมาจากข้างหลังก่อน แหวกพ้นกันแล้วค่อยขึ้นมาอยู่หน้า
      back.el.style.zIndex = "1";
      s.el.style.zIndex = "0";
      const half = () => {
        s.el.style.zIndex = "1";
        back.el.style.zIndex = "0";
      };
      waiting.current = true;
      live.current.sendHome(back, old, undefined, {
        side: side > 0 ? -1 : 1,
        go: () => enter({ side, half }),
      });
    } else {
      if (old) live.current.onLand(old);
      s.el.style.zIndex = "1";
      enter();
    }
    if (!old) first.current?.focus({ preventScroll: true });
  }, [ready, turn, out, live]);
  useEffect(() => made.current.slice(0, ready).forEach((s) => s.stage.room(side, BAR)), [ready, side]);
  useEffect(() => made.current.slice(0, ready).forEach((s) => s.stage.tint(color)), [ready, color]);
  const step = (by: -1 | 1) => {
    if (!shown || waiting.current || !(by < 0 ? near.prev : near.next)) return;
    setDir(by);
    onStep(by);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key] as -1 | 1 | undefined;
    if (!by || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return;
    e.preventDefault();
    step(by);
  };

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
      onKeyDown={onKey}
    >
      <div ref={holder} />
      {([-1, 1] as const).map((by) => {
        const id = by < 0 ? near.prev : near.next,
          name = by < 0 ? "เรื่องก่อนหน้า" : "เรื่องถัดไป",
          Icon = by < 0 ? ChevronLeft : ChevronRight;
        return (
          <button
            key={by}
            type="button"
            className={"dvd-step" + (by < 0 ? " prev" : "")}
            style={by < 0 ? undefined : { right: side + 24 }}
            data-dvd={by < 0 ? "prev" : "next"}
            aria-label={name}
            aria-disabled={!id || undefined}
            title={id ? `${name} ${by < 0 ? "←" : "→"}` : by < 0 ? "เรื่องแรกของชั้นแล้ว" : "เรื่องสุดท้ายของชั้นแล้ว"}
            onClick={() => step(by)}
          >
            <Icon size={30} aria-hidden />
          </button>
        );
      })}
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
            onClick={() => front()?.open(!open)}
          >
            {open ? <Book size={15} aria-hidden /> : <BookOpen size={15} aria-hidden />}
            {open ? "ปิดกล่อง" : "เปิดกล่อง"}
          </button>
          <button
            type="button"
            className="btn btn-main btn-sm"
            data-dvd="play"
            aria-disabled={missing || undefined}
            onClick={() => front()?.play()}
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
