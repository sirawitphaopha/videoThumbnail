/* แถวตั้งค่าของหน้าต่างแปลงซับภาพ ป้ายทางซ้าย ของทางขวา กับสวิตช์เปิดกลุ่มตัวเลือก
   แยกจาก IcvLeft.tsx ตอนต่อการจัดเส้นฐาน (BUGS ข้อ 983.1) เนื้อโค้ดยกมาทั้งก้อน */
import { Switch } from "../ui";
import type { IcvCtx } from "./icvCtx";

/** แถวตั้งค่าหนึ่งแถว · data ใช้หาแถวในตัวตรวจ */
export const row = (label: React.ReactNode, body: React.ReactNode, data?: string) => (
  <div className="icv-row" data-icv-row={data}>
    <span className="icv-lbl">{label}</span>
    {body}
  </div>
);

/** สวิตช์เปิดใช้กลุ่มตัวเลือก */
export function OnOff({
  pg,
  k,
  label,
}: {
  pg: IcvCtx;
  k: "useRes" | "useScale" | "useFps" | "useMove";
  label: string;
}) {
  return <Switch on={pg.opts[k]} onChange={(v) => pg.set(k, v)} label={label} />;
}
