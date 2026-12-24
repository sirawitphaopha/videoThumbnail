/* แถบความคืบหน้าของเรื่องที่แบ่งท่อน หนึ่งช่องคือหนึ่งท่อน (แผน encode ชั้น 5.1)
   ท่อนมากจนช่องแคบกว่าที่ตาแยกออก รวมเป็นแถบเดียว ตัวเลขข้างล่างบอกแทน */
import { useLayoutEffect, useRef, useState } from "react";
import { IcSegments, IcWarn } from "../../../components/icons/encode";
import type { SegmentRun } from "../../../lib/api/segments";
import { cellsFit, cellTitle, countOf } from "../../../lib/encode/segments";
import { watchFit } from "../../../lib/fitBatch";

export default function SegmentBar({ run: { rows }, pct }: { run: SegmentRun; pct: number }) {
  const box = useRef<HTMLDivElement>(null),
    count = rows.length,
    [fold, setFold] = useState(false);
  useLayoutEffect(() => {
    const at = box.current;
    if (!at) return;
    const fit = () => setFold(!cellsFit(at.clientWidth, count));
    fit();
    // oxlint-disable-next-line require-yield -- วัดอย่างเดียว ไม่มีช่วงเขียน
    return watchFit(at, function* () {
      fit();
    });
  }, [count]);
  return (
    <div
      ref={box}
      className="segbar"
      role="progressbar"
      aria-label="ความคืบหน้า"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.floor(pct)}
      data-seg-row={count}
      data-fold={fold ? "" : undefined}
    >
      {fold ? (
        <progress className="encbar" max={100} value={pct} data-enc-bar />
      ) : (
        rows.map((r, i) => (
          <progress
            key={i}
            className={"segcell " + r.state}
            max={Math.max(1, r.frames)}
            value={r.state === "done" ? Math.max(1, r.frames) : r.at}
            title={cellTitle(r, i)}
            data-seg={i + 1}
            data-state={r.state}
          />
        ))
      )}
    </div>
  );
}

/** เสร็จไปกี่ท่อน และมีท่อนที่ไม่สำเร็จไหม · phase ชื่อขั้นที่ Rust ส่งมา ขึ้นตอนชี้ */
export function SegmentCount({ run: { rows, together }, phase }: { run: SegmentRun; phase: string }) {
  const bad = countOf(rows, "bad");
  return (
    <>
      <span className="enc-iconed" title={`${phase} ทำพร้อมกัน ${together} ท่อน`} data-seg-count>
        <IcSegments size={12} />
        เข้ารหัสภาพเสร็จ {countOf(rows, "done")} จาก {rows.length} ท่อน
      </span>
      {bad > 0 && (
        <span className="enc-iconed seg-bad" data-seg-bad>
          <IcWarn size={12} />
          ไม่สำเร็จ {bad} ท่อน
        </span>
      )}
    </>
  );
}
