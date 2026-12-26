/* แถวหนึ่งคำสั่งในการ์ดที่กางจากหมุดหรือคำแนะนำบนเส้นเวลา (BUGS ข้อ 1230 1231) · กดไม่ได้บอกเหตุผลในแถวเอง */
import type { ReactNode } from "react";

type RowProps = {
  id: string;
  icon: ReactNode;
  off?: string | null;
  title?: string;
  onRun: () => void;
  children: ReactNode;
};
export default function CardRow({ id, icon, off = null, title, onRun, children }: RowProps) {
  return (
    <button
      type="button"
      className={"opt" + (off ? " off" : "")}
      aria-disabled={!!off || undefined}
      title={off ?? title}
      onClick={() => !off && onRun()}
      data-tg-pindo={id}
    >
      {icon}
      {children}
    </button>
  );
}
