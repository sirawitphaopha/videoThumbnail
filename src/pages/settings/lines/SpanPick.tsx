/* แถวเลือกช่วงเวลาในแผงกรอง ใช้ทั้งหน้าบรรทัดและหน้าไฟล์ (แยกจาก LineFilters.tsx BUGS ข้อ 1178) */
import Dropdown from "../../../components/Dropdown";
import { Seg } from "../../../components/ui";
import { thDate } from "./lineCalc";
import type { LineSpan } from "./useLineSpan";

export default function SpanPick({ s }: { s: LineSpan }) {
  const { month, months, pickMonth, sinceVer } = s;
  const isMonth = /^\d{4}-\d{2}$/.test(month);
  return (
    <>
      <div className="lst-fhead small">ช่วงเวลา</div>
      {/* ปุ่มช่วงเวลากับดรอปดาวน์เดือนแถวเดียวกัน (BUGS ข้อ 232.2) */}
      <div className="lst-trow">
        <Seg
          label="ช่วงเวลา"
          small
          value={isMonth ? "" : month}
          onChange={pickMonth}
          options={[
            { value: "all", label: "ทั้งหมด" },
            { value: "today", label: "วันนี้" },
            { value: "7d", label: "7 วัน" },
            { value: "30d", label: "30 วัน" },
            {
              value: "since",
              label: "รุ่นล่าสุด",
              aria: sinceVer ? `ตั้งแต่รุ่นล่าสุด ${thDate(sinceVer)}` : undefined,
            },
          ]}
        />
        <span className="lst-month" data-lines-month>
          <Dropdown
            label="เดือน"
            value={isMonth ? month : "all"}
            onChange={pickMonth}
            options={[{ value: "all", label: "ทุกเดือน" }, ...months]}
          />
        </span>
      </div>
    </>
  );
}
