/* หน้าต่างไฟล์ที่จัดบรรทัดแล้ว ไว้ดูเล่น (BUGS ข้อ 697) · แท็บ Rust หน้าจอ สคริปต์ (ข้อ 726.1 1060.1)
   ปุ่ม ⓘ ข้างแท็บอธิบายฝั่งที่เปิดอยู่ · สลับแท็บแล้วตัวกรองเริ่มใหม่ เพราะโฟลเดอร์คนละชุด */
import { useState } from "react";
import Dialog from "../../../components/Dialog";
import InfoTip from "../../../components/InfoTip";
import { Seg } from "../../../components/ui";
import { IcClose } from "../../../components/icons";
import FmtBoard from "./FmtBoard";
import { FMT_SIDES, type SideId } from "./fmtData";
import { fmt } from "./lineCalc";

const TABS = Object.values(FMT_SIDES).map((s) => ({ value: s.id, label: `${s.name} (${fmt(s.done)})` }));

export default function FmtDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [id, setId] = useState<SideId>("rust");
  const side = FMT_SIDES[id];
  const close = (
    <button type="button" className="btn btn-ghost" onClick={onClose}>
      <IcClose size={14} />
      ปิด
    </button>
  );
  return (
    <Dialog
      open={open}
      onClose={onClose}
      kind="menu"
      width={960}
      height="min(920px, calc(100vh - 48px))"
      title="ไฟล์ที่จัดบรรทัดแล้ว"
      actions={close}
    >
      <div className="fmb" data-fmt-board={id}>
        <div className="fmb-tabs">
          <Seg label="ภาษาของโค้ด" value={id} onChange={setId} options={TABS} />
          <InfoTip key={id} title={side.tipTitle} tip={side.tip} />
        </div>
        <FmtBoard key={id} side={side} />
      </div>
    </Dialog>
  );
}
