/* ตารางทุกรุ่น กดกางดู commit ย่อยได้ ใช้ทั้งหน้าบรรทัดและหน้าไฟล์ (แยกจาก LineTable.tsx BUGS ข้อ 1178)
   ช่องรุ่นกับวันที่เหมือนกันทุกหน้า ช่องตัวเลขแต่ละหน้าส่งมาเองทาง cols */
import { Fragment, useState, type ReactNode } from "react";
import InfoTip from "../../../components/InfoTip";
import { IcChevronDown } from "../../../components/icons";
import { fillTip, tip } from "../../../lib/tips";
import { commitsOf, thDate, type Row } from "./lineCalc";
import { shownVer, type LineStats } from "./lineData";

/** at ลำดับจุดในข้อมูล จุดสุดท้ายคือตอนนี้ · prev จุดที่ใช้เทียบ แถวแรกของโปรเจกต์ไม่มี */
export type VerCol = {
  key: string;
  head: ReactNode;
  /** คอลัมน์ของกลุ่ม มีจำนวนที่เพิ่มตัวเล็กต่อท้าย */ gcol?: boolean;
  tone?: (at: number, prev: number | null) => string;
  cell: (at: number, prev: number | null) => ReactNode;
};
/** rows ทุกแถว ใช้หารุ่นก่อนหน้า · shown เฉพาะแถวในช่วงเวลาที่เลือก */
type Props = { st: LineStats; rows: Row[]; shown: Row[]; cols: VerCol[] };

export default function VerTable({ st, rows, shown, cols }: Props) {
  // แถวรุ่นที่กางดู commit ย่อยอยู่ (BUGS ข้อ 209)
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  const toggleRow = (k: string) =>
    setOpened((o) => {
      const n = new Set(o);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const at = (r: Row) => (r.now ? st.points.length : (r.i ?? 0));
  const cells = (i: number, prev: number | null) =>
    cols.map((c) => (
      <td key={c.key} className={"num" + (c.gcol ? " lst-gc" : "") + (c.tone ? " " + c.tone(i, prev) : "")}>
        {c.cell(i, prev)}
      </td>
    ));
  return (
    <div className="lst-tablewrap">
      <table className="lst-table" data-lines-table>
        <thead>
          <tr>
            <th>รุ่น</th>
            <th>วันที่</th>
            {cols.map((c) => (
              <th key={c.key} className="num" data-lines-gcol={c.gcol ? c.key : undefined}>
                {c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => {
            const i = rows.indexOf(r);
            const older = rows[i + 1];
            const subs = commitsOf(st, rows, i);
            const canOpen = subs.length > (r.now ? 0 : 1);
            const isOpen = canOpen && opened.has(r.key);
            return (
              <Fragment key={r.key}>
                <tr
                  className={r.now ? "now" : ""}
                  data-lines-row={r.now ? "now" : r.first ? "first" : shownVer(r.label)}
                >
                  <td>
                    <OpenBtn row={r} subs={subs.length} can={canOpen} open={isOpen} onToggle={() => toggleRow(r.key)} />
                    <VerName row={r} />
                  </td>
                  <td>{thDate(r.date)}</td>
                  {cells(at(r), older ? at(older) : null)}
                </tr>
                {isOpen &&
                  subs.map((j) => {
                    const p = st.points[j];
                    if (!p) return null;
                    return (
                      <tr key={p.h} className="sub" data-lines-sub={p.h}>
                        <td>
                          <span className="lst-hash">
                            <span className="lst-hid">{p.h.slice(0, 7)}</span>
                            <InfoTip
                              title={`commit ${p.h.slice(0, 7)}`}
                              tip={fillTip(tip("SetLines.commit"), {
                                hash: p.h.slice(0, 7),
                                message: p.s.replace(/\s*·\s*/g, ", "),
                              })}
                              noAbbr
                              plain
                            />
                          </span>
                        </td>
                        <td>
                          {thDate(p.d)} <span className="small">{p.d.slice(11, 16)} น.</span>
                        </td>
                        {cells(j, j > 0 ? j - 1 : null)}
                      </tr>
                    );
                  })}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** ปุ่มกาง commit ย่อย · แถวที่ไม่มีให้กางเว้นที่ไว้ ชื่อรุ่นจะได้ตรงแนวเดียวกัน */
function OpenBtn(p: { row: Row; subs: number; can: boolean; open: boolean; onToggle: () => void }) {
  if (!p.can) return <span className="lst-open-sp" />;
  return (
    <button
      type="button"
      className={"lst-open" + (p.open ? " on" : "")}
      aria-expanded={p.open}
      aria-label={`${p.open ? "หุบ" : "กาง"} commit ย่อย ${p.subs} ตัว`}
      title={`${p.open ? "หุบ" : "ดู"} commit ย่อย ${p.subs} ตัว`}
      onClick={p.onToggle}
      data-lines-open={p.row.key}
    >
      <IcChevronDown size={14} stroke="currentColor" />
    </button>
  );
}

function VerName({ row }: { row: Row }) {
  if (row.now)
    return (
      <>
        <b>ตอนนี้</b> <span className="small">ยังไม่ขึ้นรุ่น</span>
      </>
    );
  if (row.first)
    return (
      <>
        {shownVer(row.label)} <span className="small">เริ่มโปรเจกต์</span>
      </>
    );
  return <b>{shownVer(row.label)}</b>;
}

/** ตัวเลขของกลุ่ม พร้อมจำนวนที่เพิ่มจากแถวก่อนตัวเล็กต่อท้าย (BUGS ข้อ 215) */
export function Grown({ text, diff, tone }: { text: string; diff: string | null; tone: string }) {
  return (
    <>
      {text}
      {diff != null && <span className={"lst-gd " + tone}>{diff}</span>}
    </>
  );
}
