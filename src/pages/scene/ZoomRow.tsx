/* แถวซูมใต้เส้น เรียงแบบแถบซูมของหัวกราฟ (BUGS ข้อ 1112) · ท้ายแถวเป็นผลการบันทึกกับปุ่มเลิกทำ */
import { useEffect, useState, type ReactNode } from "react";
import { IbRange, IbTick, IbUndo, IbZoomIn, IbZoomOut } from "../../components/icons";
import { IcMouse, IcSingle, IcSnap, IcWhole } from "../../components/icons/scene";
import InfoTip from "../../components/InfoTip";
import { keyLabel } from "../../lib/keymap";
import { useSteps } from "../../lib/scene/history";
import { NEAREST } from "../../lib/scene/strip";
import { tip } from "../../lib/tips";
import type { LinePg } from "./linePg";
import { has } from "./sceneCalc";
import type { ScenePg } from "./useScenePage";
import { useViewNow } from "./useView";

const NOTE_MS = 2_200;

export default function ZoomRow({ pg }: { pg: ScenePg }) {
  const { range, view } = pg;
  return (
    <ZoomLine
      pg={pg}
      near={{ label: "ฉากนี้", why: range ? null : "ยังไม่ได้เลือกฉาก", run: () => range && view.fit(range) }}
      about={<InfoTip title="เส้นเวลาของหน้าฉาก" tip={tip("scene.LINES")} />}
    >
      <Saved pg={pg} />
      <UndoBtn pg={pg} />
    </ZoomLine>
  );
}

type LineProps = {
  pg: LinePg;
  /** ปุ่มซูมให้พอดีช่วงที่สนใจ · why เหตุผลที่ยังกดไม่ได้ */
  near: { label: string; why: string | null; run: () => void };
  about: ReactNode;
  /** ท้ายแถว */
  children?: ReactNode;
};
/** ส่วนที่ใช้ทั้งหน้าฉากและหน้าติดแท็ก */
export function ZoomLine({ pg, near: fit, about, children }: LineProps) {
  const { view, stage, ready, count } = pg,
    now = useViewNow(view),
    span = now.b - now.a,
    // ซูมด้วยปุ่ม เส้นตำแหน่งอยู่ที่เดิม · เส้นอยู่นอกจอ ซูมจากกลางจอ
    at = has(now, stage.frame) ? stage.frame + 0.5 : (now.a + now.b) / 2,
    wait = ready ? null : pg.gone ? "หาไฟล์หนังไม่เจอ" : "กำลังเตรียมเส้นเวลา รอสักครู่",
    far = wait ?? (span >= count ? "เห็นทั้งเรื่องแล้ว" : null),
    near = wait ?? (span <= NEAREST ? "ซูมใกล้สุดแล้ว" : null);
  const fits = [
    { id: "all", label: "ทั้งเรื่อง", icon: <IcWhole />, why: wait, run: view.all },
    { id: "scene", label: fit.label, icon: <IbRange />, why: wait ?? fit.why, run: fit.run },
    { id: "frame", label: "ทีละเฟรม", icon: <IcSingle />, why: wait, run: () => view.single(stage.frame) },
  ];
  return (
    <div className="sp-zoom">
      <span className="small">ซูม</span>
      <button
        type="button"
        className={"icon-btn" + (far ? " off" : "")}
        aria-disabled={!!far || undefined}
        aria-label="ซูมออก"
        title={far ?? "ซูมออก หมุนล้อเมาส์ลงบนเส้นก็ได้"}
        onClick={() => !far && view.zoom(at, 1.6)}
      >
        <IbZoomOut size={16} />
      </button>
      <input
        type="range"
        min={0}
        max={100}
        step={0.5}
        value={ready ? view.slide() : 0}
        disabled={!ready}
        aria-label="ซูมเส้นเวลา"
        onChange={(e) => view.slideTo(Number(e.target.value), stage.frame)}
        data-sp-zoom
      />
      <button
        type="button"
        className={"icon-btn" + (near ? " off" : "")}
        aria-disabled={!!near || undefined}
        aria-label="ซูมเข้า"
        title={near ?? "ซูมเข้า หมุนล้อเมาส์ขึ้นบนเส้นก็ได้"}
        onClick={() => !near && view.zoom(at, 1 / 1.6)}
      >
        <IbZoomIn size={16} />
      </button>
      {fits.map((f) => (
        <button
          key={f.id}
          type="button"
          className={"btn btn-sm " + (f.why ? "btn-ghost sp-off" : "btn-ghost")}
          aria-disabled={!!f.why || undefined}
          title={f.why ?? undefined}
          onClick={() => !f.why && f.run()}
          data-sp-fit={f.id}
        >
          {f.icon}
          {f.label}
        </button>
      ))}
      {about}
      <span className="sp-wheel" data-sp-wheel>
        <IcMouse size={14} />
        <span className="long">หมุนล้อเพื่อซูม</span> คลิกขวาค้างแล้วลากเพื่อเลื่อน
      </span>
      <span className="sp-fill" />
      {children}
    </div>
  );
}

/** ผลการบันทึกล่าสุด ขึ้นแล้วหายเอง ไม่มีอะไรค้างเป็นคำบอกเรื่องดูด */
function Saved({ pg }: { pg: ScenePg }) {
  const { note, saving } = pg.set,
    [seen, setSeen] = useState(0);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setSeen(note.at), NOTE_MS);
    return () => clearTimeout(id);
  }, [note]);
  if (saving)
    return (
      <span className="sp-saved" data-sp-saved="busy">
        <span className="spinner" />
        กำลังบันทึก
      </span>
    );
  if (note && note.at !== seen)
    return (
      <span className="sp-saved ok" key={note.at} role="status" data-sp-saved="ok">
        <IbTick size={14} />
        {note.text}
      </span>
    );
  if (!pg.ready) return null;
  return (
    <span className="sp-hint">
      <IcSnap size={14} />
      ปลายฉากดูดเข้าจุดเปลี่ยนฉากให้ กด Alt ค้างไว้ถ้าไม่ต้องการ
    </span>
  );
}

function UndoBtn({ pg }: { pg: ScenePg }) {
  const last = useSteps().at(-1);
  return (
    <button
      type="button"
      className={"btn btn-sm " + (last ? "btn-ghost" : "btn-ghost sp-off")}
      aria-disabled={!last || undefined}
      title={last ? `เลิกทำ${last.label} (${keyLabel("scene.undo")})` : "ยังไม่มีอะไรให้เลิกทำ"}
      onClick={() => last && void pg.set.undo()}
      data-sp-undo
    >
      <IbUndo />
      เลิกทำ
    </button>
  );
}
