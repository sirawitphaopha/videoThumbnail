/* หน้าต่างเลือกช่องก่อนบันทึก กับหน้าต่างยืนยันเขียนทับ ของข้อมูลที่อ่านจากเว็บ (แยกจาก JavWebDialog.tsx BUGS ข้อ 856) */
import { useEffect, useRef } from "react";
import Dialog from "../../components/Dialog";
import { IbSave, IbUncheck, IcClose } from "../../components/icons";
import { GRAB_LABEL, STATE_TEXT, fieldState, overFieldsOf, type WebPreview } from "./javWebFields";
import type { JavWebCtx } from "./useJavWeb";

export default function JavWebPreview({ w }: { w: JavWebCtx }) {
  const { p, preview, r18Note, askOver, setAskOver, cancelPreview, savePreview, doSavePreview } = w;
  if (!preview) return null;
  const overFields = overFieldsOf(preview);
  return (
    <>
      <Dialog
        open
        onClose={cancelPreview}
        kind="work"
        width={960}
        title={p.castOnly ? "ตรวจชื่อนักแสดงที่อ่านจากเว็บ" : "ตรวจข้อมูลที่อ่านจากเว็บ"}
        said={w.said}
        actions={
          <>
            <button
              type="button"
              className={"btn " + (preview.on.length === 0 ? "btn-wait" : "btn-main")}
              aria-disabled={preview.on.length === 0 || undefined}
              title={preview.on.length === 0 ? "ยังไม่ได้เลือกช่องไหน" : "บันทึกช่องที่เลือก ช่องที่ไม่ได้เลือกจะคงค่าเดิม"}
              onClick={() => {
                if (preview.on.length) void savePreview();
              }}
              data-jav-web-prev-ok
            >
              <IbSave size={14} />
              บันทึก ({preview.on.length} ช่อง)
            </button>
            <button type="button" className="btn btn-ghost" onClick={cancelPreview} data-jav-web-prev-cancel>
              <IcClose size={14} />
              ไม่บันทึก
            </button>
          </>
        }
      >
        <div className="small" style={{ color: "var(--txt2)", textAlign: "left" }}>
          {p.castOnly
            ? "แสดงชื่อนักแสดงที่อ่านได้จาก R18 และหน้าเว็บ ช่องที่ไม่ได้เลือกจะคงค่าเดิม"
            : "แสดงข้อมูลทุกช่องที่อ่านได้จากหน้าเว็บและเทียบกับข้อมูลเดิม ช่องที่ไม่ได้เลือกจะคงค่าเดิม"}
        </div>
        {r18Note && (
          <div
            className="small"
            style={{
              color: r18Note.startsWith("ดึงชื่อจาก R18 ไม่ได้") ? "var(--warn-ink)" : "var(--txt2)",
              textAlign: "left",
            }}
            data-jav-web-r18note
          >
            {r18Note}
          </div>
        )}
        <div
          className={"jprof-warn" + (overFields.length === 0 ? " none" : "")}
          data-jav-web-prev-warn
          title={
            overFields.length > 0 ? "ช่องที่ต่างจากข้อมูลเดิม: " + overFields.map((f) => GRAB_LABEL[f]).join(", ") : undefined
          }
        >
          {overFields.length > 0
            ? `มี ${overFields.length} ช่องที่ข้อมูลจากเว็บต่างจากข้อมูลเดิม ถ้าบันทึกจะเขียนทับข้อมูลเดิม`
            : preview.on.length === 0
              ? "ยังไม่ได้เลือกช่องที่จะบันทึก"
              : "ช่องที่เลือกอยู่ไม่มีข้อมูลต่างจากเดิม จึงไม่มีการเขียนทับ"}
        </div>
        <FieldList w={w} pv={preview} />
      </Dialog>

      {askOver && (
        <Dialog
          open
          onClose={() => setAskOver(false)}
          kind="work"
          confirm
          width={420}
          splitActions
          title="ยืนยันเขียนทับข้อมูลเดิมไหม"
          actions={
            <>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => void doSavePreview()}
                data-jav-web-overwrite-ok
              >
                <IbSave size={13} />
                ยืนยันเขียนทับ
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskOver(false)}>
                <IcClose size={12} />
                ย้อนกลับ
              </button>
            </>
          }
        >
          <div style={{ fontSize: 13.5, textAlign: "left" }}>
            มี {overFields.length} ช่องที่ข้อมูลจากเว็บต่างจากข้อมูลเดิม: {overFields.map((f) => GRAB_LABEL[f]).join(", ")}{" "}
            ถ้ากดบันทึกจะเขียนทับข้อมูลเดิม ช่องที่ไม่ได้เลือกจะคงค่าเดิม
          </div>
        </Dialog>
      )}
    </>
  );
}

