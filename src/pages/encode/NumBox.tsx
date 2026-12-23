/* ช่องพิมพ์ตัวเลขพร้อมหน่วย (BUGS ข้อ 1069) · พิมพ์ได้อิสระ ตรวจและปัดเข้าช่วงตอนกด Enter หรือออกจากช่อง */
import { useState } from "react";

type Props = {
  value: number;
  min: number;
  max: number;
  /** ทศนิยมกี่ตำแหน่ง */
  digits?: number;
  /** ปัดเข้าขั้นนี้แทนการนับตำแหน่ง เช่น 0.25 */
  snap?: number;
  unit?: string;
  label: string;
  /** กดลูกศรขึ้นลงในช่องทีละเท่านี้ กด Shift ค้างได้สิบเท่า */
  step?: number;
  onCommit: (v: number) => void;
  mark: `data-${string}`;
};

export default function NumBox({ value, min, max, digits = 0, snap, unit, label, step, onCommit, mark }: Props) {
  /** null คือไม่ได้พิมพ์อยู่ แสดงค่าจริง */
  const [typing, setTyping] = useState<string | null>(null);
  const commit = (add = 0) => {
    if (typing === null && !add) return;
    setTyping(null);
    const raw = typing === null ? value : Number.parseFloat(typing.replace(/,/g, ""));
    if (Number.isNaN(raw)) return;
    const held = Math.min(max, Math.max(min, raw + add)),
      v = snap ? +(Math.round(held / snap) * snap).toFixed(4) : +held.toFixed(digits);
    if (v !== value) onCommit(v);
  };
  return (
    <label className="vbox" title={`ใส่ได้ ${min.toLocaleString("en-US")} ถึง ${max.toLocaleString("en-US")}`}>
      <input
        value={typing ?? String(value)}
        inputMode="decimal"
        size={Math.max(3, String(value).length)}
        aria-label={label}
        onChange={(e) => setTyping(e.target.value)}
        onBlur={() => commit()}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (!step || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
          e.preventDefault();
          commit(step * (e.shiftKey ? 10 : 1) * (e.key === "ArrowUp" ? 1 : -1));
        }}
        {...{ [mark]: "" }}
      />
      {unit && <span className="u">{unit}</span>}
    </label>
  );
}
