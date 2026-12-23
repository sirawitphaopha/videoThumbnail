/* แถบใต้ภาพ เลือกเฟรมด้วยเส้นเวลา ไปฉากมืด สว่าง ถัดไป สลับซับ และซูม (BUGS ข้อ 1074 · รายงานข้อ 18.6.3 18.6.6) */
import { useState } from "react";
import type { SplitZoom } from "../../../components/compare/useSplitView";
import {
  IbFrameNext,
  IbFramePrev,
  IbToEnd,
  IbZoomIn,
  IbZoomOut,
  IcClock,
  IcExpand,
  IcSubtitle,
} from "../../../components/icons";
import { IcDark, IcFit, IcLight, IcReal } from "../../../components/icons/encode";
import { Range } from "../../../components/ui";
import { jumpTo, type Jump } from "./scenes";
import type { Pic } from "./usePicture";

const two = (n: number) => String(n).padStart(2, "0");
/** 1:02:03.456 */
export function timeText(t: number): string {
  const ms = Math.round(Math.max(0, t) * 1000),
    s = Math.floor(ms / 1000);
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}.${String(ms % 1000).padStart(3, "0")}`;
}

const JUMPS: { kind: Jump; label: string; Mark: typeof IcDark; about: string }[] = [
  { kind: "dark", label: "ฉากมืด", Mark: IcDark, about: "ไปฉากที่มืดที่สุดถัดไป ใช้ดูนอยส์กับสีเป็นขั้น" },
  { kind: "bright", label: "ฉากสว่าง", Mark: IcLight, about: "ไปฉากที่สว่างที่สุดถัดไป ใช้ดูขอบดำกับแสงจ้า" },
  { kind: "next", label: "ฉากถัดไป", Mark: IbToEnd, about: "เดินไปทีละช่วงทั่วทั้งเรื่อง" },
];

type Props = { pic: Pic; view: SplitZoom; setView: (v: SplitZoom) => void; fit: number; onFull: () => void };
export default function StageBar({ pic, view, setView, fit, onFull }: Props) {
  const { src, at, setAt, range, fps, burn, subsOn, setSubsOn, preview, pg, it } = pic,
    [from, to] = range,
    frame = 1 / fps;
  const [seeking, setSeeking] = useState<Jump | null>(null);
  const none = !src && "ยังไม่มีภาพให้ดู";
  const jump = async (kind: Jump) => {
    if (!it || none || seeking) return;
    setSeeking(kind);
    try {
      setAt(await jumpTo(kind, it.job.src, at, range));
    } catch (e) {
      pg.acts.bad(e, "หาฉากของเรื่องนี้ไม่สำเร็จ");
    } finally {
      setSeeking(null);
    }
  };
  /** ปุ่มไอคอนล้วน คำอธิบายอยู่ที่ชื่อปุ่มกับตอนชี้ */
  const tool = (
    mark: Record<`data-${string}`, string>,
    label: string,
    icon: React.ReactNode,
    go: () => void,
    off = none,
  ) => (
    <button
      type="button"
      className={"icon-btn" + (off ? " off" : "")}
      aria-label={label}
      aria-disabled={!!off || undefined}
      title={off || label}
      onClick={() => {
        if (!off) go();
      }}
      {...mark}
    >
      {icon}
    </button>
  );
  const noFull = none || (!preview.shown && "รอภาพแรกก่อน"),
    // ขยายจนหนึ่งจุดภาพเท่ากับหนึ่งจุดของจอจริง
    real = 1 / (fit * (window.devicePixelRatio || 1));
  return (
    <div className="pic-bar">
      <div className="pic-time" data-pic-time>
        <IcClock size={14} />
        <Range
          value={at}
          min={from}
          max={Math.max(to, from + frame)}
          step={frame}
          disabled={!!none}
          label="เวลาของภาพที่ดู"
          format={timeText}
          onChange={setAt}
        />
        <span className="pic-frame" data-pic-frame>
          {src ? (
            <>
              <b>{timeText(at)}</b> เฟรม {Math.round(at * fps).toLocaleString("en-US")}
            </>
          ) : (
            "–"
          )}
        </span>
      </div>
      <div className="pic-tools">
        {tool({ "data-pic-step": "-1" }, "ถอยหนึ่งเฟรม", <IbFramePrev size={15} />, () => setAt(at - frame))}
        {tool({ "data-pic-step": "1" }, "ไปหนึ่งเฟรม", <IbFrameNext size={15} />, () => setAt(at + frame))}
        {JUMPS.map(({ kind, label, Mark, about }) => (
          <button
            key={kind}
            type="button"
            className={"btn btn-sm " + (none ? "btn-wait" : "btn-ghost")}
            aria-disabled={!!none || !!seeking || undefined}
            title={none || about}
            onClick={() => void jump(kind)}
            data-pic-jump={kind}
          >
            {seeking === kind ? <span className="spinner" aria-hidden="true" /> : <Mark size={14} />}
            {label}
          </button>
        ))}
        <button
          type="button"
          className={"btn btn-sm " + (!burn ? "btn-wait" : subsOn ? "btn-ok" : "btn-ghost")}
          aria-pressed={!!burn && subsOn}
          aria-disabled={!burn || undefined}
          title={burn ? "สลับดูภาพที่มีซับกับไม่มีซับ ไม่เปลี่ยนค่าที่ตั้ง" : "เลือกซับที่จะฝังในหมวดซับและข้อความก่อน"}
          onClick={() => {
            if (burn) setSubsOn(!subsOn);
          }}
          data-pic-subs
        >
          <IcSubtitle size={14} />
          {burn && subsOn ? "มีซับ" : "ไม่มีซับ"}
        </button>
        <span className="pic-gap" />
        <span className="pic-k">{Math.round(view.k * fit * (window.devicePixelRatio || 1) * 100)}%</span>
        {tool({ "data-pic-zoom": "out" }, "ซูมออก", <IbZoomOut size={15} />, () =>
          setView(view.k <= 1.25 ? { k: 1, x: 0, y: 0 } : { k: view.k / 1.5, x: view.x / 1.5, y: view.y / 1.5 }),
        )}
        {tool({ "data-pic-zoom": "in" }, "ซูมเข้า", <IbZoomIn size={15} />, () => {
          const k = Math.min(16, view.k * 1.5),
            f = k / view.k;
          setView({ k, x: view.x * f, y: view.y * f });
        })}
        {tool({ "data-pic-zoom": "fit" }, "พอดีช่อง", <IcFit size={15} />, () => setView({ k: 1, x: 0, y: 0 }))}
        {tool({ "data-pic-zoom": "real" }, "ขนาดจริง หนึ่งจุดภาพต่อหนึ่งจุดของจอ", <IcReal size={15} />, () =>
          setView({ k: real, x: 0, y: 0 }),
        )}
        {tool({ "data-pic-full": "" }, "เทียบเต็มจอ", <IcExpand size={14} />, onFull, noFull)}
      </div>
    </div>
  );
}
