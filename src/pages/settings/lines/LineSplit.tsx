/* แถบสัดส่วนกับคำอธิบายสีข้างใต้ ใช้ทั้งหน้าบรรทัด (Code Comment บรรทัดว่าง) และหน้าไฟล์ (BUGS ข้อ 726 1178) */
import { useState } from "react";
import Swatch from "./Swatch";

export type SplitPart = { key: string; name: string; color: string; v: number; text: string };
/** labels คำอธิบายสีใต้แถบขึ้นกี่ชิ้น ที่เหลือชี้ที่แถบแล้วเห็น */
type Props = { parts: SplitPart[]; label: string; labels?: number };

export default function LineSplit({ parts, label, labels = parts.length }: Props) {
  const [hk, setHk] = useState<number | null>(null);
  const sum = parts.reduce((t, p) => t + p.v, 0) || 1;
  const hot = hk == null ? undefined : parts[hk];
  const mid = hk == null ? 0 : parts.slice(0, hk).reduce((t, p) => t + p.v, 0) + parts[hk].v / 2;
  return (
    <>
      {/* ชี้ช่องแล้วช่องนั้นหนาขึ้น ช่องอื่นจาง กล่องบอกชนิด จำนวน และสัดส่วนใต้ช่อง (BUGS ข้อ 221) */}
      <div
        className={"lst-split" + (hot ? " hov" : "")}
        data-lines-split
        aria-label={label}
        onMouseLeave={() => setHk(null)}
      >
        {parts.map((p, i) => (
          <i
            key={p.key}
            className={hk === i ? "on" : ""}
            style={{ width: `${(p.v / sum) * 100}%`, background: p.color }}
            onMouseEnter={() => setHk(i)}
            data-lines-seg={p.key}
          />
        ))}
        {hot && (
          <div
            className="lst-splittip pop-in"
            style={{ left: `${Math.min(88, Math.max(12, (mid / sum) * 100))}%` }}
            role="tooltip"
            data-lines-segtip
          >
            <b>
              <Swatch color={hot.color} />
              {hot.name}
            </b>
            <span>{hot.text}</span>
            <span>{Math.round((hot.v / sum) * 1000) / 10}% ของทั้งหมด</span>
          </div>
        )}
      </div>
      <div className="lst-splitlab small">
        {[...parts]
          .sort((a, b) => (labels < parts.length ? b.v - a.v : 0))
          .slice(0, labels)
          .map((p) => (
            <span key={p.key}>
              <Swatch color={p.color} />
              {p.name} {p.text.replace(/ (บรรทัด|ไฟล์)$/, "")} ({Math.round((p.v / sum) * 100)}%)
            </span>
          ))}
      </div>
    </>
  );
}
