/* กลุ่มปุ่มในแถบล่างของหน้าดูหนัง แยกจาก PlayerBar.tsx ตามตัวเฝ้าขนาดไฟล์ (BUGS ข้อ 1112 · กฎแบ่งไฟล์ ข้อ 173)
   PlayGroup เล่น เดินทีละเฟรม เวลา ไปจุดเปลี่ยนฉาก · RangeInfo ช่วงที่ตั้งไว้ · SceneGroup ตั้งจุด (เก็บเป็นอะไรอยู่ QuickTags.tsx)
   RangeGroup เลือกช่วงกับแตกเฟรม · SoundGroup ความดังกับเต็มจอ */
import InfoTip from "../../components/InfoTip";
import {
  IbFrameNext,
  IbFramePrev,
  IbJumpEnd,
  IbJumpStart,
  IbPause,
  IbPlay,
  IbRange,
  IcClose,
  IcExpand,
  IcFrames,
} from "../../components/icons";
import { IcPose } from "../../components/icons/scene";
import { IcByList, IcFinish } from "../../components/icons/tagging";
import { IcMarkIn, IcMarkOut, IcSceneKeep } from "../../components/icons/watch";
import { FixedTime } from "../../components/ui";
import type { Tip } from "../../lib/codecAdv";
import { keyLabel } from "../../lib/keymap";
import { fillTip, tip } from "../../lib/tips";
import { useVolumeWheel } from "../../lib/useVolumeWheel";
import type { Framerate } from "../../lib/vidFrames";
import { setRange, setRangeMode, setVolume, type WatchSt } from "../../lib/watchJob";
import { clock } from "../framegrab/grabCalc";
import { grabRange, grabWhy, hasMark, lengthText, type Side } from "./sceneMarkCalc";
import { NextBtn, SkipBtn, SpeedBtn, SpeedNow } from "./JumpBtns";
import type { NextFilm } from "./nextFile";
import type { WatchCtx } from "./useWatch";

const DROP_TIP: Tip = tip("PlayerBar.DROP_TIP");
const rangeTip = (): Tip =>
  fillTip(tip("PlayerBar.rangeTip"), {
    markIn: keyLabel("watch.mark-in"),
    markOut: keyLabel("watch.mark-out"),
    keep: keyLabel("watch.scene-keep"),
  });
/** เรียงตามหัวข้อในกล่อง ไอคอนเดียวกับบนปุ่ม */
const RANGE_ICONS = [
  <IcMarkIn key="mark" />,
  <IcSceneKeep key="keep" />,
  <IcPose key="pose" size={15} />,
  <IcFinish key="finish" size={15} />,
  <IcByList key="list" size={15} />,
  <IbRange key="range" />,
  <IcFrames key="grab" size={15} />,
];
/** ชื่อปุ่มกับคีย์ลัดในวงเล็บ ไม่ได้ตั้งคีย์ไว้ไม่มีวงเล็บ */
const withKey = (name: string, id: string) => (keyLabel(id) ? `${name} (${keyLabel(id)})` : name);
/** กดด้วยเมาส์แล้วโฟกัสไม่ย้ายมาที่ปุ่ม ไม่งั้นกด Space หยุดหนังแล้วปุ่มนี้ทำงานซ้ำ จุดที่ตั้งไว้เลื่อน */
const keepFocus = (e: React.MouseEvent) => e.preventDefault();

