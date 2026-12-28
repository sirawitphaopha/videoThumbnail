/* แถบคุณภาพแบบขั้นบันได ทีละ 5 ขีดบอกขั้นทุก 10 คู่ช่องพิมพ์เลขเอง ใช้ร่วมหน้าตั้งค่าหัวข้อใส่โปสเตอร์กับหัวข้อเฟรม
   (BUGS ข้อ 203.72 "เเถบ % ขอเป็นชั้นๆที เเละสามารถกรอกแบบเเมนนวลได้" · ข้อ 203.74 "นามสกุลไหนที่ไม่ต้องปรับคุณภาพ เเถบบาร์จะจางเเละกดไม่ได้")
   ช่องพิมพ์รับ min ถึง max ต่ำกว่านั้นไม่รับ ออกจากช่องแล้วกลับค่าเดิม · why ไม่ว่าง = จางกดไม่ได้ทั้งแถบและช่อง ชี้แล้วบอกเหตุผล */
import { useState } from "react";
import { Range } from "./ui";
import { digitKey } from "./ColorPick";

export default function QualityRange(p: {
  value: number;
  onChange: (v: number) => void;
  label: string;
  why?: string | null;
  min?: number;
  max?: number;
  attrs?: Record<string, string>;
}) {
  const min = p.min ?? 50,
    max = p.max ?? 100;
  const [text, setText] = useState<string | null>(null);
  const off = !!p.why;
  const type = (t: string) => {
    setText(t);
    const n = Number(t);
    if (t && n >= min && n <= max) p.onChange(n);
  };
  const ticks = Array.from({ length: Math.floor((max - min) / 10) + 1 }, (_, i) => min + i * 10);
  return (
    <span
      className={"qrange" + (off ? " off" : "")}
      title={p.why ?? undefined}
      aria-disabled={off || undefined}
      data-qrange
      {...p.attrs}
    >
      <Range
        value={p.value}
        min={min}
        max={max}
        step={5}
        ticks={ticks}
        disabled={off}
        onChange={(v) => {
          setText(null);
          p.onChange(v);
        }}
        label={p.label}
        format={(v) => `${v}%`}
      />
      <span className="qnum">
        <input
          value={off ? String(p.value) : (text ?? String(p.value))}
          inputMode="numeric"
          maxLength={3}
          disabled={off}
          aria-label={`${p.label} พิมพ์เลข ${min} ถึง ${max}`}
          title={p.why ?? `พิมพ์เลข ${min} ถึง ${max}`}
          data-qrange-input
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => type(e.target.value.replace(/\D/g, ""))}
          onBlur={() => setText(null)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.blur();
            } else digitKey(e, type);
          }}
        />
        %
      </span>
    </span>
  );
}
