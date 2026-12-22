/* หัวข้อบรรทัดโค้ดในหน้าตั้งค่า ไว้ดูเล่นว่าแต่ละรุ่นโค้ดโตขึ้นเท่าไหร่ (BUGS ข้อ 160 · docs/PLAN-2026-11-27-นับบรรทัด.md)
   ตัวเลขสรุป ตัวกรอง กราฟทุก commit และตารางทุกรุ่น · ข้อมูลอยู่ lineData คำนวณอยู่ lineCalc กราฟอยู่ LineChart
   การ์ด LineTiles แถบสัดส่วน LineSplit แถวตัวกรอง LineFilters ตาราง LineTable · ค่าตัวกรองอยู่ useLineFilter ช่วงเวลาอยู่ useLineSpan */
import SecCard from "../SecCard";
import { useState } from "react";
import InfoTip from "../../../components/InfoTip";
import { IcLines } from "../../../components/icons";
import LineCopyDialog from "./LineCopyDialog";
import FmtDialog from "./FmtDialog";
import { fmtDone } from "./fmtData";
import LineFilters from "./LineFilters";
import LineSplit from "./LineSplit";
import LineTable from "./LineTable";
import LineTiles from "./LineTiles";
import { usePageActive } from "../../../lib/pageActive";
import type { SetOpen } from "../setCtx";
import LineChart from "./LineChart";
import { STATS, darkBg, type LineStats } from "./lineData";
import { kindsOf, versionRows } from "./lineCalc";
import { LINES_TIP } from "./lineTips";
import { useLineFilter, type LineFilterState } from "./useLineFilter";
import { useLineSpan } from "./useLineSpan";

export default function SetLines({ pg }: { pg: SetOpen }) {
  const { sec } = pg;
  // หน้าตั้งค่าเปิดอยู่บนจอไหม ไปหน้าอื่นแล้วกลับมา ตัวเลขการ์ดวิ่งใหม่ (BUGS ข้อ 227.3)
  const pageOn = usePageActive();
  const st = STATS?.ok && STATS.points.length ? STATS : null;
  const f = useLineFilter(st?.groups ?? []);
  // หน้าต่างข้อความไว้คัดลอก (BUGS ข้อ 166)
  const [copyOpen, setCopyOpen] = useState(false);
  // แดชบอร์ดไฟล์ที่จัดบรรทัดแล้ว (BUGS ข้อ 697)
  const [fmtOpen, setFmtOpen] = useState(false);
  // data-keepcolor ตัวแปลงโทนไม่เปลี่ยนสีกลุ่มที่เขียนในโค้ด (สีเป็นเนื้อหาของกราฟ มีชุดของพื้นมืดเอง) ส่วนพื้นกับปุ่มยังตามโทนผ่านตัวแปร
  return (
    <SecCard id="lines" sec={sec} data-keepcolor>
      {/* คำอธิบายต่อท้ายหัวข้อในแถบเดียวกัน (BUGS ข้อ 219) */}
      <h3 style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span>
          บรรทัดโค้ด <InfoTip title="บรรทัดโค้ดนับอะไรบ้าง" tip={LINES_TIP} />
        </span>
        <span className="small lst-hdesc" data-lines-desc>
          ทุกบรรทัดของโปรแกรม Medikammer นับเองทุกครั้งที่สร้างโปรแกรม ย้อนไปถึงวันแรกที่เริ่มเขียน
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-sm lst-fmtbtn"
          onClick={() => setFmtOpen(true)}
          title="ดูว่าไฟล์ไหนจัดบรรทัดแล้ว ทั้งฝั่ง Rust หน้าจอ และสคริปต์"
          data-fmt-open
        >
          <IcLines size={14} />
          ไฟล์ที่จัดบรรทัดแล้ว ({fmtDone})
        </button>
      </h3>
      <FmtDialog open={fmtOpen} onClose={() => setFmtOpen(false)} />
      {!st ? (
        <div className="lst-empty" data-lines-empty>
          <b>ยังไม่มีตัวเลข</b>
          <div className="small">
            {STATS?.why
              ? `นับไม่สำเร็จเพราะ${STATS.why}`
              : "ตัวนับยังไม่ได้รัน ซึ่งจะรันเองตอนเปิดโหมดพัฒนาหรือสร้างโปรแกรม หรือสั่ง npm run stats:lines เอง"}
          </div>
        </div>
      ) : (
        <Body st={st} f={f} on={sec === "lines" && pageOn} onCopy={() => setCopyOpen(true)} />
      )}
      {st && <LineCopyDialog st={st} open={copyOpen} onClose={() => setCopyOpen(false)} />}
    </SecCard>
  );
}

type BodyProps = { st: LineStats; f: LineFilterState; on: boolean; onCopy: () => void };

function Body({ st, f, on, onCopy }: BodyProps) {
  const { filter } = f;
  const s = useLineSpan(st);
  const dark = darkBg();
  const rows = versionRows(st);
  const vers = rows.filter((r) => !r.now && !r.first);
  const cur = rows[0];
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
          <LineSplit ks={kindsOf(cur.n, filter.groups)} dark={dark} />
          <LineFilters st={st} cur={cur} f={f} s={s} dark={dark} onCopy={onCopy} />
        </div>
      </div>

      {!filter.groups.length && (
        <div className="small lst-nogroup" data-lines-nogroup>
          ยังไม่ได้เลือกกลุ่มที่นับ กดปุ่มส่วนที่นับแล้วติ๊กกลุ่ม
        </div>
      )}
      <LineChart
        points={st.points}
        now={st.now ? { d: st.now.d, v: st.now.v, vm: 0, s: "", n: st.now.n, now: true } : undefined}
        groups={st.groups}
        filter={filter}
        stack={f.stack}
        dark={dark}
        z={s.z}
      />
      <LineTable st={st} rows={rows} shown={s.rowsIn(rows)} filter={filter} />
    </>
  );
}
