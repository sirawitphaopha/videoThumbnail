/* ปุ่มล่างของหน้าต่างดึงประวัติหลายคน ปิดซ้ายสุด ขวาเรียงตามขั้น ดึงแล้วบันทึก
   แยกจาก JavProfileBulk.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { IbStop, IbTick, IcClose, IcExternal } from "../../components/icons";

type ActionProps = {
  running: boolean;
  saving: boolean;
  /** ไม่เหลือคนที่ต้องดึง */
  done: boolean;
  /** ดึงไปแล้วบางคน ปุ่มเริ่มเปลี่ยนเป็น ดึงต่อ */
  started: boolean;
  /** ติ๊กไว้ให้ดึงกี่คน */
  goCount: number;
  /** ติ๊กไว้ให้บันทึกกี่คน */
  picked: number;
  onClose: () => void;
  onStop: () => void;
  onRun: () => void;
  onSave: () => void;
};

export default function JavBulkActions(p: ActionProps) {
  return (
    <>
      {/* ปิดซ้ายสุดแยกจากปุ่มงาน ขวาเรียงตามขั้น ดึงก่อนแล้วบันทึก ปุ่มหลักขวาสุด (BUGS ข้อ 584.196 พี่กัน "เรียงใหม่ อัไรอยู่ตรงไหน") */}
      <button type="button" className="btn btn-ghost btn-sm" onClick={p.onClose} data-jav-prof-close>
        <IcClose size={12} />
        ปิด
      </button>
      <span style={{ display: "flex", gap: 8 }}>
        {p.running ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={p.onStop} data-jav-prof-stop>
            <IbStop size={13} />
            หยุด
          </button>
        ) : p.done ? (
          <button
            type="button"
            className="btn btn-wait btn-sm"
            aria-disabled
            title="ดึงครบทุกคนแล้ว คนที่เจอหลายคนหรือไม่เจอ ดึงเองที่แผงของคนนั้น"
            data-jav-prof-run
            data-done
          >
            <IbTick size={13} />
            ดึงครบแล้ว
          </button>
        ) : (
          <button
            type="button"
            className={"btn btn-sm " + (p.goCount ? "btn-ghost" : "btn-wait")}
            aria-disabled={!p.goCount || undefined}
            title={p.goCount ? undefined : "ยังไม่ได้ติ๊กคนที่จะดึง"}
            onClick={() => {
              if (p.goCount) p.onRun();
            }}
            data-jav-prof-run
          >
            <IcExternal size={13} />
            {p.started ? "ดึงต่อ" : "เริ่มดึง"} {p.goCount} คน
          </button>
        )}
        <button
          type="button"
          className={"btn btn-sm " + (p.saving || !p.picked ? "btn-wait" : "btn-main")}
          aria-disabled={p.saving || !p.picked || undefined}
          title={!p.picked ? "ยังไม่ได้ติ๊กคนที่จะบันทึก" : undefined}
          onClick={() => {
            if (!p.saving && p.picked) p.onSave();
          }}
          data-jav-prof-save
        >
          <IbTick size={14} />
          บันทึก {p.picked} คน
        </button>
      </span>
    </>
  );
}
