/* ข้อความบอกผลของหน้าดูหนัง อยู่ในแถวปุ่มข้างปุ่มฉาก ไม่ลอยทับภาพหนัง (BUGS ข้อ 1112 1441.3 1459)
   สำเร็จหายเอง ชี้ค้างไว้ไม่หาย · ผิดพลาดกับเตือนอยู่จนกดปิด (สกิล save-status) · ขึ้นทีละอย่าง ทับข้อความช่วงที่เลือกอยู่จนหาย
   สำเร็จบอกสั้น ๆ รายละเอียดอยู่ตอนชี้ (ข้อ 1468) */
import { useEffect, useState } from "react";
import { IbUndo, IcClose } from "../../components/icons";
import { StatIcon } from "../../components/ui";
import type { SceneNote } from "./useSceneKeep";

const stays = (n: SceneNote) => n.kind === "bad" || n.kind === "warn";
/** มีปุ่มเลิกทำต้องอยู่นานพอให้อ่านแล้วเอื้อมไปกด */
const STAY = { undo: 6000, plain: 2500 };

export default function SceneNoteBar({ note, onClose }: { note: SceneNote; onClose: () => void }) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held || stays(note)) return;
    const id = window.setTimeout(onClose, note.undo ? STAY.undo : STAY.plain);
    return () => window.clearTimeout(id);
  }, [note, held, onClose]);
  return (
    <div
      className={`wnote ${note.kind}`}
      role={note.kind === "bad" ? "alert" : "status"}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      data-ws-toast={note.kind}
    >
      <StatIcon kind={note.kind} />
      <span className="wnote-t" title={[note.text, note.detail].filter(Boolean).join("\n")}>
        <b>{note.text}</b>
        {stays(note) && note.detail && <small> {note.detail}</small>}
      </span>
      {note.undo && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={note.undo}
          aria-label="เลิกทำ"
          title="เลิกทำ"
          data-ws-undo
        >
          <IbUndo />
          <span className="wnote-w">เลิกทำ</span>
        </button>
      )}
      {stays(note) && (
        <button type="button" className="x" aria-label="ปิดข้อความนี้" title="ปิดข้อความนี้" onClick={onClose}>
          <IcClose />
        </button>
      )}
    </div>
  );
}
