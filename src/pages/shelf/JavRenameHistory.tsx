/* ประวัติการตั้งชื่อไฟล์ตามรหัสหลายชุด ย้อนชุดไหนก็ได้ และเปิดไฟล์บันทึกได้ (AUDIT-2026-12-12 ข้อ 73 · BUGS ข้อ 464.4 พี่กันตอบ "ทำ")
   เดิมย้อนได้แค่ชุดล่าสุด เปลี่ยนชื่อชุดใหม่แล้วชุดก่อนย้อนไม่ได้อีก · ฝั่ง Rust src-tauri/src/app/javmeta/rename_history.rs
   แต่ละแถวบอกเวลา จำนวนไฟล์ที่ยังย้อนได้ และไฟล์แรกของชุดว่าชื่อเดิมกับชื่อใหม่คืออะไร */
import type { RenameBatch } from "../../lib/api";

export default function JavRenameHistory(p: {
  list: RenameBatch[];
  busy: boolean;
  onUndo: (id: string) => void;
  onOpenLog: () => void;
}) {
  return (
    <div className="jren-hist" data-jav-rename-history>
      <div className="jren-hist-head">
        <b>ประวัติการเปลี่ยนชื่อ</b>
        <span className="small">ย้อนชุดไหนก็ได้ ชุดที่เปลี่ยนชื่อไฟล์เดิมซ้ำให้ย้อนชุดหลังก่อน</span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ marginLeft: "auto" }}
          title="เปิดไฟล์บันทึกทุกครั้งที่เปลี่ยนชื่อและย้อนกลับ เปิดด้วย Excel ได้"
          onClick={p.onOpenLog}
          data-jav-rename-log
        >
          เปิดไฟล์บันทึก
        </button>
      </div>
      {p.list.length === 0 ? (
        <div className="small" data-jav-rename-history-empty>
          ยังไม่มีการเปลี่ยนชื่อที่ย้อนกลับได้
        </div>
      ) : (
        <div className="tblwrap" style={{ maxHeight: 220 }}>
          <table>
            <thead>
              <tr>
                <th style={{ width: 150 }}>เวลา</th>
                <th style={{ width: 70 }}>ไฟล์</th>
                <th>ไฟล์แรกของชุด</th>
                <th style={{ width: 110 }} />
              </tr>
            </thead>
            <tbody>
              {p.list.map((b, i) => (
                <tr key={b.id} data-jav-rename-batch={b.id}>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {b.at}
                    {i === 0 && (
                      <span className="javpill ok" style={{ marginLeft: 6 }}>
                        ล่าสุด
                      </span>
                    )}
                  </td>
                  <td className="keep">{b.files} ไฟล์</td>
                  <td style={{ overflowWrap: "anywhere" }}>
                    <span style={{ color: "var(--txt2)" }}>{b.firstFrom}</span> →{" "}
                    <span style={{ color: "var(--accent-ink)", fontWeight: 600 }}>{b.firstTo}</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={"btn btn-sm " + (p.busy ? "btn-wait" : "btn-ghost")}
                      aria-disabled={p.busy || undefined}
                      title={p.busy ? "กำลังทำงาน รอให้เสร็จก่อน" : `คืนชื่อเดิม ${b.files} ไฟล์ของชุดนี้`}
                      onClick={() => {
                        if (!p.busy) p.onUndo(b.id);
                      }}
                      data-jav-rename-undo-batch={b.id}
                    >
                      ย้อนชุดนี้
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
