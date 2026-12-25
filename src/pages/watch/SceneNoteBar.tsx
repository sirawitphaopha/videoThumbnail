/* แถบบอกผลจำฉาก ลอยเหนือแถบล่างของหน้าดูหนัง (BUGS ข้อ 1112 · แผน encode ชั้น 2.1)
   แถบกลางของโปรแกรม (Toasts.tsx) ทับภาพหนังแล้วตัวเล่นขึ้นภาพนิ่งแทนจนแถบหาย ตัวนี้ติด data-overmpv ภาพของ mpv เจาะช่องตรงแถบ หนังเล่นต่อรอบ ๆ
   สำเร็จหายเอง ชี้ค้างไว้ไม่หาย · ผิดพลาดอยู่จนกดปิด (สกิล save-status) */
import { useEffect, useRef, useState } from "react";
import { IbUndo, IcClose } from "../../components/icons";
import { IcPose } from "../../components/icons/scene";
import { Phr, StatIcon } from "../../components/ui";
import { sceneApi, type SceneWord } from "../../lib/api";
import "../../styles/scene/words.css";
import PoseMenu from "../scene/PoseMenu";
import type { SceneNote } from "./useSceneKeep";

/** มีปุ่มเลิกทำต้องอยู่นานพอให้อ่านแล้วเอื้อมไปกด */
const STAY = { undo: 6000, plain: 2500 };

export default function SceneNoteBar({ note, onClose }: { note: SceneNote; onClose: () => void }) {
  const [held, setHeld] = useState(false),
    [posing, setPosing] = useState(false),
    bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (held || posing || note.kind === "bad") return;
    const id = window.setTimeout(onClose, note.undo || note.pose ? STAY.undo : STAY.plain);
    return () => window.clearTimeout(id);
  }, [note, held, posing, onClose]);
  return (
    <div
      ref={bar}
      className={`toast wsc-note ${note.kind}`}
      role="status"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      data-ws-toast={note.kind}
      data-overmpv
    >
      <StatIcon kind={note.kind} />
      <div className="grow">
        <b>{note.text}</b>
        {note.detail && <Phr>{note.detail}</Phr>}
      </div>
      {note.pose && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title="บอกว่าฉากนี้เป็นท่าอะไร"
          aria-expanded={posing}
          onClick={() => setPosing(!posing)}
          data-ws-pose
        >
          <IcPose size={14} />
          เลือกท่า
        </button>
      )}
      {note.pose && posing && (
        <Poses from={bar} have={note.pose.have} onPick={note.pose.pick} onClose={() => setPosing(false)} />
      )}
      {note.undo && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={note.undo} data-ws-undo>
          <IbUndo />
          เลิกทำ
        </button>
      )}
      {note.kind === "bad" && (
        <button type="button" className="x" aria-label="ปิดแถบนี้" title="ปิดแถบนี้" onClick={onClose}>
          <IcClose />
        </button>
      )}
    </div>
  );
}

type PosesProps = Pick<Parameters<typeof PoseMenu>[0], "from" | "have" | "onPick" | "onClose">;
/** เมนูท่าตัวเดียวกับหน้าฉาก กางขึ้นเหนือแถบ · ถามจำนวนที่ใช้บ่อยตอนกาง */
function Poses(p: PosesProps) {
  const [used, setUsed] = useState<SceneWord[]>([]);
  useEffect(() => {
    let live = true;
    // ถามไม่ได้แค่ไม่เรียงตามที่ใช้บ่อย เลือกท่าได้ตามปกติ
    sceneApi.tags(true).then(
      (w) => live && setUsed(w.poses),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);
  return <PoseMenu {...p} used={used} />;
}
