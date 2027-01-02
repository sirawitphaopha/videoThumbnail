/* แถบสรุป คำถามก่อนลบ และหน้าต่างถามก่อนแทนที่ ของหน้า OCR (แยกจาก OcrPage.tsx BUGS ข้อ 1194) */
import type { OcrPagePg } from "./useOcrPage";
import { CardIcon, Phr, Seg, Switch } from "../../components/ui";
import InfoTip from "../../components/InfoTip";
import { FLAG_TIP, FORCED_TIP } from "./tips";
import { IbNext, IbTable, IcClose } from "../../components/icons";
import Dialog from "../../components/Dialog";
import { getSubEdit } from "../../lib/subEdit";

/** แถบสรุปผลอ่านกับแบบตรวจทาน */
export function OcrSum({ pg }: { pg: OcrPagePg }) {
  const { done, blank, flagged, sum, total, view, forcedCount, forcedOnly, setForcedOnly, only, setOnly, setView } = pg;
  return (
    <>
      {(done > 0 || blank) && (
        <div className="ocr-sum" data-ocr-sum>
          <CardIcon kind={blank ? "info" : flagged ? "warn" : "ok"} />
          <Phr>
            {blank
              ? "ซับภาพใหม่ยังไม่มีภาพ ยังไม่มีจุดที่ต้องตรวจ"
              : (sum ??
                `อ่านแล้ว ${done.toLocaleString("en-US")} จาก ${total.toLocaleString("en-US")} ภาพ มี ${flagged.toLocaleString("en-US")} ภาพที่ควรตรวจ`)}
          </Phr>
          <InfoTip title="จุดที่ต้องตรวจ" tip={FLAG_TIP} />
          <span style={{ flex: 1 }} />
          {view === "table" && forcedCount > 0 && (
            <label className="ocr-only" data-ocr-forced>
              <Switch on={forcedOnly} onChange={setForcedOnly} label="แสดงเฉพาะซับบังคับ" />
              <span>{`เฉพาะซับบังคับ ${forcedCount}`}</span>
              <InfoTip title="ซับบังคับ" tip={FORCED_TIP} />
            </label>
          )}
          {view === "table" && (
            <label className="ocr-only">
              <Switch on={only} onChange={setOnly} label="แสดงเฉพาะจุดที่ต้องตรวจ" />
              <span>เฉพาะจุดที่ต้องตรวจ</span>
            </label>
          )}
          <Seg
            small
            label="แบบตรวจทาน"
            value={view}
            onChange={setView}
            options={[
              {
                value: "table",
                label: (
                  <>
                    <IbTable size={14} />
                    ตาราง
                  </>
                ),
              },
              {
                value: "one",
                label: (
                  <>
                    <IbNext size={14} />
                    ทีละจุด
                  </>
                ),
              },
            ]}
          />
        </div>
      )}
    </>
  );
}

/** ภาพที่ถอดจากไฟล์ไม่ได้ กับตัวช่วยที่ใช้ไม่ได้ระหว่างอ่าน */
export function OcrBrokenSay({ pg }: { pg: OcrPagePg }) {
  const { broken, job, rows } = pg;
  const lost = rows.length ? job.broken : 0;
  const cut = rows.length > 0 && job.cut;
  if (!lost && !cut && !broken.length) return null;
  return (
    <div className="stat warn" data-ocr-broken>
      <CardIcon kind="warn" />
      <div>
        <b>มีส่วนที่อ่านไม่ได้</b>
        {lost > 0 && (
          <Phr>{`ไฟล์ซับเสีย ${lost.toLocaleString("en-US")} ภาพ ถอดออกมาไม่ได้ ภาพเหล่านี้ไม่อยู่ในรายการข้างล่าง`}</Phr>
        )}
        {cut && <Phr>ไฟล์ซับขาดท้าย หลังภาพสุดท้ายในรายการอาจยังมีซับอีก ควรหาไฟล์ที่ครบมาใช้แทน</Phr>}
        {broken.map((b) => (
          <Phr key={b.name}>{`${b.name} ใช้ไม่ได้ ${b.n.toLocaleString("en-US")} ภาพ ${b.why}`}</Phr>
        ))}
      </div>
    </div>
  );
}

/** คำถามก่อนลบบรรทัด */
export function OcrDelAsk({ pg }: { pg: OcrPagePg }) {
  const { delAsk, picked, rows, doDelete, setDelAsk } = pg;
  return (
    <>
      {delAsk && (
        <div className="ocr-delask" data-ocr-del-ask>
          <Phr>
            {picked.length > 1
              ? `ลบ ${picked.length} บรรทัดที่เลือกออกจากรายการ ภาพเหล่านี้จะไม่ถูกส่งออก`
              : `ลบภาพที่ ${rows[picked[0]]?.item.n ?? ""} ออกจากรายการ ภาพนี้จะไม่ถูกส่งออก`}
          </Phr>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => void doDelete()} data-ocr-del-ok>
            ลบ
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDelAsk(false)}>
            ยกเลิก
          </button>
        </div>
      )}
    </>
  );
}

/** หน้าแก้ซับมีของค้างอยู่ ถามก่อนแทนที่ */
export function OcrEditAsk({ pg }: { pg: OcrPagePg }) {
  const { editAsk, setEditAsk, track, onEdit, toEditor } = pg;
  return (
    <Dialog
      open={editAsk}
      onClose={() => setEditAsk(false)}
      kind="work"
      title="หน้าแก้ซับมีซับที่แก้ไว้ยังไม่บันทึก"
      width={560}
      actions={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => setEditAsk(false)}>
            <IcClose size={15} />
            ยกเลิก
          </button>
          <span style={{ flex: 1 }} />
          {getSubEdit().meta?.key === track.key && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setEditAsk(false);
                onEdit?.();
              }}
              data-ocr-edit-old
            >
              ไปหน้าแก้ซับเดิม
            </button>
          )}
          <button type="button" className="btn btn-main" onClick={() => void toEditor(true)} data-ocr-edit-replace>
            แทนที่ด้วยผล OCR
          </button>
        </>
      }
    >
      <div className="small">
        <Phr>{`${getSubEdit().meta?.name ?? "ซับ"} ยังไม่ได้บันทึกเป็นไฟล์ ส่งผล OCR ไปแทนแล้วที่แก้ไว้ในหน้าแก้ซับจะหาย`}</Phr>
      </div>
    </Dialog>
  );
}
