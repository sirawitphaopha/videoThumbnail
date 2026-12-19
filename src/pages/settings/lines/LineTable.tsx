/* ตารางทุกรุ่นของหน้าบรรทัดโค้ด กดกางดู commit ย่อยได้ (แยกจาก SetLines.tsx BUGS ข้อ 726) */
import { Fragment, useState } from "react";
import InfoTip from "../../../components/InfoTip";
import { IcChevronDown } from "../../../components/icons";
import { fillTip, tip } from "../../../lib/tips";
import {
  cntOf,
  commitsOf,
  delta,
  filesOf,
  fmt,
  kindsOf,
  signed,
  thDate,
  totalOf,
  type Filter,
  type Row,
} from "./lineCalc";
import { KIND_NAMES, shownVer, type LineStats } from "./lineData";

/** rows ทุกแถว ใช้หารุ่นก่อนหน้า · shown เฉพาะแถวในช่วงเวลาที่เลือก */
type Props = { st: LineStats; rows: Row[]; shown: Row[]; filter: Filter };

export default function LineTable({ st, rows, shown, filter }: Props) {
  // คอลัมน์หน้าจอกับ Rust ขึ้นเฉพาะกลุ่มที่เลือกนับอยู่ (BUGS ข้อ 215)
  const gcols = (["ui", "rust"] as const).filter((g) => filter.groups.includes(g));
  // แถวรุ่นที่กางดู commit ย่อยอยู่ (BUGS ข้อ 209)
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  const toggleRow = (k: string) =>
    setOpened((o) => {
      const n = new Set(o);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  return (
    <div className="lst-tablewrap">
      <table className="lst-table" data-lines-table>
        <thead>
          <tr>
            <th>รุ่น</th>
            <th>วันที่</th>
            <th className="num">บรรทัด</th>
            <th className="num">เพิ่มจากรุ่นก่อน</th>
            {gcols.map((g) => (
              <th key={g} className="num" data-lines-gcol={g}>
                {st.groups.find((x) => x.id === g)?.name ?? g}
              </th>
            ))}
            {([0, 1, 2] as const)
              .filter((k) => filter.kinds[k])
              .map((k) => (
                <th key={k} className="num">
                  {KIND_NAMES[k]}
                </th>
              ))}
            <th className="num">ไฟล์</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => {
            const i = rows.indexOf(r);
            const older = rows[i + 1];
            const t = totalOf(r.n, filter);
            const ks2 = kindsOf(r.n, filter.groups);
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
                    {canOpen ? (
                      <button
                        type="button"
                        className={"lst-open" + (isOpen ? " on" : "")}
                        aria-expanded={isOpen}
                        aria-label={`${isOpen ? "หุบ" : "กาง"} commit ย่อย ${subs.length} ตัว`}
                        title={`${isOpen ? "หุบ" : "ดู"} commit ย่อย ${subs.length} ตัว`}
                        onClick={() => toggleRow(r.key)}
                        data-lines-open={r.key}
                      >
                        <IcChevronDown size={14} stroke="currentColor" />
                      </button>
                    ) : (
                      <span className="lst-open-sp" />
                    )}
                    {r.now ? (
                      <>
                        <b>ตอนนี้</b> <span className="small">ยังไม่ขึ้นรุ่น</span>
                      </>
                    ) : r.first ? (
                      <>
                        {shownVer(r.label)} <span className="small">เริ่มโปรเจกต์</span>
                      </>
                    ) : (
                      <b>{shownVer(r.label)}</b>
                    )}
                  </td>
                  <td>{thDate(r.date)}</td>
                  <td className="num">{fmt(t)}</td>
                  <td className={"num " + (older ? delta(t - totalOf(older.n, filter)) : "")}>
                    {older ? signed(t - totalOf(older.n, filter)) : "–"}
                  </td>
                  {gcols.map((g) => (
                    <GCell key={g} v={cntOf(r.n[g], filter)} prev={older ? cntOf(older.n[g], filter) : null} />
                  ))}
                  {([0, 1, 2] as const)
                    .filter((k) => filter.kinds[k])
                    .map((k) => (
                      <td key={k} className="num">
                        {fmt(ks2[k])}
                      </td>
                    ))}
                  <td className="num">{fmt(filesOf(r.n, filter.groups))}</td>
                </tr>
                {isOpen &&
                  subs.map((j) => {
                    const p = st.points[j],
                      prev = st.points[j - 1];
                    const tt = totalOf(p.n, filter);
                    const kk = kindsOf(p.n, filter.groups);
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
                        <td className="num">{fmt(tt)}</td>
                        <td className={"num " + (prev ? delta(tt - totalOf(prev.n, filter)) : "")}>
                          {prev ? signed(tt - totalOf(prev.n, filter)) : "–"}
                        </td>
                        {gcols.map((g) => (
                          <GCell key={g} v={cntOf(p.n[g], filter)} prev={prev ? cntOf(prev.n[g], filter) : null} />
                        ))}
                        {([0, 1, 2] as const)
                          .filter((k) => filter.kinds[k])
                          .map((k) => (
                            <td key={k} className="num">
                              {fmt(kk[k])}
                            </td>
                          ))}
                        <td className="num">{fmt(filesOf(p.n, filter.groups))}</td>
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

/** ช่องจำนวนบรรทัดของกลุ่ม พร้อมจำนวนที่เพิ่มจากแถวก่อนตัวเล็กใต้ (BUGS ข้อ 215) */
function GCell({ v, prev }: { v: number; prev: number | null }) {
  const d = prev == null ? null : v - prev;
  return (
    <td className="num lst-gc">
      {fmt(v)}
      {d != null && <span className={"lst-gd " + delta(d)}>{signed(d)}</span>}
    </td>
  );
}