/** cuts จุดเปลี่ยนฉากมาจากการหาแบบละเอียดไหม · noTable เหตุผลที่ปุ่มซึ่งใช้เลขเฟรมยังกดไม่ได้ */
export function PlayGroup({
  pg,
  durMs,
  noTable,
  precise,
  saved,
  onJump,
  next,
  onNext,
}: {
  pg: WatchCtx;
  durMs: number;
  noTable?: string;
  precise: boolean;
  /** เก็บไว้กี่ช่วง ยังไม่มีเลย ปุ่มไปตามจุดที่ภาพเปลี่ยน */
  saved: number;
  onJump: (d: 1 | -1) => void;
  /** หนังเรื่องถัดไป (nextFile.ts) */
  next: NextFilm | null | undefined;
  onNext: () => void;
}) {
  const { w, frame, ready, step, toggle } = pg,
    wait = ready ? undefined : "กำลังเปิดหนัง รอสักครู่",
    playName = w.playing ? "หยุดชั่วคราว" : "เล่น";
  const stepTitle = (name: string, id: string) =>
    noTable ??
    withKey(name, id) +
      (saved ? " ที่เก็บไว้" : ` เรื่องนี้ยังไม่ได้เก็บฉาก จึงไปตามจุดที่ภาพเปลี่ยนจาก${precise ? "การหาแบบละเอียด" : " keyframe"}`);
  return (
    <div className="wgrp">
      {/* ปุ่มเดินหนังทั้งหมดอยู่ด้วยกัน ปุ่มเล่นอยู่กลาง ยิ่งไกลยิ่งข้ามไกล (BUGS ข้อ 1258 "เอาไปใส่ด้วยกันสิ") */}
      <button
        type="button"
        className="btn btn-ghost btn-icon wneed"
        aria-disabled={!!noTable || undefined}
        onClick={() => onJump(-1)}
        aria-label="ไปฉากก่อนหน้า"
        title={stepTitle("ไปฉากก่อนหน้า", "watch.scene-prev")}
        data-wscene="-1"
      >
        <IbJumpStart />
      </button>
      <SpeedBtn dir={-1} />
      <SkipBtn pg={pg} dir={-1} />
      <button
        type="button"
        className="btn btn-ghost btn-icon"
        onClick={() => step(-1)}
        aria-label="ถอยหลังหนึ่งเฟรม"
        title={withKey("ถอยหลังหนึ่งเฟรม", "watch.prev")}
        data-wstep="-1"
      >
        <IbFramePrev />
      </button>
      <button
        type="button"
        className="btn btn-main btn-icon wplay"
        onClick={toggle}
        aria-disabled={!!wait}
        title={wait ?? withKey(playName, "watch.play")}
        aria-label={playName}
        data-wplay={w.playing ? "pause" : "play"}
      >
        {w.playing ? <IbPause /> : <IbPlay />}
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-icon"
        onClick={() => step(1)}
        aria-label="เดินหน้าหนึ่งเฟรม"
        title={withKey("เดินหน้าหนึ่งเฟรม", "watch.next")}
        data-wstep="1"
      >
        <IbFrameNext />
      </button>
      <SkipBtn pg={pg} dir={1} />
      <SpeedBtn dir={1} />
      <button
        type="button"
        className="btn btn-ghost btn-icon wneed"
        aria-disabled={!!noTable || undefined}
        onClick={() => onJump(1)}
        aria-label="ไปฉากถัดไป"
        title={stepTitle("ไปฉากถัดไป", "watch.scene-next")}
        data-wscene="1"
      >
        <IbJumpEnd />
      </button>
      <NextBtn next={next} onNext={onNext} />
      <span className="wtime" data-wtime>
        <FixedTime t={clock(w.posMs)} longest={clock(9 * 3_600_000)} />
        <span className="wsep">จาก</span>
        <FixedTime t={clock(durMs, false)} longest={clock(9 * 3_600_000, false)} />
      </span>
      {/* กว้างเท่าเลขเฟรมยาวสุดตั้งแต่ต้น เลขยาวขึ้นแล้วของข้าง ๆ ไม่ขยับ (BUGS ข้อ 175.68 "กันที่ไว้ให้ตัวเลข") */}
      <span className="small wfno" data-wframe>
        เฟรม {w.table ? frame.toLocaleString("en-US") : "–"}
      </span>
      {/* เฟรมที่ตกตอนเล่น เครื่องวาดไม่ทันจึงข้ามไป ภาพกระตุก มีตกขึ้นสีส้ม (BUGS ข้อ 175.59 "เล่นหนังเเล้วมัน lag ให้ระบบมันเเสดงเฟรมที่ติดลบด้วย") */}
      <span className={"small wdrop" + (w.drop > 0 ? " bad" : "")} data-wdrop={w.drop}>
        <span className="wdropn">ตก {w.drop.toLocaleString("en-US")}</span>
        <InfoTip title="เฟรมที่ตก" tip={DROP_TIP} />
      </span>
      <SpeedNow />
    </div>
  );
}

