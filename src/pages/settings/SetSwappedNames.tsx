/* ชื่อนักแสดงที่โปรแกรมรวมให้เอง สลับลำดับกับเสียงสั้นเสียงยาว กดแยกได้ (แยกจาก SetAdult.tsx BUGS ข้อ 916) */
import { swapKey, swappedNames } from "../../lib/actressAlias";
import type { Settings } from "../../lib/api";
import { useJavMeta } from "../../lib/javMeta";

/** ชื่อนักแสดงที่สลับนามสกุลกับชื่อต้นในคลัง รวมเป็นคนเดียวให้อัตโนมัติ เตือนให้แก้ชื่อเอง หรือสั่งแยก (BUGS ข้อ 518) */
export default function SwappedNames({ s, set }: { s: Settings; set: (p: Partial<Settings>) => unknown }) {
  useJavMeta();
  const list = swappedNames();
  const split = s.javAliasNoMerge ?? [];
  return (
    <div className="setcard" data-jav-swapped>
      <h3>ชื่อนักแสดงที่รวมให้อัตโนมัติ ({list.length})</h3>
      <div className="small" style={{ marginBottom: 10 }}>
        ชื่อเดียวกันที่แต่ละเว็บเรียงนามสกุลต่างกัน หรือเขียนเสียงสั้นกับเสียงยาวต่างกัน เช่น Ito กับ Itou
        <br />
        แก้ชื่อให้ตรงกันได้ที่หน้าแก้ข้อมูลของเรื่อง และถ้าเป็นคนละคนให้กดแยก
      </div>
      {list.length === 0 && split.length === 0 ? (
        <div className="small" style={{ color: "var(--txt3)" }}>
          ไม่มีชื่อที่ต้องรวมในคลัง
        </div>
      ) : (
        <div className="javchips">
          {list.map((g) => (
            <span key={g.key} className="javchip act javchip-wrap" data-swap-key={g.key}>
              <span className="javchip-btn" style={{ cursor: "default" }}>
                {g.names.join(" ↔ ")}
              </span>
              <button
                type="button"
                className="javchip-heart javchip-txt"
                title={`แยก ${g.names.join(" กับ ")} เป็นคนละคน`}
                onClick={() => void set({ javAliasNoMerge: [...split, g.key] })}
              >
                แยก
              </button>
            </span>
          ))}
          {split.map((k) => (
            <span key={k} className="javchip act javchip-wrap" data-swap-split={k}>
              <span className="javchip-btn" style={{ cursor: "default", color: "var(--txt3)" }}>
                {k} แยกไว้
              </span>
              <button
                type="button"
                className="javchip-heart javchip-txt"
                title={`รวม ${k} กลับเป็นคนเดียว`}
                onClick={() => void set({ javAliasNoMerge: split.filter((x) => x !== swapKey(k) && x !== k) })}
              >
                รวมกลับ
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
