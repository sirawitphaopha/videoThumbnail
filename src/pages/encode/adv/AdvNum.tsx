/* ช่องเลขของหน้าต่างตั้งค่าละเอียด (BUGS ข้อ 1075) · พิมพ์ค้างครึ่งทางไม่ปัดให้ ข้อความที่พิมพ์อยู่ในช่องตามเดิมจนออกจากช่อง
   ยังไม่ได้ตั้ง ช่องว่างแล้วโชว์ค่าที่ตัวเข้ารหัสใช้เองแบบจาง */
import { useState } from "react";

type Props = {
  text: string;
  /** ค่าที่ใช้เมื่อไม่ตั้ง */
  used: string;
  label: string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  bad?: boolean;
  /** ชื่อค่าย่อยหน้าช่อง */
  lead?: string;
  onType: (text: string) => void;
  marks?: Record<`data-${string}`, string>;
};

const digits = (n: number) => (String(n).split(".")[1] ?? "").length;

export default function AdvNum({ text, used, label, unit, min, max, step = 1, bad, lead, onType, marks }: Props) {
  /** null คือไม่ได้พิมพ์อยู่ แสดงค่าที่ลงงานแล้ว */
  const [typing, setTyping] = useState<string | null>(null);
  const put = (v: string) => {
    setTyping(v);
    onType(v);
  };
  const nudge = (by: number) => {
    const now = Number(typing ?? (text || used)) || 0,
      next = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, now + by * step));
    put(String(+next.toFixed(Math.max(digits(step), digits(now)))));
  };
  return (
    <label className={"vbox adv-num" + (bad ? " err" : "")}>
      {lead && <span className="adv-lead">{lead}</span>}
      <input
        value={typing ?? text}
        placeholder={used}
        inputMode="decimal"
        data-digits=""
        spellCheck={false}
        autoComplete="off"
        aria-label={label}
        aria-invalid={bad || undefined}
        onChange={(e) => put(e.target.value)}
        onBlur={() => setTyping(null)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
          e.preventDefault();
          nudge((e.shiftKey ? 10 : 1) * (e.key === "ArrowUp" ? 1 : -1));
        }}
        {...marks}
      />
      {unit && <span className="u">{unit}</span>}
    </label>
  );
}