/** ช่วงที่ตั้งไว้ ช่วงที่เลือกค้างไว้ หรือจุดเดียวที่ตั้งแล้วกับความยาวจนถึงภาพที่ดูอยู่ · อยู่ในแถวปุ่ม ไม่กินแถวของตัวเอง (BUGS ข้อ 175.56 "เอาคำบรรยายไปไว้ที่อื่น กินที่")
    แถวแคบเหลือแค่ความยาว (.wrlong ซ่อน) เวลาเต็มดูได้ตอนชี้ */
export function RangeInfo({ w, fr }: { w: WatchSt; fr: Framerate }) {
  const { edge, posMs } = w,
    held = !w.range && !edge ? w.picked : null,
    range = w.range ?? held;
  if (!range && !edge) return null;
  const at = edge ? fr.timeAt(edge.side === "a" ? edge.n : edge.n + 1) : 0,
    [from, to] = range ? [fr.timeAt(range.a), fr.timeAt(range.b + 1)] : [Math.min(at, posMs), Math.max(at, posMs)],
    where = held
      ? `เลือกอยู่ ${clock(from, false)} ถึง ${clock(to, false)}`
      : range
        ? `ช่วง ${clock(from)} ถึง ${clock(to)}`
        : `ฉาก${edge?.side === "a" ? "เริ่ม" : "จบ"} ${clock(at)}`,
    long = `ยาว ${lengthText(to - from)}`;
  return (
    <span className="wrbox">
      <span
        className="small wrinfo"
        title={`${where} ${long}`}
        data-wrangeinfo={held ? "picked" : range ? "1" : edge?.side}
      >
        <span className="wrlong">{where} </span>
        {long}
      </span>
      <button
        type="button"
        className="btn btn-ghost btn-icon wrclear"
        onMouseDown={keepFocus}
        onClick={() => setRange(null)}
        aria-label={held ? "เลิกเลือกช่วงนี้" : "ล้างจุดเริ่มกับจุดจบ"}
        title={held ? `เลิกเลือกช่วงนี้ ${long} ที่เก็บไว้ยังอยู่` : `ล้างจุดเริ่มกับจุดจบที่ตั้งไว้ ${long}`}
        data-ws-clear
      >
        <IcClose size={13} />
      </button>
    </span>
  );
}

/** เริ่มฉาก จบฉาก · จุดที่ตั้งไว้แล้วปุ่มติดสี กดซ้ำเอาออก คีย์ลัดยังย้ายจุด (BUGS ข้อ 1456) · แถวแคบเหลือแต่ไอคอน */
export function SceneGroup({
  w,
  noTable,
  onMark,
  onDrop,
}: {
  w: WatchSt;
  noTable?: string;
  onMark: (side: Side) => void;
  onDrop: (side: Side) => void;
}) {
  const markBtn = (side: Side, name: string, icon: React.ReactNode, id: string) => {
    const on = hasMark(w, side),
      point = side === "a" ? "จุดเริ่มฉาก" : "จุดจบฉาก",
      move = keyLabel(id) ? ` หรือกด ${keyLabel(id)} เพื่อย้ายมาที่ภาพนี้` : "";
    return (
      <button
        type="button"
        className={"btn btn-ghost btn-sm wsc-btn wneed" + (on ? " on" : "")}
        aria-disabled={!!noTable || undefined}
        aria-pressed={on}
        onMouseDown={keepFocus}
        onClick={() => {
          if (!noTable) (on ? onDrop : onMark)(side);
        }}
        aria-label={name}
        title={
          noTable ??
          (on
            ? `กดอีกครั้งเพื่อเอา${point}ออก${move}`
            : `${withKey(name, id)} ตรงภาพที่เห็นอยู่${w.edge && !on ? " แล้วเก็บเป็นฉากให้เลย" : ""}`)
        }
        {...{ [side === "a" ? "data-ws-in" : "data-ws-out"]: "" }}
      >
        {icon}
        <span className="wsc-word">{name}</span>
      </button>
    );
  };
  return (
    <div className="wgrp">
      {markBtn("a", "เริ่มฉาก", <IcMarkIn />, "watch.mark-in")}
      {markBtn("b", "จบฉาก", <IcMarkOut />, "watch.mark-out")}
    </div>
  );
}

