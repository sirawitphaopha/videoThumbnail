/* กล่องตัวเลขของ commit ที่ชี้อยู่ในกราฟบรรทัดโค้ด (แยกจาก LineChart.tsx BUGS ข้อ 726) */
import type { CSSProperties } from "react";
import { fmt, thDate } from "./lineCalc";
import type { Pt, Series } from "./lineChartCalc";
import { shownVer } from "./lineData";

/** ชื่องานจากข้อความ commit · จุดกลางที่ใช้คั่นวลีเปลี่ยนเป็นจุลภาค ตามกฎข้อความบนจอ */
const subj = (s: string) => s.replace(/\s*·\s*/g, ", ");

/** i ลำดับของจุดที่ชี้ · left กล่องอยู่ซ้ายของเส้น */
type Props = { p: Pt; i: number; series: Series[]; total: number; left: boolean; style: CSSProperties };

export default function LineChartTip({ p, i, series, total, left, style }: Props) {
  return (
    <div className={"lst-tip" + (left ? " left" : "")} style={style} data-lines-tip>
      <div className="lst-tip-h">
        {p.now ? "ตอนนี้ งานที่ยังไม่ขึ้นรุ่น" : `${thDate(p.d)} ${p.d.slice(11, 16)} น.`}
        {/* รหัส commit ทุกจุด รุ่นขึ้นเฉพาะ commit ที่ขยับเลขรุ่น (BUGS ข้อ 218) */}
        {p.h && <span className="lst-tip-c">commit {p.h.slice(0, 7)}</span>}
        {p.vm === 1 && p.v && <span className="lst-tip-v">รุ่น {shownVer(p.v)}</span>}
      </div>
      {!p.now && <div className="lst-tip-s">{subj(p.s)}</div>}
      {series
        .slice()
        .reverse()
        .map((s) => (
          <div key={s.key} className="lst-tip-r">
            <i style={{ background: s.color }} />
            {s.name}
            <b>{fmt(s.vals[i])}</b>
          </div>
        ))}
      <div className="lst-tip-r lst-tip-t">
        รวม<b>{fmt(total)}</b>
      </div>
    </div>
  );
}
