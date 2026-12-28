/* ช่องตัวเลขของหน้าต่างแก้สไตล์ หน้าต่างทำซับภาพ และหน้าต่างแปลงซับภาพ (แบ่งไฟล์ BUGS ข้อ 1294) */
import { useState } from "react";
import { fmtG } from "../../lib/subStyle";
import { useOnChange } from "../../lib/useOnChange";

/** ช่องตัวเลข พิมพ์ได้อิสระ ค่าเข้าเมื่ออ่านออก · ออกจากช่องแล้วกลับเป็นค่าล่าสุดที่ใช้ได้ */
export function NumBox(p: { value: number; onChange: (v: number) => void; width: number; data: string }) {
  const [t, setT] = useState(fmtG(p.value));
  const [bad, setBad] = useState(false);
  useOnChange([p.value], () => {
    if (parseFloat(t) !== p.value) setT(fmtG(p.value));
  });
  return (
    <input
      className={"inp se-num4" + (bad ? " err" : "")}
      style={{ width: p.width }}
      value={t}
      inputMode="decimal"
      onChange={(e) => {
        const s = e.target.value;
        setT(s);
        const v = /^-?\d*\.?\d+$/.test(s.trim()) ? parseFloat(s) : NaN;
        setBad(Number.isNaN(v));
        if (!Number.isNaN(v)) p.onChange(v);
      }}
      onBlur={() => {
        setT(fmtG(p.value));
        setBad(false);
      }}
      data-style-num={p.data}
    />
  );
}
