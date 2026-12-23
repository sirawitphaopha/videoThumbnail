/* ถามชื่อแล้วบันทึกค่าเป็นชุดของฉัน (BUGS ข้อ 1069 1075) · ใช้ทั้งหัวข้อชุดตั้งต้นและหน้าต่างตั้งค่าละเอียด
   บันทึกแล้วจะเอาชุดไปใช้เลยไหม คนเรียกเป็นคนตัดสิน */
import { useState } from "react";
import Dialog from "../../components/Dialog";
import { IbCross, IbTick, IcLayers } from "../../components/icons";
import ThaiInput from "../../components/ThaiInput";
import { Phr } from "../../components/ui";
import { myPresetApi, type MyPreset, type VideoEncodeSpec } from "../../lib/api";
import { myPresets } from "../../lib/encode/shared";
import { titled } from "./marks";
import type { EncodePg } from "./useEncodePage";

type Props = {
  pg: EncodePg;
  spec: VideoEncodeSpec;
  /** ชื่อที่เติมไว้ให้ */
  name: string;
  onSaved: (p: MyPreset) => void;
  onClose: () => void;
};
export default function SaveAsk({ pg: { acts }, spec, name: first, onSaved, onClose }: Props) {
  const [name, setName] = useState(first),
    [busy, setBusy] = useState(false),
    why = name.trim() ? (busy ? "กำลังบันทึก" : null) : "ตั้งชื่อชุดก่อน";
  const go = async () => {
    if (why) return;
    setBusy(true);
    try {
      const p = await myPresetApi.save({ name: name.trim(), spec });
      await myPresets.refresh();
      onClose();
      if (p) onSaved(p);
      acts.toast({ kind: "ok", title: `บันทึกชุด ${p?.name ?? name.trim()} แล้ว` });
    } catch (e) {
      setBusy(false);
      acts.bad(e, "บันทึกชุดไม่ได้");
    }
  };
  return (
    <Dialog
      open
      onClose={() => !busy && onClose()}
      title={titled(<IcLayers size={17} />, "บันทึกเป็นชุดของฉัน")}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => !busy && onClose()}>
            <IbCross size={14} />
            ยกเลิก
          </button>
          <button
            type="button"
            className={"btn " + (why ? "btn-wait" : "btn-main")}
            aria-disabled={!!why || undefined}
            title={why ?? undefined}
            onClick={() => void go()}
            data-enc-save-go
          >
            <IbTick size={14} />
            {busy ? "กำลังบันทึก…" : "บันทึก"}
          </button>
        </>
      }
    >
      <div className="enc-dlg" data-enc-dlg="save">
        <ThaiInput
          value={name}
          onChange={setName}
          label="ชื่อชุด"
          placeholder="ชื่อชุด"
          autoFocus
          selectOnFocus
          onKeyDown={(e) => {
            if (e.key === "Enter") void go();
          }}
          inputProps={{ "data-enc-save-name": "" }}
        />
        <p className="small">
          <Phr>เก็บทุกค่าที่ตั้งอยู่ รวมกล่องไฟล์ เสียง และของที่เก็บ ยกเว้นขอบภาพที่ตัด เพราะแต่ละเรื่องขอบไม่เท่ากัน ชื่อซ้ำจะต่อท้ายด้วย (2)</Phr>
        </p>
      </div>
    </Dialog>
  );
}
