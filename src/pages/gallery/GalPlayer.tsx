/* ฉากหรือหมุดเสร็จที่ขยายดูจากคลังภาพ เล่นจากไฟล์หนังด้วยตัวเล่นจริง มีเสียง เล่นวนในช่วง (BUGS ข้อ 1480)
   เดิมเอาภาพเล็กของหนังไม่เกินหกสิบภาพมาต่อกัน จึงกระตุก · ยืมตัวเล่นของหน้าดูหนังแต่ถือหนังแยกที่ (Seat ใน lib/watchJob.ts)
   หน้าตาแบบตัวดูรูป ขนาดเท่าวิดีโอจริงอยู่กลางจอ กดขยายเต็มจอได้ (ข้อ 1485.1) · ภาพนิ่งยังใช้ตัวดูรูปเดิม (GalViewer.tsx) */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "../../styles/watch.css";
import "../../styles/scene.css";
import "../../styles/gallery-player.css";
import { IbBack, IbNext, IbPause, IbPlay, IcClose, IcExpand, IcWatch } from "../../components/icons";
import { setFull, useFullscreen } from "../../lib/fullscreen";
import { useEscClose } from "../../lib/popup";
import { clock1 } from "../../lib/scene/scale";
import { useVolumeWheel } from "../../lib/useVolumeWheel";
import { firstMs, leaveGallery, SeatCtx, setVolume, sitAt, watchOpen } from "../../lib/watchJob";
import { ratioOf } from "../scene/sceneCalc";
import SceneStage from "../scene/SceneStage";
import { useStage, type Stage } from "../scene/useStage";
import { getSpeed } from "../watch/speed";
import { kindOf, type GalScene } from "./galleryCalc";
import { KIND_ICON } from "./galleryIcons";
import { thumbOf } from "./galleryThumbs";

type PlayerProps = {
  it: GalScene;
  name: string;
  onClose: () => void;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
  /** ไปดูต่อในหน้าดูหนัง */
  onWatch: () => void;
};
export default function GalPlayer(p: PlayerProps) {
  const [seated, setSeated] = useState(false);
  // ได้ที่ของตัวเองก่อน แล้วค่อยเปิดหนัง หนังของหน้าดูหนังพักไว้ที่เวลาเดิม
  useLayoutEffect(() => {
    sitAt("gallery");
    // oxlint-disable-next-line react/set-state-in-effect -- เปิดตัวเล่นหลังได้ที่แล้วเท่านั้น
    setSeated(true);
    return leaveGallery;
  }, []);
  return seated ? (
    <SeatCtx.Provider value="gallery">
      <Player {...p} />
    </SeatCtx.Provider>
  ) : null;
}

/** ถึงท้ายช่วงแล้ววนกลับต้นช่วง · ตัวเล่นบอกเวลาทุก 80 มิลลิวินาที ช่วงท้ายจึงนับถอยหลังเอง ไม่ต้องรอตารางเฟรม */
function useLoop({ w, seekMs }: Stage, from: number, to: number) {
  const back = useRef(seekMs);
  // oxlint-disable-next-line react/refs -- อ่านในตัวจับเวลาเท่านั้น
  back.current = seekMs;
  useEffect(() => {
    const left = (to - w.posMs) / getSpeed();
    if (!w.playing || left > 200) return;
    const id = setTimeout(() => back.current(from), Math.max(0, left - 10));
    return () => clearTimeout(id);
  }, [w.playing, w.posMs, from, to]);
}

/** ขนาดวิดีโอจริงเป็นจุดบนจอ แบบ 100% ของตัวดูรูป · ตารางเฟรมยังไม่มา ใช้ที่ชั้นวางจดไว้ */
function sizeOf({ w: { table }, movieRec }: Stage): { width: number; ratio: number } {
  if (table?.h) return { width: Math.round(table.h * ratioOf(table)), ratio: ratioOf(table) };
  const said = /(\d{3,5})\s*[×x]\s*(\d{3,5})/.exec(movieRec?.video ?? ""),
    [width, height] = said ? [Number(said[1]), Number(said[2])] : [960, 540];
  return { width, ratio: width / height };
}

const flipFull = () => void setFull(!document.documentElement.hasAttribute("data-full"));