/** แถวละช่อง ติ๊กเลือกได้ บอกว่าใหม่ ตรง หรือต่างจากเดิม */
function FieldList({ w, pv: preview }: { w: JavWebCtx; pv: WebPreview }) {
  const { setPreview } = w;
  const allRef = useRef<HTMLInputElement>(null);
  const allOn = preview.on.length === preview.fields.length;
  const someOn = preview.on.length > 0 && !allOn;
  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = someOn;
  }, [someOn]);
  const oldSelected = preview.on.filter((f) => fieldState(preview.got, preview.old, f).was !== "").length;
  return (
    <div className="jprof-list" data-jav-web-prev>
      <div className="jprof-row jprof-pickhead" data-jav-web-prev-head>
        <label className="jprof-pickall">
          <input
            ref={allRef}
            type="checkbox"
            checked={allOn}
            onChange={() => setPreview((cur) => (cur ? { ...cur, on: allOn ? [] : cur.fields } : cur))}
            data-jav-web-prev-all
          />
          เลือกทั้งหมด
        </label>
        <span className="small" style={{ color: "var(--txt3)" }}>
          เลือกแล้ว {preview.on.length}/{preview.fields.length}
        </span>
        <button
          type="button"
          style={{ marginLeft: "auto" }}
          className={"btn btn-sm " + (oldSelected === 0 ? "btn-wait" : "btn-ghost")}
          aria-disabled={oldSelected === 0 || undefined}
          title={
            oldSelected === 0 ? "ไม่มีช่องที่มีข้อมูลเดิมถูกเลือกอยู่" : "ยกเลิกการเลือกช่องที่มีข้อมูลบันทึกอยู่แล้ว เหลือเฉพาะช่องที่ยังไม่มีข้อมูล"
          }
          onClick={() => {
            if (oldSelected > 0)
              setPreview((cur) =>
                cur ? { ...cur, on: cur.on.filter((f) => fieldState(cur.got, cur.old, f).was === "") } : cur,
              );
          }}
          data-jav-web-prev-old
        >
          <IbUncheck size={13} />
          ยกเลิกช่องที่มีข้อมูลเดิม
        </button>
      </div>
      {preview.fields.map((f) => {
        const on = preview.on.includes(f);
        const st = fieldState(preview.got, preview.old, f);
        return (
          <label key={f} className={"jprof-row" + (on ? " on" : "")} data-jav-web-prev-row={f}>
            <input
              type="checkbox"
              checked={on}
              onChange={() =>
                setPreview((cur) =>
                  cur ? { ...cur, on: cur.on.includes(f) ? cur.on.filter((x) => x !== f) : [...cur.on, f] } : cur,
                )
              }
            />
            <span className="jprof-k">{GRAB_LABEL[f]}</span>
            <span className="jprof-v">
              {st.nv}
              {st.kind === "over" && (
                <span className="jprof-was" title="ข้อมูลที่บันทึกไว้เดิม">
                  {" "}
                  ข้อมูลเดิม: {st.was}
                </span>
              )}
            </span>
            <span className={"jprof-tag " + st.kind} data-jav-web-prev-state={st.kind}>
              {STATE_TEXT[st.kind]}
            </span>
          </label>
        );
      })}
    </div>
  );
}
