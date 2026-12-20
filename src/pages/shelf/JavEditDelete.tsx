/* หน้าต่างลบข้อมูลของเรื่อง เลือกทีละช่องหรือทั้งหมด (แยกจาก JavParts.tsx BUGS ข้อ 856) */
import Dialog from "../../components/Dialog";
import { IbTrash, IcClose } from "../../components/icons";
import { DEL_FIELDS, type JavEditCtx } from "./useJavEdit";

export default function JavEditDelete({ e }: { e: JavEditCtx }) {
  const { p, busy, askDel, setAskDel, delPick, setDelPick, clearFields, removeMeta } = e;
  return (
    <Dialog
      open={askDel}
      onClose={() => setAskDel(false)}
      title="ลบข้อมูลของเรื่องนี้ไหม"
      splitActions
      confirm
      width={480}
      actions={
        <>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className={"btn btn-sm " + (busy || delPick.length === 0 ? "btn-wait" : "btn-danger")}
              aria-disabled={busy || delPick.length === 0 || undefined}
              title={
                busy
                  ? "กำลังทำงาน รอให้เสร็จก่อน"
                  : delPick.length === 0
                    ? "ยังไม่ได้เลือกช่องที่จะลบ"
                    : "ลบค่าของช่องที่เลือก ช่องที่ไม่ได้เลือกคงอยู่"
              }
              onClick={() => {
                if (!busy && delPick.length) void clearFields();
              }}
              data-jav-meta-del-fields
            >
              <IbTrash size={13} />
              ลบที่เลือก ({delPick.length})
            </button>
            <button
              type="button"
              className={"btn btn-sm " + (busy ? "btn-wait" : "btn-danger")}
              aria-disabled={busy || undefined}
              title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : "ลบข้อมูลทุกช่องของเรื่องนี้ ไฟล์หนังไม่หาย"}
              onClick={() => {
                if (!busy) void removeMeta();
              }}
              data-jav-meta-del-yes
            >
              <IbTrash size={13} />
              ลบทั้งหมด
            </button>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskDel(false)}>
            <IcClose size={12} />
            ยกเลิก
          </button>
        </>
      }
    >
      <div style={{ fontSize: 13.5, textAlign: "left" }}>
        เลือกช่องที่จะลบ แล้วกดลบที่เลือก หรือกดลบทั้งหมดเพื่อลบข้อมูลของ {p.m.name} ทั้งก้อน ไฟล์หนังไม่ถูกลบ
      </div>
      <div className="jprof-list" data-jav-meta-del-list>
        {DEL_FIELDS.map((f) => (
          <label key={f.k} className={"jprof-row" + (delPick.includes(f.k) ? " on" : "")}>
            <input
              type="checkbox"
              checked={delPick.includes(f.k)}
              onChange={() => setDelPick((x) => (x.includes(f.k) ? x.filter((y) => y !== f.k) : [...x, f.k]))}
            />
            <span className="jprof-k" style={{ width: 120 }}>
              {f.label}
            </span>
          </label>
        ))}
      </div>
    </Dialog>
  );
}
