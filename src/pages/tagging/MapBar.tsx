/* แถบเครื่องมือเหนือแผนที่ภาพ มุมมอง ซูม ขนาดช่อง ความคืบหน้า เลิกทำ (BUGS ข้อ 1229) */
import { useSyncExternalStore } from "react";
import Dropdown from "../../components/Dropdown";
import {
  IbRedo,
  IbTick,
  IbUndo,
  IbZoomIn,
  IbZoomOut,
  IcClock,
  IcCoverL,
  IcCoverM,
  IcCoverS,
} from "../../components/icons";
import { IcTag } from "../../components/icons/guide";
import { IcLongStrip, IcMapGrid, IcPin } from "../../components/icons/scene";
import InfoTip from "../../components/InfoTip";
import { Seg } from "../../components/ui";
import { LEVELS, secLabel, type CellSize, type Sec } from "../../lib/tagging/mapCalc";
import { useMapPrefs } from "../../lib/tagging/prefs";
import { tip } from "../../lib/tips";
import { cellLane } from "./MapRow";
import type { MapZoom } from "./useMapZoom";
import type { Saves } from "./useSaves";

export type Mode = "grid" | "strip";
const SIZES: { value: CellSize; label: React.ReactNode; aria: string }[] = [
  { value: "s", label: <IcCoverS />, aria: "ช่องเล็ก" },
  { value: "m", label: <IcCoverM />, aria: "ช่องกลาง" },
  { value: "l", label: <IcCoverL />, aria: "ช่องใหญ่" },
];
const secs = (base: Sec) =>
  LEVELS.map((s) => ({ value: String(s), label: secLabel(s), ...(s === base && { note: "ค่าตั้งต้น" }) }));

type BarProps = {
  mode: Mode;
  onMode: (m: Mode) => void;
  zoom: MapZoom;
  /** ทำแผนที่ไปถึงไหน 0 ถึง 1 · null คือครบแล้วหรือไม่ได้ทำ */
  share: number | null;
  saves: Saves;
  /** ติดท่าไปแล้วกี่ส่วนของเรื่อง กับกี่ช่วง */
  done: { share: number; poses: number; acts: number };
};
export default function MapBar({ mode, onMode, zoom, share, saves, done }: BarProps) {
  return (
    <div className="tg-bar" data-tg-bar>
      <Seg
        small
        label="มุมมอง"
        value={mode}
        onChange={onMode}
        options={[
          {
            value: "grid",
            label: (
              <>
                <IcMapGrid /> แผนที่ภาพ
              </>
            ),
          },
          {
            value: "strip",
            label: (
              <>
                <IcLongStrip /> แถบยาว
              </>
            ),
          },
        ]}
      />
      {mode === "grid" && <MapTools zoom={zoom} />}
      <span className="sp-fill" />
      {share !== null && (
        <span className="tg-share" role="status" data-tg-share={Math.round(share * 100)}>
          <span className="spinner" />
          กำลังเก็บภาพ
          <em>{Math.round(share * 100)}%</em>
        </span>
      )}
      {share === null && mode === "grid" && <Sharpening />}
      <Saved saves={saves} />
      <Count done={done} />
      <UndoBtns saves={saves} />
    </div>
  );
}

/** ซูมละเอียดแล้วกำลังถอดภาพที่ตรงเวลามาทับ (BUGS ข้อ 1335) */
function Sharpening() {
  const at = useSyncExternalStore(cellLane.subscribe, cellLane.progress);
  if (!at) return null;
  const [got, all] = at.split("/");
  return (
    <span
      className="tg-share"
      role="status"
      title="ภาพที่เห็นอยู่อาจห่างจากเวลาบนช่องไม่กี่วินาที กำลังถอดภาพที่ตรงเวลามาแทน"
      data-tg-sharpening={at}
    >
      <span className="spinner" />
      กำลังเก็บภาพตรงเวลา {got} จาก {all}
    </span>
  );
}

