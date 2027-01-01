/* ตารางเลขค่ายของรหัสภายใน FANZA กับปุ่มเรียนเลขค่ายจากโฟลเดอร์รูป · แยกจาก SetAdultCovers.tsx (BUGS ข้อ 741) */
import { useState } from "react";
import { IcFolder } from "../../components/icons";
import { javApi, pickFolder, type PrefixRow } from "../../lib/api";
import type { SetOpen } from "./setCtx";

export default function PrefixTable({
  rows,
  toast,
  onLearned,
}: {
  rows: PrefixRow[];
  toast: SetOpen["toast"];
  onLearned: () => void;
}) {
  const [learning, setLearning] = useState(false);
  const learnFolder = async () => {
    const f = await pickFolder("เลือกโฟลเดอร์รูปปกที่โหลดจาก FANZA");
    if (!f) return;
    setLearning(true);
    try {
      const r = await javApi.prefixLearnFolder(f);
      toast({
        kind: "ok",
        title: `อ่านรูป ${r.files} ไฟล์ เรียนค่ายใหม่ ${r.learned.length} ค่าย`,
        detail: r.learned.join(", "),
      });
      onLearned();
    } catch (e) {
      toast({ kind: "bad", title: "เรียนเลขค่ายไม่สำเร็จ", detail: String(e) });
    } finally {
      setLearning(false);
    }
  };
  const forget = async (label: string) => {
    try {
      await javApi.prefixForget(label);
      toast({ kind: "ok", title: `ลบเลขค่ายของ ${label} แล้ว`, detail: "ดึงข้อมูลเรื่องของค่ายนี้สำเร็จเมื่อไหร่ จะจดเลขที่ถูกให้ใหม่" });
      onLearned();
    } catch (e) {
      toast({ kind: "bad", title: `ลบเลขค่ายของ ${label} ไม่ได้`, detail: String(e) });
    }
  };
  return (
    <>
      <div className="small" style={{ color: "var(--txt2)", marginBottom: 8 }}>
        FANZA เก็บหนังด้วยรหัสภายในของมันเอง บางค่ายมีเลขค่ายแปะหน้า เช่น START-608 คือ 1start00608 ถามเว็บด้วยรหัสที่ไม่มีเลขค่ายจะไม่เจอ
        ระบบเรียนเลขค่ายจากชื่อรูปปกที่โหลดจาก FANZA และจากผลที่ดึงสำเร็จ
      </div>
      <button
        type="button"
        className={"btn btn-sm " + (learning ? "btn-wait" : "btn-ghost")}
        aria-disabled={learning || undefined}
        title={learning ? "กำลังอ่านรูป" : undefined}
        onClick={() => {
          if (!learning) void learnFolder();
        }}
        data-jprefix-learn
      >
        <IcFolder size={14} />
        {learning ? "กำลังอ่านรูป…" : "เรียนเลขค่ายจากโฟลเดอร์รูปปก"}
      </button>
      <table className="tbl" style={{ marginTop: 10 }}>
        <thead>
          <tr>
            <th>ค่าย</th>
            <th>เลขค่าย</th>
            <th>เรียนมาจาก</th>
            <th aria-label="ลบเลขที่จำผิด" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td>
                <b>{r.label}</b>
              </td>
              <td>{r.prefix}</td>
              <td>{r.builtin ? `มากับโปรแกรม จาก ${r.source}` : r.source}</td>
              <td>
                {!r.builtin && (
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    title={`ลบเลขค่าย ${r.prefix} ของ ${r.label} ที่จำผิด`}
                    onClick={() => void forget(r.label)}
                    data-jprefix-forget={r.label}
                  >
                    ลบ
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
