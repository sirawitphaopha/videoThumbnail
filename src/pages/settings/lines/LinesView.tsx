/* หน้าบรรทัดของหัวข้อบรรทัดโค้ด (แยกจาก SetLines.tsx ตอนเพิ่มหน้าไฟล์ BUGS ข้อ 1178)
   การ์ด LineTiles แถบสัดส่วน LineSplit แถวตัวกรอง LineFilters กราฟ LineChart ตาราง LineTable
   ข้อมูลอยู่ lineData คำนวณอยู่ lineCalc · ค่าตัวกรองอยู่ useLineFilter ช่วงเวลาอยู่ useLineSpan */
import { useMemo, useState } from "react";
import LineChart from "./LineChart";
import LineCopyDialog from "./LineCopyDialog";
import LineFilters from "./LineFilters";
import LineSplit from "./LineSplit";
import LineTable from "./LineTable";
import LineTiles from "./LineTiles";
import { fmt, kindsOf, versionRows } from "./lineCalc";
import { programTop, seriesOf } from "./lineChartCalc";
import { KIND_NAMES, darkBg, kindColor, type LineStats } from "./lineData";
import { appIds, milestoneHits } from "./lineMarks";
import { ALL_PICKS, PARTS, lineText } from "./lineText";
import { useLineFilter } from "./useLineFilter";
import { chartPoints, useLineSpan } from "./useLineSpan";

export default function LinesView({ st, on }: { st: LineStats; on: boolean }) {
  const f = useLineFilter(st.groups);
  const { filter, stack } = f;
  const s = useLineSpan(st);
  // หน้าต่างข้อความไว้คัดลอก (BUGS ข้อ 166)
  const [copyOpen, setCopyOpen] = useState(false);
  const dark = darkBg();
  const rows = versionRows(st);
  const vers = rows.filter((r) => !r.now && !r.first);
  const cur = rows[0];
  const { groups, kinds } = filter;
  const chart = useMemo(() => {
    const data = [...st.points, ...(st.now ? [{ n: st.now.n, now: true }] : [])];
    const series = seriesOf(data, st.groups, { groups, kinds }, stack, dark);
    const app = stack === "group" ? appIds(st.groups) : [];
    return {
      pts: chartPoints(st),
      series,
      total: data.map((_, i) => series.reduce((t, x) => t + (x.vals[i] ?? 0), 0)),
      stars: milestoneHits(data, st.groups).map((m) => ({ ...m, y: programTop(series, app, m.i) })),
    };
  }, [st, groups, kinds, stack, dark]);
  const ks = kindsOf(cur.n, groups);
  const reset = () => {
    f.pick("all");
    s.z.reset();
    s.pickMonth("all");
  };
  return (
    <>
      {/* การ์ดซ้าย แถบสัดส่วน คำอธิบายสี และแถวตัวกรองอยู่คอลัมน์ขวา การ์ดสูงตามเนื้อ ระยะเดิม (BUGS ข้อ 205 205.1 205.2) */}
      <div className="lst-head">
        <LineTiles
          st={st}
          cur={cur}
          lastV={vers[0]}
          prevV={vers[1]}
          filter={filter}
          on={on}
          lastDay={s.lastDay}
          weekDay={s.weekDay}
          span={s.month}
          isApp={f.isApp}
          onSpan={(k) => s.pickMonth(s.month === k ? "all" : k)}
          onApp={() => f.pick(f.isApp ? "all" : "app")}
          onReset={reset}
        />
        <div className="lst-side">
          <LineSplit
            label="สัดส่วนชนิดบรรทัด"
            parts={([0, 1, 2] as const).map((k) => ({
              key: String(k),
              name: KIND_NAMES[k],
              color: kindColor(k, dark),
              v: ks[k],
              text: `${fmt(ks[k])} บรรทัด`,
            }))}
          />
          <LineFilters st={st} cur={cur} f={f} s={s} dark={dark} onCopy={() => setCopyOpen(true)} />
        </div>
      </div>

      {!groups.length && (
        <div className="small lst-nogroup" data-lines-nogroup>
          ยังไม่ได้เลือกกลุ่มที่นับ กดปุ่มส่วนที่นับแล้วติ๊กกลุ่ม
        </div>
      )}
      <LineChart {...chart} dark={dark} z={s.z} name="กราฟบรรทัดโค้ด" unit="บรรทัด" />
      <LineTable st={st} rows={rows} shown={s.rowsIn(rows)} filter={filter} />
      <LineCopyDialog
        title="ข้อความสรุปจำนวนบรรทัด"
        parts={PARTS}
        start={ALL_PICKS}
        store="lines-copy"
        build={(pick) => lineText(st, pick)}
        open={copyOpen}
        onClose={() => setCopyOpen(false)}
      />
    </>
  );
}