export function RangeGroup({
  w,
  fr,
  noTable,
  onGrab,
}: {
  w: WatchSt;
  fr: Framerate;
  noTable?: string;
  onGrab: () => void;
}) {
  const range = grabRange(fr, w),
    why = grabWhy(fr, range);
  return (
    <div className="wgrp wrange">
      <button
        type="button"
        className={"btn btn-ghost btn-sm wneed" + (w.rangeMode ? " on" : "")}
        aria-pressed={w.rangeMode}
        aria-disabled={!!noTable || undefined}
        onClick={() => {
          if (!noTable) setRangeMode(!w.rangeMode);
        }}
        aria-label="เลือกช่วง"
        title={noTable ?? withKey("เลือกช่วงบนเส้นเวลา", "watch.range")}
        data-wrangemode
      >
        <IbRange />
        <span className="wword">เลือกช่วง</span>
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-sm wgrab"
        aria-disabled={!!why || undefined}
        onClick={() => {
          if (!why) onGrab();
        }}
        aria-label="แตกเฟรม"
        title={why ?? (range ? "แตกทุกเฟรมในช่วงที่เลือกแล้วไปหน้าเฟรม" : "ยังไม่ได้เลือกช่วง กดแล้วโปรแกรมจะถามช่วงเวลาก่อน")}
        data-wgrab
      >
        <IcFrames size={15} />
        <span className="wword">แตกเฟรม</span>
      </button>
      {/* ปุ่มเดียวอธิบายครบตั้งแต่เริ่มฉากถึงแตกเฟรม (BUGS ข้อ 1460) */}
      <InfoTip title="ปุ่มฉากและแตกเฟรม" tip={rangeTip()} icons={RANGE_ICONS} />
    </div>
  );
}

/** เลือกเสียงกับซับอยู่เมนูคลิกขวาบนภาพหนัง ไม่กินที่แถบล่าง (BUGS ข้อ 175.87 277) */
export function SoundGroup({ volume, full, onFull }: { volume: number; full: boolean; onFull: () => void }) {
  const wheelBox = useVolumeWheel<HTMLLabelElement>(volume, 150, setVolume);
  const fullName = full ? "ออกจากเต็มจอ" : "เต็มจอ";
  return (
    <div className="wgrp">
      {/* ไอคอนลำโพงแบบแถบเล่นเสียงของหน้ากราฟ ตัวเลขเปอร์เซ็นต์ดูได้ตอนชี้ ใส่ตัวเลขแล้วแถวปุ่มล้นหน้าต่าง 1280 บอกว่าเป็นที่ปรับเสียง (BUGS ข้อ 175.51 "ไหน icon ที่บ่งบอกว่ามันคือที่เพิ่มเสียง") */}
      <label className="gp-vol" ref={wheelBox} title={`ความดัง ${volume}%`} data-wvolbox>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" fillOpacity=".15" />
          {volume > 0 ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="m16 9 5 6M21 9l-5 6" />}
        </svg>
        <input
          type="range"
          className="wvol"
          min={0}
          max={150}
          step={1}
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          aria-label="ความดัง"
          title={`ความดัง ${volume}%`}
          data-wvol
        />
      </label>
      <button
        type="button"
        className="btn btn-ghost btn-icon"
        onClick={onFull}
        aria-pressed={full}
        aria-label={fullName}
        title={withKey(fullName, "watch.full")}
        data-wfull
      >
        <IcExpand />
      </button>
    </div>
  );
}
