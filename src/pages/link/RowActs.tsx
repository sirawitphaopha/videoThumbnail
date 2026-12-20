/* ปุ่มท้ายแถวจับคู่ปก ครอป เปลี่ยนรูป ยืนยัน ข้าม ย้อน เอาปกออก · แยกจาก RowView.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 840.1) เนื้อโค้ดเดิม */
import { IbBack, IbCrop, IbTick, IcPoster } from "../../components/icons";
import { rowGuard, rowPicks, type RowProps } from "./rowShared";

export default function RowActs(p: RowProps) {
  const { r } = p;
  const { has, saved } = rowPicks(r);
  const { g, dis, ghost } = rowGuard(p);
  return (
    <div className="lacts">
      {saved ? (
        <>
          <span />
          <span className="pill p-ok">บันทึกแล้ว</span>
          <button type="button" className={ghost} {...dis} data-link-unsave onClick={g(p.onUnsave)}>
            เอาปกออก
          </button>
        </>
      ) : (
        <>
          {has ? (
            <button type="button" className={ghost} {...dis} data-link-crop onClick={g(p.onCrop)}>
              <IbCrop size={15} />
              ครอป
            </button>
          ) : (
            <span />
          )}
          <button type="button" className={ghost} {...dis} data-link-change onClick={g(p.onChange)}>
            <IcPoster size={15} />
            {has ? "เปลี่ยนรูป" : "เลือกรูป"}
          </button>
          {has ? (
            <button
              type="button"
              className={"btn btn-sm " + (p.busy || p.cropping ? "btn-wait" : "btn-ok")}
              aria-disabled={p.busy || p.cropping || undefined}
              title={p.cropping ? "กำลังจำค่าครอป รอให้เสร็จก่อน" : undefined}
              data-link-confirm
              onClick={() => {
                if (!p.busy && !p.cropping) p.onConfirm();
              }}
            >
              <IbTick size={15} />
              ยืนยัน
            </button>
          ) : r.status === "unsure" ? (
            <button type="button" className={ghost} {...dis} data-link-skip onClick={g(p.onSkip)}>
              ข้ามเรื่อง
            </button>
          ) : (
            <span />
          )}
          {!!r.prev && (
            <button type="button" className={ghost} {...dis} data-link-undo onClick={g(p.onUndo)}>
              <IbBack size={15} />
              ย้อน
            </button>
          )}
          {r.via === "shelf" && (
            <button
              type="button"
              className={ghost}
              aria-disabled={p.busy || undefined}
              data-link-skip
              title={p.busy ? dis.title : "ปกบนชั้นวางคงเดิม ไม่มีอะไรถูกเขียน"}
              onClick={g(p.onSkip)}
            >
              เลิกแก้
            </button>
          )}
        </>
      )}
    </div>
  );
}
