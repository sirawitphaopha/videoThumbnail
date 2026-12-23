/* แถวซูมใต้เส้น เรียงแบบแถบซูมของหัวกราฟ (BUGS ข้อ 1112) · ท้ายแถวเป็นผลการบันทึกกับปุ่มเลิกทำ */
import { useEffect, useState } from "react";
import { IbRange, IbTick, IbUndo, IbZoomIn, IbZoomOut } from "../../components/icons";
import { IcSingle, IcSnap, IcWhole } from "../../components/icons/scene";
import InfoTip from "../../components/InfoTip";
import { keyLabel } from "../../lib/keymap";
import { useSteps } from "../../lib/scene/history";
import { NEAREST } from "../../lib/scene/strip";
import { tip } from "../../lib/tips";
import { has } from "./sceneCalc";
import type { ScenePg } from "./useScenePage";
import { useViewNow } from "./useView";

const NOTE_MS = 2_200;

export default function ZoomRow({ pg }: { pg: ScenePg }) {
  const { view, stage, range, ready, count } = pg,
    now = useViewNow(view),
    span = now.b - now.a,
    // ซูมด้วยปุ่ม เส้นตำแหน่งอยู่ที่เดิม · เส้นอยู่นอกจอ ซูมจากกลางจอ
    at = has(now, stage.frame) ? stage.frame + 0.5 : (now.a + now.b) / 2,
    wait = ready ? null : pg.gone ? "หาไฟล์หนังไม่เจอ" : "กำลังเตรียมเส้นเวลา รอสักครู่",
    noScene = wait ?? (range ? null : "ยังไม่ได้เลือกฉาก"),
    far = wait ?? (span >= count ? "เห็นทั้งเรื่องแล้ว" : null),
    near = wait ?? (span <= NEAREST ? "ซูมใกล้สุดแล้ว" : null);
  const fits = [
    { id: "all", label: "ทั้งเรื่อง", icon: <IcWhole />, why: wait, run: view.all },
    { id: "scene", label: "ฉากนี้", icon: <IbRange />, why: noScene, run: () => range && view.fit(range) },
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
      <InfoTip title="เส้นเวลาของหน้าฉาก" tip={tip("scene.LINES")} />
      <span className="sp-fill" />
      <Saved pg={pg} />
      <UndoBtn pg={pg} />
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