function Player({ it, name, onClose, onPrev, onNext, onWatch }: PlayerProps) {
  const stage = useStage(true),
    { w, toggle, seekMs } = stage,
    { scene: s, m } = it,
    [from, to] = [firstMs(w.table, s.from), firstMs(w.table, s.to)],
    root = useRef<HTMLDivElement>(null),
    /** ฉากที่ภาพขึ้นแล้ว ก่อนหน้านั้นคลุมด้วยหน้าปก */
    [shown, setShown] = useState<string | null>(null),
    [full] = useFullscreen(),
    { width, ratio } = sizeOf(stage),
    Icon = KIND_ICON[kindOf(it)];
  useLayoutEffect(() => {
    root.current?.style.setProperty("--video", `${width}px`);
    root.current?.style.setProperty("--ratio", String(ratio));
  }, [width, ratio]);
  // ปิดหน้าต่างตอนเต็มจออยู่ คืนหน้าต่างโปรแกรมให้ด้วย
  useEffect(() => () => void setFull(false), []);
  useEffect(() => {
    watchOpen(m.path, m.id ?? null, s.from * 1000, true, true);
  }, [m.path, m.id, s]);
  useLoop(stage, from, to);
  useEscClose(true, onClose);
  if (shown !== it.key && w.playing && w.posMs > from + 40 && w.posMs < to) setShown(it.key);

  const keys = useRef({ toggle, onPrev, onNext });
  useLayoutEffect(() => {
    keys.current = { toggle, onPrev, onNext };
  });
  useEffect(() => {
    root.current?.focus();
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || (e.target as HTMLElement).closest?.("input, .mm")) return;
      const run = {
        " ": keys.current.toggle,
        ArrowLeft: keys.current.onPrev,
        ArrowRight: keys.current.onNext,
        f: flipFull,
      }[e.key];
      if (run === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      run?.();
    };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, []);

  const at = Math.min(to - from, Math.max(0, w.posMs - from)),
    pg = {
      active: true,
      stage,
      subject: { movie: m.id ?? null, path: m.path, title: m.name },
      gone: false,
      cur: null,
      toggle,
      row: { cover: shown === it.key || w.mpvErr ? null : thumbOf(it) },
    };
  return createPortal(
    // กดที่ว่างแล้วปิด ดูอย่างเดียวไม่มีงานค้าง
    <div
      ref={root}
      className={"galv-view" + (full ? " full" : "")}
      role="dialog"
      aria-label={name}
      tabIndex={-1}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      data-gal-player={it.key}
    >
      <p className="galv-name">
        <Icon size={15} />
        <span data-elip>{name}</span>
      </p>
      <div className="galv-top">
        <button type="button" className="galv-btn" onClick={onWatch} title="เปิดตรงนี้ในหน้าดูหนัง" data-galv-watch>
          <IcWatch size={16} />
          ดูในหน้าดูหนัง
        </button>
        <button type="button" className="galv-btn" onClick={onClose} title="ปิด (Esc)" aria-label="ปิด" data-galv-close>
          <IcClose size={17} />
        </button>
      </div>
      <Step dir="prev" go={onPrev} />
      <SceneStage pg={pg} whole={false} />
      <Step dir="next" go={onNext} />
      <div className="galv-bar">
        <button
          type="button"
          className="galv-btn"
          onClick={toggle}
          title={w.playing ? "หยุด (Space)" : "เล่น (Space)"}
          aria-label={w.playing ? "หยุด" : "เล่น"}
          data-galv-play={w.playing}
        >
          {w.playing ? <IbPause size={17} /> : <IbPlay size={17} />}
        </button>
        <input
          type="range"
          className="galv-line"
          min={0}
          max={Math.max(1, Math.round(to - from))}
          value={Math.round(at)}
          onChange={(e) => seekMs(from + Number(e.target.value))}
          aria-label="เวลาในช่วงนี้"
          data-galv-line
        />
        <time>
          {clock1(at)} / {clock1(to - from)}
        </time>
        <Volume volume={w.volume} />
        <button
          type="button"
          className={"galv-btn" + (full ? " on" : "")}
          onClick={flipFull}
          aria-pressed={full}
          title={full ? "กลับเป็นขนาดวิดีโอจริง (F หรือ Esc)" : "ขยายเต็มจอ (F)"}
          data-galv-full
        >
          <IcExpand size={16} />
          {full ? "ขนาดจริง" : "เต็มจอ"}
        </button>
      </div>
    </div>,
    document.body,
  );
}

function Step({ dir, go }: { dir: "prev" | "next"; go: (() => void) | null }) {
  const said = dir === "prev" ? "ชิ้นก่อนหน้า" : "ชิ้นถัดไป";
  return (
    <button
      type="button"
      className={`galv-step ${dir}`}
      aria-label={said}
      aria-disabled={!go || undefined}
      title={go ? said : `ไม่มี${said}แล้ว`}
      onClick={() => go?.()}
      data-galv-step={dir}
    >
      {dir === "prev" ? <IbBack size={18} /> : <IbNext size={18} />}
    </button>
  );
}

/** ความดังตัวเดียวกับหน้าดูหนัง หมุนล้อเมาส์บนแถบได้ */
function Volume({ volume }: { volume: number }) {
  const wheel = useVolumeWheel<HTMLLabelElement>(volume, 150, setVolume);
  return (
    <label className="galv-sound" ref={wheel} title={`ความดัง ${volume}%`}>
      เสียง
      <input
        type="range"
        className="galv-line"
        min={0}
        max={150}
        value={volume}
        onChange={(e) => setVolume(Number(e.target.value))}
        aria-label="ความดัง"
        data-galv-volume
      />
    </label>
  );
}
