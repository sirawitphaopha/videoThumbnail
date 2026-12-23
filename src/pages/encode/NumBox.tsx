/* ช่องพิมพ์ตัวเลขพร้อมหน่วย (BUGS ข้อ 1069) · พิมพ์ได้อิสระ ตรวจและปัดเข้าช่วงตอนกด Enter หรือออกจากช่อง */
import { useState } from "react";

type Props = {
  value: number;
  min: number;
  max: number;
  /** ทศนิยมกี่ตำแหน่ง */
  digits?: number;
  unit?: string;
  label: string;
  onCommit: (v: number) => void;
  mark: `data-${string}`;
};

export default function NumBox({ value, min, max, digits = 0, unit, label, onCommit, mark }: Props) {
  /** null คือไม่ได้พิมพ์อยู่ แสดงค่าจริง */
  const [typing, setTyping] = useState<string | null>(null);
  const commit = () => {
    if (typing === null) return;
    setTyping(null);
    const raw = Number.parseFloat(typing.replace(/,/g, ""));
    if (Number.isNaN(raw)) return;
    const v = +Math.min(max, Math.max(min, raw)).toFixed(digits);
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
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
        {...{ [mark]: "" }}
      />
      {unit && <span className="u">{unit}</span>}
    </label>
  );
}
