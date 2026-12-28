/* ช่องพิมพ์ข้อความไทยที่สระบนวรรณยุกต์ไม่โดนตัด (สกิล form-input · ต้นแบบ .inp บรรทัด 110–115)
   ช่องพิมพ์ของระบบตัดตัวอักษรที่ล้นกรอบเสมอ ปิดไม่ได้ จึงทำสามชั้นแบบเดียวกับช่องค้นหา (SearchBox)
     ① กรอบที่ตาเห็น ② ชั้นวาดตัวหนังสือ ปล่อยล้นบนล่างได้ ③ ช่องพิมพ์จริง ตัวหนังสือโปร่งใส เหลือแต่ขีดกะพริบ
   ชั้นวาดเลื่อนตามช่องพิมพ์ตอนพิมพ์ยาวเกินกรอบ · suffix = ของที่ล็อกไว้ทางขวา พิมพ์ทับไม่ได้ (นามสกุลไฟล์) */
import { useRef, useState } from "react";

export default function ThaiInput(p: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  suffix?: React.ReactNode;
  err?: boolean;
  readOnly?: boolean;
  autoFocus?: boolean;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  describedBy?: string;
  /** ข้อความจางตอนช่องว่าง */
  placeholder?: string;
  /** ปุ่มทางขวาในช่อง เช่น วาง ล้าง (BUGS ข้อ 31) */
  actions?: React.ReactNode;
  /** ออกจากช่อง ใช้กับช่องที่บันทึกตอนพิมพ์เสร็จ (หน้าตั้งค่าคลังหนังผู้ใหญ่ BUGS ข้อ 369.6) */
  onBlur?: () => void;
  /** คลาสเพิ่มที่กรอบ เช่น ช่องที่แก้แล้วยังไม่บันทึก (BUGS ข้อ 495) */
  className?: string;
  /** ตัวเลือกเพิ่มตอนเปลี่ยนช่องพิมพ์เปล่าทั้งโปรแกรมเป็นช่องนี้ (BUGS ข้อ 495.1)
      style กรอบ · fontSize ขนาดตัวอักษรทั้งชั้นวาดกับช่องพิมพ์ · italic ตัวเอียง · disabled ปิดช่อง · title คำบอกตอนชี้
      list รายการให้เลือก (datalist) · selectOnFocus เลือกทั้งคำตอนโฟกัสแทนวางขีดท้ายคำ · inputProps ป้าย data-* ที่ตัวตรวจใช้หาช่อง วางที่ช่องพิมพ์จริง */
  style?: React.CSSProperties;
  fontSize?: number;
  italic?: boolean;
  disabled?: boolean;
  title?: string;
  list?: string;
  selectOnFocus?: boolean;
  inputProps?: Record<string, string | number | boolean | undefined>;
  /** เข้าช่อง (ช่องลิงก์ของหน้าต่างเว็บจดว่ากำลังพิมพ์ BUGS ข้อ 495.1) */
  onFocus?: () => void;
}) {
  const draw = useRef<HTMLDivElement>(null);
  const own = useRef<HTMLInputElement>(null);
  const input = p.inputRef ?? own;
  const [focus, setFocus] = useState(false);
  const txt: React.CSSProperties | undefined =
    p.fontSize || p.italic ? { fontSize: p.fontSize, fontStyle: p.italic ? "italic" : undefined } : undefined;
  const sync = () => {
    if (draw.current && input.current) draw.current.scrollLeft = input.current.scrollLeft;
  };
  return (
    <div
      className={
        "inp" +
        (focus && !p.readOnly ? " focus" : "") +
        (p.err ? " err" : "") +
        (p.disabled ? " off" : "") +
        (p.className ? " " + p.className : "")
      }
      style={p.style}
      title={p.title}
      aria-disabled={p.disabled || undefined}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
          input.current?.focus();
        }
      }}
    >
      <div className="sb-field">
        <div ref={draw} className="sb-draw" aria-hidden="true" style={txt}>
          <span className={p.value || !p.placeholder ? "" : "ph"}>{p.value || p.placeholder}</span>
        </div>
        <input
          ref={input}
          {...p.inputProps}
          style={txt}
          list={p.list}
          disabled={p.disabled}
          value={p.value}
          aria-label={p.label}
          aria-invalid={p.err || undefined}
          aria-describedby={p.describedBy}
          readOnly={p.readOnly}
          autoFocus={p.autoFocus}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => {
            p.onChange(e.target.value);
            requestAnimationFrame(sync);
          }}
          onScroll={sync}
          onKeyUp={sync}
          onSelect={sync}
          onFocus={(e) => {
            setFocus(true);
            const el = e.currentTarget;
            if (p.selectOnFocus) el.select();
            else {
              el.setSelectionRange(el.value.length, el.value.length);
              el.scrollLeft = el.scrollWidth;
            }
            sync();
            p.onFocus?.();
          }}
          onBlur={() => {
            setFocus(false);
            p.onBlur?.();
          }}
          onKeyDown={p.onKeyDown}
        />
      </div>
      {p.actions}
      {p.suffix != null && <span className="ext">{p.suffix}</span>}
    </div>
  );
}