function MapTools({ zoom }: { zoom: MapZoom }) {
  const { size, base, set } = useMapPrefs(),
    far = zoom.canOut ? null : "เห็นทั้งเรื่องที่หยาบสุดแล้ว",
    near = zoom.canIn ? null : "ละเอียดสุดแล้ว",
    pinned = zoom.sec === base;
  return (
    <>
      <div className="sp-grp">
        <button
          type="button"
          className={"icon-btn" + (far ? " off" : "")}
          aria-disabled={!!far || undefined}
          aria-label="ซูมออก"
          title={far ?? "ซูมออก ภาพห่างขึ้น"}
          onClick={() => !far && zoom.by(-1)}
          data-tg-zoom="out"
        >
          <IbZoomOut size={16} />
        </button>
        {/* กล่องของตัวเอง รายการที่กางกว้างถึงขอบกล่องที่ครอบ ไม่งั้นยาวไปถึงปุ่มสุดท้ายของกลุ่ม */}
        <div>
          <Dropdown
            label="ช่องละ"
            icon={<IcClock />}
            value={String(zoom.sec)}
            onChange={(v) => zoom.to(Number(v) as Sec)}
            options={secs(base)}
            display={(o) => `ช่องละ ${o?.label ?? ""}`}
            portal
          />
        </div>
        <button
          type="button"
          className={"icon-btn" + (near ? " off" : "")}
          aria-disabled={!!near || undefined}
          aria-label="ซูมเข้า"
          title={near ?? "ซูมเข้าตรงช่องที่เลือก ภาพถี่ขึ้น"}
          onClick={() => !near && zoom.by(1)}
          data-tg-zoom="in"
        >
          <IbZoomIn size={16} />
        </button>
        <button
          type="button"
          className={"icon-btn" + (pinned ? " on" : "")}
          aria-pressed={pinned}
          aria-label="ใช้เป็นค่าตั้งต้น"
          title={
            pinned
              ? `เปิดเรื่องแล้วเริ่มที่ช่องละ ${secLabel(base)} เปลี่ยนความถี่แล้วกดปุ่มนี้เพื่อตั้งใหม่`
              : `เปิดเรื่องแล้วเริ่มที่ช่องละ ${secLabel(zoom.sec)} ทุกครั้ง ตอนนี้ตั้งไว้ที่ ${secLabel(base)}`
          }
          onClick={() => set({ cell: zoom.sec })}
          data-tg-pin={base}
        >
          <IcPin size={16} />
        </button>
      </div>
      <Seg small label="ขนาดช่อง" value={size} onChange={(size) => set({ size })} options={SIZES} />
      <InfoTip title="แผนที่ภาพ" tip={tip("tagging.MAP")} />
    </>
  );
}

/** ติดแท็กไปแล้วเท่าไหร่ */
function Count({ done: { share, poses, acts } }: Pick<BarProps, "done">) {
  if (!poses && !acts) return null;
  const pct = share > 0 && share < 0.01 ? "ไม่ถึง 1" : Math.round(share * 100);
  return (
    <span
      className="tg-count"
      title={`ติดท่าแล้ว ${poses} ช่วง รวมเวลาได้ ${pct}% ของเรื่อง และการกระทำ ${acts} ช่วง`}
      data-tg-count={poses + acts}
    >
      <IcTag size={14} />
      <i>
        <b style={{ width: `${share * 100}%` }} />
      </i>
      ติดแล้ว {pct}% {poses + acts} ช่วง
    </span>
  );
}

/** ผลการบันทึกล่าสุด ขึ้นแล้วหายเอง */
function Saved({ saves: { saving, note } }: { saves: Saves }) {
  if (saving)
    return (
      <span className="sp-saved" data-tg-saved="busy">
        <span className="spinner" />
        กำลังบันทึก
      </span>
    );
  return note ? (
    <span className="sp-saved ok" role="status" data-tg-saved="ok">
      <IbTick size={14} />
      {note}
    </span>
  ) : null;
}

function UndoBtns({ saves: { undo, redo, undoLast, redoLast } }: { saves: Saves }) {
  const acts = [
    { id: "undo", icon: <IbUndo />, name: "เลิกทำ", why: undo ? null : "ยังไม่มีอะไรให้เลิกทำ", say: undo, run: undoLast },
    { id: "redo", icon: <IbRedo />, name: "ทำซ้ำ", why: redo ? null : "ยังไม่มีอะไรให้ทำซ้ำ", say: redo, run: redoLast },
  ];
  return (
    <div className="sp-grp">
      {acts.map((x) => (
        <button
          key={x.id}
          type="button"
          className={"icon-btn" + (x.why ? " tg-idle" : "")}
          aria-disabled={!!x.why || undefined}
          aria-label={x.name}
          title={x.why ?? `${x.name} ${x.say}`}
          onClick={() => !x.why && void x.run()}
          data-tg-step={x.id}
        >
          {x.icon}
        </button>
      ))}
    </div>
  );
}
