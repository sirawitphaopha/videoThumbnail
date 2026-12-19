/* แถบสัดส่วน Code Comment บรรทัดว่าง กับคำอธิบายสีข้างใต้ (แยกจาก SetLines.tsx BUGS ข้อ 726) */
import { useState } from "react";
import { fmt } from "./lineCalc";
import { KIND_NAMES, kindColor } from "./lineData";

export default function LineSplit({ ks, dark }: { ks: [number, number, number]; dark: boolean }) {
  const [hk, setHk] = useState<0 | 1 | 2 | null>(null);
  const ksum = ks[0] + ks[1] + ks[2] || 1;
  return (
    <>
      {/* ชี้ช่องแล้วช่องนั้นหนาขึ้น ช่องอื่นจาง กล่องบอกชนิด จำนวน และสัดส่วนใต้ช่อง (BUGS ข้อ 221) */}
      <div
        className={"lst-split" + (hk != null ? " hov" : "")}
        data-lines-split
        aria-label="สัดส่วนชนิดบรรทัด"
        onMouseLeave={() => setHk(null)}
      >
        {([0, 1, 2] as const).map((k) => (
          <i
            key={k}
            className={hk === k ? "on" : ""}
            style={{ width: `${(ks[k] / ksum) * 100}%`, background: kindColor(k, dark) }}
            onMouseEnter={() => setHk(k)}
            data-lines-seg={k}
          />
        ))}
        {hk != null && (
          <div
            className="lst-splittip pop-in"
            style={{
              left: `${Math.min(88, Math.max(12, ((ks.slice(0, hk).reduce((x, y) => x + y, 0) + ks[hk] / 2) / ksum) * 100))}%`,
            }}
            role="tooltip"
            data-lines-segtip
          >
            <b>
              <i style={{ background: kindColor(hk, dark) }} />
              {KIND_NAMES[hk]}
            </b>
            <span>{fmt(ks[hk])} บรรทัด</span>
            <span>{Math.round((ks[hk] / ksum) * 1000) / 10}% ของทั้งหมด</span>
          </div>
        )}
      </div>
      <div className="lst-splitlab small">
        {([0, 1, 2] as const).map((k) => (
          <span key={k}>
            <i style={{ background: kindColor(k, dark) }} />
            {KIND_NAMES[k]} {fmt(ks[k])} ({Math.round((ks[k] / ksum) * 100)}%)
          </span>
        ))}
      </div>
    </>
  );
}
