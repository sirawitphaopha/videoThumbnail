/* ปุ่มไอคอนในแถวของช่องโค้ด ชื่อขึ้นข้างไอคอนเมื่อช่องกว้างพอ เปิดอยู่มีเส้นกรอบ (BUGS ข้อ 1225.7) */
import type { ReactNode } from "react";

type Props = {
  id: string;
  /** ชื่อสั้นข้างไอคอน */ name?: ReactNode;
  /** บอกเต็ม ๆ ว่ากดแล้วเกิดอะไร */ label: string;
  on?: boolean;
  off?: boolean;
  onClick: () => void;
  children: ReactNode;
};
export const Tool = ({ id, name, label, on, off, onClick, children }: Props) => (
  <button
    type="button"
    className={"icon-btn fc-tool" + (on ? " on" : "")}
    aria-pressed={on}
    aria-label={label}
    title={label}
    disabled={off}
    onClick={onClick}
    data-fc-tool={id}
  >
    {children}
    {name && <span className="fc-toolname">{name}</span>}
  </button>
);
