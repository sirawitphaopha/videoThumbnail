/* หน้าไฟล์ของหัวข้อบรรทัดโค้ด นับจำนวนไฟล์ ขนาด และบรรทัดต่อไฟล์ (BUGS ข้อ 1178 · docs/wiki/หน้านับจำนวนไฟล์.md)
   บนลงล่าง แถวปุ่ม FileBar แถบตัวเลข FileStrip กราฟ LineChart เต็มความกว้างมีชื่อสี FileLegend ลอยอยู่ข้างใน
   ใต้กราฟเป็นรายการชนิด KindPanel ไฟล์ยาวที่สุด FileLongest และตารางทุกรุ่น FileTable
   ชื่อกับสีของชนิดอยู่ fileKinds คำนวณอยู่ fileCalc ค่าตัวกรองอยู่ useFileFilter */
import { useMemo, useState } from "react";
import LineChart from "../LineChart";
import LineCopyDialog from "../LineCopyDialog";
import { fmt, versionRows } from "../lineCalc";
import { darkBg, type LineStats } from "../lineData";
import { chartPoints, useLineSpan } from "../useLineSpan";
import FileBar from "./FileBar";
import FileLegend from "./FileLegend";
import FileLongest from "./FileLongest";
import FileStrip from "./FileStrip";
import FileTable from "./FileTable";
import KindPanel from "./KindPanel";
import { fileSeries, fileStats, fmtMetric, kindRows, picked } from "./fileCalc";
import { FILE_PARTS, FILE_PICKS, fileText } from "./fileText";
import { useFileFilter } from "./useFileFilter";

/** วันที่แบ่งไฟล์ยาวรอบใหญ่ ปักไว้บนกราฟบรรทัดต่อไฟล์ให้เห็นก่อนกับหลัง (BUGS ข้อ 153) */
const SPLIT_DAY = "2026-11-22";
const UNIT = {
  files: { name: "กราฟจำนวนไฟล์", unit: "ไฟล์", total: "รวม" },
  size: { name: "กราฟขนาดไฟล์", unit: "", total: "รวม" },
  ratio: { name: "กราฟบรรทัดต่อไฟล์", unit: "บรรทัดต่อไฟล์", total: "เฉลี่ยทุกกลุ่ม" },
} as const;

export default function FilesView({ st, on }: { st: LineStats; on: boolean }) {
  const ff = useFileFilter();
  const { f } = ff;
  const s = useLineSpan(st);
  const [copyOpen, setCopyOpen] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const dark = darkBg();
  const fs = useMemo(() => fileStats(st), [st]);
  const chart = useMemo(() => fs && fileSeries(fs, f, dark), [fs, f, dark]);
  if (!fs || !chart)
    return (
      <div className="lst-empty" data-files-old>
        <b>ยังไม่ได้นับไฟล์</b>
        <div className="small">ตัวเลขชุดนี้มาจากตัวนับรุ่นก่อน ให้เปิดโหมดพัฒนาหรือสั่ง npm run stats:lines แล้วจะนับให้ครบ</div>
      </div>
    );
  const rows = versionRows(st);
  const lastVer = rows.find((r) => !r.now && !r.first);
  const kinds = kindRows(fs, f, lastVer?.i ?? 0, dark);
  const ratio = f.metric === "ratio";
  const splitAt = st.points.findIndex((p) => p.d.slice(0, 10) >= SPLIT_DAY),
    splitY = chart.total[splitAt];
  const u = UNIT[f.metric];
  const reset = () => {
    ff.reset();
    s.z.reset();
    s.pickMonth("all");
  };
  return (
    <div className="fst" data-files-view={f.metric}>
      <FileBar ff={ff} s={s} list={kinds} onReset={reset} onCopy={() => setCopyOpen(true)} />
      <FileStrip st={st} fs={fs} ff={ff} s={s} on={on} onReset={reset} />
      <div className="fst-graph">
        <FileLegend
          rows={kinds}
          view={f.view}
          off={f.off[f.view]}
          side={ratio ? "right" : "left"}
          onFocus={setFocus}
          onToggle={ff.toggle}
        >
          <KindPanel ff={ff} list={kinds} float onFocus={setFocus} />
        </FileLegend>
        <LineChart
          pts={chartPoints(st)}
          series={chart.series}
          total={chart.total}
          shape={ratio ? "line" : "area"}
          stars={
            ratio && splitAt > 0 && splitY != null
              ? [{ i: splitAt, at: "split", label: "แบ่งไฟล์รอบใหญ่", y: splitY }]
              : []
          }
          dark={dark}
          z={s.z}
          bare
          focus={focus}
          name={u.name}
          unit={u.unit}
          totalName={u.total}
          show={(v) => fmtMetric(v, f.metric)}
          tick={f.metric === "size" ? (v) => `${fmt(v)} MB` : undefined}
        />
        {!chart.series.length && (
          <div className="fst-none small" data-lines-nogroup>
            {picked(fs, f, "files").length
              ? "ชนิดที่เลือกไว้ไม่ใช่โค้ด จึงไม่มีบรรทัดต่อไฟล์ให้วาด"
              : "ยังไม่ได้เลือกชนิดไฟล์ กดชื่อชนิดบนกราฟเพื่อใส่กลับ"}
          </div>
        )}
      </div>
      <div className="fst-two">
        <KindPanel ff={ff} list={kinds} onFocus={setFocus} />
        <FileLongest fs={fs} f={f} groups={st.groups} dark={dark} />
      </div>
      <FileTable st={st} fs={fs} rows={rows} shown={s.rowsIn(rows)} f={f} />
      <LineCopyDialog
        title="ข้อความสรุปจำนวนไฟล์"
        parts={FILE_PARTS}
        start={FILE_PICKS}
        store="files-copy"
        build={(pick) => fileText(st, fs, pick)}
        open={copyOpen}
        onClose={() => setCopyOpen(false)}
      />
    </div>
  );
}
