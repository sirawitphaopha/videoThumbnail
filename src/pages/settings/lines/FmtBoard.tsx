/* เนื้อในของแต่ละแท็บในหน้าต่างไฟล์ที่จัดบรรทัดแล้ว (แยกจาก FmtDialog.tsx BUGS ข้อ 726.1)
   ตัวเลขสรุป แถบแยกตามโฟลเดอร์ กราฟสะสม และรายชื่อไฟล์ · กดชื่อโฟลเดอร์กรองรายชื่อข้างล่าง */
import { useMemo, useState } from "react";
import SearchBox from "../../../components/SearchBox";
import { Seg } from "../../../components/ui";
import FmtSteps from "./FmtSteps";
import type { FmtSide } from "./fmtData";
import { fmt, thDate } from "./lineCalc";

type Show = "done" | "todo" | "all";
const SHOWS: { value: Show; label: string }[] = [
  { value: "done", label: "จัดแล้ว" },
  { value: "todo", label: "ยังไม่จัด" },
  { value: "all", label: "ทั้งหมด" },
];
const pctText = (a: number, b: number) => `${Math.round((a / Math.max(1, b)) * 1000) / 10}%`;

export default function FmtBoard({ side }: { side: FmtSide }) {
  const { rows, done, dirOf, dirNames } = side;
  const [show, setShow] = useState<Show>("done");
  const [dir, setDir] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const dirs = useMemo(() => {
    const m = new Map<string, { done: number; all: number }>();
    for (const r of rows) {
      const d = dirOf(r.f);
      const x = m.get(d) ?? { done: 0, all: 0 };
      x.all++;
      if (r.at) x.done++;
      m.set(d, x);
    }
    const list = [...m].map(([name, x]) => ({ name, ...x }));
    return list.sort((a, b) => b.done / b.all - a.done / a.all || b.all - a.all);
  }, [rows, dirOf]);
  const lines = rows.reduce((s, r) => s + (r.at ? r.n : 0), 0);
  const allLines = rows.reduce((s, r) => s + r.n, 0);
  const last = rows.reduce((s, r) => (r.at && r.at > s ? r.at : s), "");
  const words = q.trim().toLowerCase();
  const list = rows
    .filter((r) => (show === "all" || !!r.at === (show === "done")) && (!dir || dirOf(r.f) === dir))
    .filter((r) => !words || r.f.toLowerCase().includes(words))
    .sort((a, b) => (b.at ?? "").localeCompare(a.at ?? "") || a.f.localeCompare(b.f));
  return (
    <>
      <div className="fmb-tiles">
        <div className="lst-tile" data-fmt-done>
          <span>จัดแล้ว</span>
          <b>{fmt(done)} ไฟล์</b>
          <em>จากทั้งหมด {fmt(rows.length)} ไฟล์</em>
        </div>
        <div className="lst-tile">
          <span>คืบหน้า</span>
          <b>{pctText(done, rows.length)}</b>
          <em>เหลืออีก {fmt(rows.length - done)} ไฟล์</em>
        </div>
        <div className="lst-tile">
          <span>บรรทัดที่จัดแล้ว</span>
          <b>{fmt(lines)}</b>
          <em>จาก {fmt(allLines)} บรรทัด</em>
        </div>
        <div className="lst-tile">
          <span>จัดล่าสุด</span>
          <b>{last ? thDate(last) : "ยังไม่เคย"}</b>
          <em>{last ? `${fmt(rows.filter((r) => r.at === last).length)} ไฟล์ในวันนั้น` : ""}</em>
        </div>
      </div>
      <div className="fmb-two">
        <section>
          <h4>
            แยกตามโฟลเดอร์ <span className="small">กดเพื่อดูเฉพาะโฟลเดอร์นั้น</span>
          </h4>
          <div className="fmb-bars">
            {dirs.map((d) => (
              <button
                key={d.name}
                type="button"
                className={"fmb-row" + (dir === d.name ? " on" : "")}
                aria-pressed={dir === d.name}
                onClick={() => setDir(dir === d.name ? null : d.name)}
                title={`${d.name} จัดแล้ว ${d.done} จาก ${d.all} ไฟล์ ${pctText(d.done, d.all)}`}
                data-fmt-dir={d.name}
              >
                <span className="fmb-name">
                  {d.name.replace("pages/", "")}
                  <em>{dirNames[d.name] ?? ""}</em>
                </span>
                <span className="fmb-track">
                  <i style={{ width: `${(d.done / d.all) * 100}%` }} />
                </span>
                <span className="fmb-num">
                  {d.done} จาก {d.all}
                </span>
              </button>
            ))}
          </div>
        </section>
        <section>
          <h4>จำนวนไฟล์ที่จัดแล้วสะสม</h4>
          <FmtSteps rows={rows} />
        </section>
      </div>
      <div className="fmb-bar">
        <Seg label="ไฟล์ที่แสดง" value={show} onChange={setShow} options={SHOWS} />
        <SearchBox value={q} onChange={setQ} placeholder="ค้นชื่อไฟล์" label="ค้นชื่อไฟล์" />
        <span className="small" data-fmt-count>
          {fmt(list.length)} ไฟล์{dir ? ` ในโฟลเดอร์ ${dir}` : ""}
        </span>
      </div>
      <div className="lst-tablewrap fmb-list">
        <table className="lst-table">
          <thead>
            <tr>
              <th>ไฟล์</th>
              <th className="num">บรรทัด</th>
              <th>วันที่จัด</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.f} data-fmt-file={r.f}>
                <td>{r.f}</td>
                <td className="num">{fmt(r.n)}</td>
                <td>{r.at ? thDate(r.at) : "ยังไม่จัด"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <div className="small fmb-none">ไม่มีไฟล์ที่ตรงกับที่เลือก</div>}
      </div>
    </>
  );
}
