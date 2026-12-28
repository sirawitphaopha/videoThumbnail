/* หน้าต่างทำภาพเคลื่อนไหว GIF WebP AVIF จากช่วงของหนัง (BUGS ข้อ 1113 · แผน encode ชั้น 2.3 · รายงานข้อ 14.17.1 14.17.6)
   ซ้ายเล่นไฟล์ที่ได้จริงกับตัวเลขของไฟล์ ขวาค่าทั้งหมด · ไม่แตะไฟล์หนัง · เปิดจากหน้าไหนก็ได้ผ่าน AnimWindow.tsx */
import { startTransition, useEffect, useState } from "react";
import Dialog from "../../../components/Dialog";
import { IbCross, IbSave, IcGallery } from "../../../components/icons";
import ThaiInput from "../../../components/ThaiInput";
import { Keep } from "../../../components/ui";
import { KIND_NAME, KINDS } from "../../../lib/scene/animSpec";
import "../../../styles/encode.css";
import "../../../styles/scene/anim.css";
import AnimFacts from "./AnimFacts";
import AnimSide from "./AnimSide";
import AnimState from "./AnimState";
import AnimView from "./AnimView";
import { useAnim, type AnimReq } from "./useAnim";

export type AnimProps = {
  req: AnimReq;
  onClose: () => void;
  /** ไปหน้าคลังภาพ ภาพที่จะไปหาตั้งไว้ให้แล้ว */
  onGallery?: () => void;
};
const BUSY = "กำลังทำไฟล์อยู่ กดหยุดก่อน";

export default function AnimDialog({ req, onClose, onGallery }: AnimProps) {
  const pg = useAnim(req),
    { kind, making, blocked } = pg,
    busy = making.making,
    saveText = (k: string) => `บันทึก ${k}`,
    [ready, setReady] = useState(false);
  useEffect(() => {
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => startTransition(() => setReady(true)));
    });
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <Dialog
      open
      // Esc ระหว่างทำไฟล์คือหยุด กดอีกครั้งจึงปิด
      onClose={busy ? making.stop : onClose}
      width={1720}
      height="min(calc(100vh - 48px), 1348px)"
      title={
        <span className="enc-dlgt pic-title">
          <IcGallery size={17} />
          ทำภาพเคลื่อนไหว
          <b data-elip title={req.path}>
            {req.scene ? `${req.title} ${req.scene}` : req.title}
          </b>
        </span>
      }
      actions={
        <>
          <label className="an-name">
            ชื่อไฟล์
            <ThaiInput
              value={pg.name}
              onChange={pg.setName}
              label="ชื่อไฟล์"
              placeholder="ตั้งชื่อไฟล์"
              fontSize={13.5}
              disabled={busy}
              suffix={<Keep all={KINDS.map((k) => `.${k}`)}>.{kind}</Keep>}
              inputProps={{ "data-an-name": true }}
            />
          </label>
          <span className="an-gap" />
          <button
            type="button"
            className={"btn btn-ghost" + (busy ? " an-off" : "")}
            aria-disabled={busy || undefined}
            title={busy ? BUSY : undefined}
            onClick={() => {
              if (!busy) onClose();
            }}
            data-an-cancel
          >
            <IbCross size={14} />
            ปิด
          </button>
          <button
            type="button"
            className={"btn " + (blocked || busy ? "btn-wait" : "btn-main")}
            aria-disabled={!!blocked || busy || undefined}
            title={busy ? "กำลังทำไฟล์อยู่" : (blocked ?? undefined)}
            onClick={() => {
              if (!busy) pg.save();
            }}
            data-an-save
          >
            <Keep
              all={[...KINDS.map((k) => saveText(KIND_NAME[k])), "กำลังบันทึก"]}
              icon={busy ? <span className="spinner" aria-hidden="true" /> : <IbSave size={15} />}
            >
              {busy ? "กำลังบันทึก" : saveText(KIND_NAME[kind])}
            </Keep>
          </button>
        </>
      }
    >
      <div className="enc-dlg pic an" data-anim data-kind={kind}>
        <div className="pic-body an-body">
          <div className="pic-left">
            <AnimView pg={pg} />
            <AnimFacts pg={pg} />
            <AnimState pg={pg} onGallery={onGallery} />
          </div>
          {/* ช่องค่ามีเยอะ วาดหลังหน้าต่างขึ้นแล้ว กดปุ่มแล้วจึงไม่ค้าง (BUGS ข้อ 1358) */}
          {ready ? <AnimSide pg={pg} /> : <aside className="pic-side an-side" />}
        </div>
      </div>
    </Dialog>
  );
}
