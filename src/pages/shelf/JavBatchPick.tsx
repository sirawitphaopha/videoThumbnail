/* แถวเลือกเรื่องเหนือตารางของหน้าต่างดึงข้อมูล พิมพ์จำนวนแล้วเลือกเรื่องแรก ๆ ที่ยังไม่มีข้อมูล (BUGS ข้อ 1424)
   ดึงชุดใหญ่ทีละชุดเล็ก เดิมต้องล้างแล้วเลือกทีละแถว ชุดละสิบห้าเรื่องกดยี่สิบเอ็ดครั้ง */
import { useState } from "react";
import { IbTick } from "../../components/icons";
import { pickFirst } from "./javBatchCalc";
import type { JavBatch } from "./useJavBatch";

/** จำนวนที่พิมพ์ครั้งก่อน เปิดหน้าต่างใหม่แล้วดึงชุดถัดไปได้เลย */
let lastN = 15;

/** onPicked แถวแรกที่เลือก ให้ตารางเลื่อนไปหา */
export default function PickFirst({ b, onPicked }: { b: JavBatch; onPicked: (i: number) => void }) {
  const [text, setText] = useState(String(lastN));
  const n = Number(text);
  const why = b.running ? "กำลังทำงาน รอให้เสร็จก่อน" : n > 0 ? undefined : "พิมพ์จำนวนเรื่องก่อน";
  const pick = () => {
    if (why) return;
    lastN = n;
    const rows = pickFirst(b.rows, n);
    b.setRows(rows);
    onPicked(rows.findIndex((r) => r.checked));
  };
  return (
    <div className="jpick small">
      <span>เลือก</span>
      <span className="qnum">
        <input
          value={text}
          inputMode="numeric"
          maxLength={4}
          aria-label="จำนวนเรื่องที่จะเลือก"
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setText(e.target.value.replace(/\D/g, ""))}
          onKeyDown={(e) => {
            if (e.key === "Enter") pick();
          }}
          data-jav-pick-n
        />
      </span>
      <span>เรื่องแรกที่ยังไม่มีข้อมูล</span>
      <button
        type="button"
        className={"btn btn-sm " + (why ? "btn-wait" : "btn-ghost")}
        aria-disabled={!!why || undefined}
        title={why ?? "กด Shift ค้างแล้วกดช่องเลือกในตาราง เลือกเป็นช่วงได้"}
        onClick={pick}
        data-jav-pick-first
      >
        <IbTick size={13} />
        เลือก
      </button>
      <span data-jav-picked>เลือกอยู่ {b.rows.filter((r) => r.checked).length.toLocaleString("en")} เรื่อง</span>
    </div>
  );
}
