/* ถามก่อนปิดหน้าต่างดึงประวัติหลายคนตอนยังไม่บันทึก ซ้ายทิ้ง ขวากลับไปเลือกต่อกับปุ่มหลัก บอกชื่อคนที่จะเสีย
   (BUGS ข้อ 584.211 พี่กัน "แปลกๆนะ") · แยกจาก JavProfileBulk.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import Dialog from "../../components/Dialog";
import { IbBack, IbTick, IcClose } from "../../components/icons";
import type { Row } from "./profileBulkRows";

type AskProps = { picked: Row[]; onBack: () => void; onDiscard: () => void; onSave: () => void };

export default function JavBulkAskClose(p: AskProps) {
  return (
    <Dialog
      open
      onClose={p.onBack}
      title="ยังไม่ได้บันทึก"
      width={420}
      splitActions
      actions={
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={p.onDiscard} data-jav-prof-discard>
            <IcClose size={12} />
            ไม่บันทึก
          </button>
          <span style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={p.onBack} data-jav-prof-back>
              <IbBack size={13} />
              กลับไปเลือกต่อ
            </button>
            <button type="button" className="btn btn-main btn-sm" onClick={p.onSave} data-jav-prof-saveclose>
              <IbTick size={14} />
              บันทึกแล้วปิด
            </button>
          </span>
        </>
      }
    >
      <div style={{ display: "grid", gap: 8, fontSize: 13.5, textAlign: "left" }} data-jav-prof-askclose>
        <div>ติ๊กเลือกไว้ {p.picked.length} คน ยังไม่ได้บันทึก ปิดตอนนี้ข้อมูลที่ดึงมาจะหาย ต้องดึงใหม่</div>
        <div className="jpb-asklist">
          {p.picked.map((r) => (
            <span key={r.name} className="jpb-askname">
              {r.order?.trim() || r.name}
            </span>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
