/* ช่องค้นหาในหน้าต่างดึงข้อมูล ตารางเหลือเฉพาะเรื่องที่ตรง (BUGS ข้อ 1447)
   เดิมจะดึงเรื่องที่รู้รหัสอยู่แล้วสิบห้าเรื่อง ต้องเลื่อนหาเองทีละเรื่องในตารางเก้าร้อยแถว */
import { useState } from "react";
import SearchBox from "../../components/SearchBox";
import { IbTick } from "../../components/icons";
import { useOnChange } from "../../lib/useOnChange";
import { pickOnly } from "./javBatchCalc";
import { findRows, type Found } from "./javBatchFind";
import type { JavBatch, Row } from "./useJavBatch";

/** ค้นใหม่เฉพาะตอนคำค้นเปลี่ยน แก้รหัสในแถวที่เจอแล้วแถวไม่หายไปกลางคัน */
export function useBatchFind(rows: Row[]) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  useOnChange([query, rows.length], () => setFound(query.trim() ? findRows(rows, query) : null));
  return { query, setQuery, found };
}

export const FindBox = ({ f }: { f: ReturnType<typeof useBatchFind> }) => (
  <SearchBox
    value={f.query}
    onChange={f.setQuery}
    placeholder="ค้นชื่อไฟล์ หรือวางหลายรหัส"
    label="ค้นชื่อไฟล์หรือรหัส"
    swapLabel={f.found?.used}
    width={260}
  />
);

/** ผลค้นกับปุ่มเลือกเฉพาะที่เจอ ขึ้นแทนแถวเลือกจำนวนระหว่างค้น */
export function FindPick({ b, found }: { b: JavBatch; found: Found }) {
  const { shown, lost } = found,
    seen = new Set(shown);
  const picked = b.rows.flatMap((r, i) => (r.checked ? i : [])),
    away = picked.filter((i) => !seen.has(i)).length;
  const why = b.running ? "กำลังทำงาน รอให้เสร็จก่อน" : shown.length ? undefined : "ไม่เจอเรื่องที่ค้น";
  return (
    <div className="jpick small" data-jav-found={shown.length}>
      <span>เจอ {shown.length.toLocaleString("en")} เรื่อง</span>
      <button
        type="button"
        className={"btn btn-sm " + (why ? "btn-wait" : "btn-ghost")}
        aria-disabled={!!why || undefined}
        title={why ?? "เอาเรื่องอื่นออกจากที่เลือก เลือกเรื่องที่เจอและยังไม่มีข้อมูล มีข้อมูลครบแล้วเลือกทั้งหมดไว้ดึงซ้ำ"}
        onClick={() => {
          if (!why) b.setRows((rows) => pickOnly(rows, seen));
        }}
        data-jav-pick-found
      >
        <IbTick size={13} />
        เลือกเฉพาะที่เจอ
      </button>
      <span data-jav-picked>
        เลือกอยู่ {picked.length.toLocaleString("en")} เรื่อง
        {away > 0 && ` อยู่นอกผลค้น ${away.toLocaleString("en")} เรื่อง`}
      </span>
      {lost.length > 0 && (
        <span className="jpick-lost" title={lost.join(" ")} data-jav-lost>
          ไม่มีในตาราง {lost.length.toLocaleString("en")} รหัส {lost.join(" ")}
        </span>
      )}
    </div>
  );
}
