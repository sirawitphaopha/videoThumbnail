/* ปุ่มกรองของหน้าตรวจทานปก สถานะจับคู่ (BUGS ข้อ 750 761) กับจำนวนปกที่แต่ละเรื่องมี (ข้อ 809) */
import type { Dispatch, SetStateAction } from "react";
import { chosenPath, type CoverRec } from "../../lib/api";
import { waiting } from "./coverState";

const FILTERS = [
  { id: "all", label: "ทั้งหมด", keep: () => true },
  { id: "todo", label: "รอจับคู่", keep: waiting },
  { id: "done", label: "จับคู่แล้ว", keep: (r: CoverRec) => r.linked },
  { id: "unsure", label: "ไม่มั่นใจ", keep: (r: CoverRec) => !r.confident },
] as const;
export type CoverFilterId = (typeof FILTERS)[number]["id"];

export const keepCover = (id: CoverFilterId, r: CoverRec): boolean => FILTERS.find((f) => f.id === id)?.keep(r) ?? true;

export default function CoverFilter(p: {
  recs: CoverRec[];
  value: CoverFilterId;
  onChange: (id: CoverFilterId) => void;
}) {
  return (
    <div className="tabs jcov-tabs" role="group" aria-label="กรองปก" data-jcov-filter>
      {FILTERS.map((f) => (
        <button
          key={f.id}
          type="button"
          aria-pressed={p.value === f.id}
          className={"tabchip" + (p.value === f.id ? " on" : "")}
          onClick={() => p.onChange(f.id)}
          data-jcov-filter-id={f.id}
        >
          {f.label} ({p.recs.filter(f.keep).length})
        </button>
      ))}
    </div>
  );
}

/** เรื่องนี้มีปกให้เลือกกี่ใบ ไฟล์เดียวกันจากหลายเว็บนับเป็นใบเดียว · เรื่องที่ดึงไว้ก่อนมีรายการปก นับจากปกดาวน์โหลดกับปกดีวีดี */
export function coverCount(r: CoverRec): number {
  if (r.nowPrinting || !chosenPath(r)) return 0;
  return r.cands?.length || new Set([r.digital, r.dvd].filter(Boolean)).size;
}

/** กรองตามจำนวนปก กดได้หลายเลข กดซ้ำเอาออก ไม่กดเลยคือทุกจำนวน · recs คือเรื่องที่ตัวกรองอื่นแสดงอยู่ */
export function CoverCountFilter(p: {
  recs: CoverRec[];
  value: ReadonlySet<number>;
  onChange: Dispatch<SetStateAction<ReadonlySet<number>>>;
}) {
  const counts = new Map<number, number>();
  for (const r of p.recs) counts.set(coverCount(r), (counts.get(coverCount(r)) ?? 0) + 1);
  const top = Math.max(5, ...counts.keys(), ...p.value);
  const flip = (n: number) => {
    p.onChange((prev) => {
      const next = new Set(prev);
      if (!next.delete(n)) next.add(n);
      return next;
    });
  };
  return (
    <div className="jcov-count" data-jcov-count>
      <span className="small">จำนวนปก</span>
      <div className="tabs jcov-tabs" role="group" aria-label="กรองตามจำนวนปก">
        {Array.from({ length: top + 1 }, (_, n) => {
          const on = p.value.has(n),
            have = counts.get(n) ?? 0,
            dead = !have && !on;
          return (
            <button
              key={n}
              type="button"
              aria-pressed={on}
              aria-disabled={dead || undefined}
              className={"tabchip" + (on ? " on" : "") + (dead ? " dead" : "")}
              title={dead ? `ไม่มีเรื่องที่มี ${n} ปก` : n ? `เรื่องที่มี ${n} ปก` : "เรื่องที่ยังไม่มีปก"}
              onClick={() => {
                if (!dead) flip(n);
              }}
              data-jcov-count-id={n}
            >
              {n} ({have})
            </button>
          );
        })}
      </div>
    </div>
  );
}
