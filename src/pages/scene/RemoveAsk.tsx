/* ถามก่อนลบฉากที่ตัดเป็นไฟล์แล้ว (BUGS ข้อ 1112 · รายงานข้อ 14.17.5) · ไฟล์ที่ตัดอยู่ต่อเว้นแต่ติ๊กเอง หนังต้นฉบับไม่ถูกแตะทุกทาง */
import { useState } from "react";
import Dialog from "../../components/Dialog";
import { IbTrash, IbUndo } from "../../components/icons";
import type { SavedScene } from "../../lib/api";
import { fmtSize } from "../../lib/format";
import { clock1 } from "../../lib/scene/scale";
import "../../styles/encode.css";
import "../../styles/scene/join.css";
import { titled } from "../encode/marks";
import { nameOf } from "./sceneCalc";

type AskProps = { s: SavedScene; onClose: () => void; onGo: (trash: boolean) => void };
export default function RemoveAsk({ s, onClose, onGo }: AskProps) {
  const [trash, setTrash] = useState(false),
    files = s.files ?? [],
    bytes = files.reduce((n, f) => n + f.bytes, 0),
    names = files.map((f) => f.path).join("\n");
  return (
    <Dialog
      open
      confirm
      splitActions
      onClose={onClose}
      title={titled(<IbTrash size={17} />, "ลบฉากนี้ออกจากรายการ")}
      actions={
        <>
          <button type="button" className="btn btn-danger" onClick={() => onGo(trash)} data-sp-remove-go>
            <IbTrash size={15} />
            ลบฉาก
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose} data-sp-remove-stay>
            <IbUndo size={14} />
            ไม่ลบ
          </button>
        </>
      }
    >
      <div className="enc-dlg" data-enc-dlg="scene-remove">
        <p>
          <b>{nameOf(s, clock1(s.from * 1000))}</b> ตัดเป็นไฟล์ไว้แล้ว {files.length} ไฟล์
        </p>
        <button
          type="button"
          role="checkbox"
          aria-checked={trash}
          className={"sj-tick" + (trash ? " on" : "")}
          title={names}
          onClick={() => setTrash(!trash)}
          data-sc-trash
        >
          <i aria-hidden="true">{trash && "✓"}</i>
          <span>
            ส่งไฟล์ที่ตัดไว้ลงถังขยะด้วย
            <small>
              {files.length} ไฟล์ {fmtSize(bytes)} กู้คืนได้จากถังขยะของ Windows
            </small>
          </span>
        </button>
        <p>หนังต้นฉบับไม่ถูกแตะ</p>
      </div>
    </Dialog>
  );
}
