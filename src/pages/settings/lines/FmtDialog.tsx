/* หน้าต่างแดชบอร์ดไฟล์ Rust ที่จัดบรรทัดด้วย fmt แล้ว ไว้ดูเล่น (BUGS ข้อ 697)
   ข้อมูลจาก fmtStatus.json ที่ scripts/fmt-status.mjs เขียนหลัง just fmt-edit-fix ทุกครั้ง · กดชื่อโฟลเดอร์กรองรายชื่อข้างล่าง */
import { useMemo, useState } from "react";
import Dialog from "../../../components/Dialog";
import SearchBox from "../../../components/SearchBox";
import { Seg } from "../../../components/ui";
import { IcClose } from "../../../components/icons";
import { fmt, thDate } from "./lineCalc";
import status from "./fmtStatus.json";

type Row = { f: string; n: number; at: string | null };
export const FMT_ROWS = status.files as Row[];
export const fmtDone = FMT_ROWS.filter((r) => r.at).length;

const dirOf = (f: string) => (f.includes("/") ? f.slice(0, f.indexOf("/")) : "ไฟล์หลัก");
const DIR_TH: Record<string, string> = { app: "แกนโปรแกรม", audio: "เสียง", cover: "ปก", grab: "แตกเฟรม", media: "ข้อมูลไฟล์", merge: "รวมไฟล์", ocr: "อ่านซับภาพ", subtitle: "ซับ", video: "ดูหนัง", ไฟล์หลัก: "เปิดโปรแกรม" };
const pctText = (a: number, b: number) => `${Math.round((a / Math.max(1, b)) * 1000) / 10}%`;

export default function FmtDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [show, setShow] = useState<"done" | "todo" | "all">("done");
  const [dir, setDir] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const dirs = useMemo(() => {
    const m = new Map<string, { done: number; all: number }>();
    for (const r of FMT_ROWS) { const d = dirOf(r.f), x = m.get(d) ?? { done: 0, all: 0 }; x.all++; if (r.at) x.done++; m.set(d, x); }
    return [...m].map(([name, x]) => ({ name, ...x })).sort((a, b) => b.done / b.all - a.done / a.all || b.all - a.all);
  }, []);
  const total = FMT_ROWS.length, lines = FMT_ROWS.reduce((s, r) => s + (r.at ? r.n : 0), 0), allLines = FMT_ROWS.reduce((s, r) => s + r.n, 0);
  const last = FMT_ROWS.reduce((s, r) => (r.at && r.at > s ? r.at : s), "");
  const words = q.trim().toLowerCase();
  const list = FMT_ROWS.filter((r) => (show === "all" || !!r.at === (show === "done")) && (!dir || dirOf(r.f) === dir) && (!words || r.f.toLowerCase().includes(words)))
    .sort((a, b) => (b.at ?? "").localeCompare(a.at ?? "") || a.f.localeCompare(b.f));
  return (
    <Dialog open={open} onClose={onClose} kind="menu" width={960} height="min(920px, calc(100vh - 48px))" title="ไฟล์ Rust ที่จัดบรรทัดแล้ว"
      actions={<button type="button" className="btn btn-ghost" onClick={onClose}><IcClose size={14} />ปิด</button>}>
      <div className="fmb" data-fmt-board>
        <div className="fmb-tiles">
          <div className="lst-tile" data-fmt-done><span>จัดแล้ว</span><b>{fmt(fmtDone)} ไฟล์</b><em>จากทั้งหมด {fmt(total)} ไฟล์</em></div>
          <div className="lst-tile"><span>คืบหน้า</span><b>{pctText(fmtDone, total)}</b><em>เหลืออีก {fmt(total - fmtDone)} ไฟล์</em></div>
          <div className="lst-tile"><span>บรรทัดที่จัดแล้ว</span><b>{fmt(lines)}</b><em>จาก {fmt(allLines)} บรรทัด</em></div>
          <div className="lst-tile"><span>จัดล่าสุด</span><b>{last ? thDate(last) : "ยังไม่เคย"}</b><em>{last ? `${fmt(FMT_ROWS.filter((r) => r.at === last).length)} ไฟล์ในวันนั้น` : ""}</em></div>
        </div>
        <div className="fmb-two">
          <section>
            <h4>แยกตามโฟลเดอร์ <span className="small">กดเพื่อดูเฉพาะโฟลเดอร์นั้น</span></h4>
            <div className="fmb-bars">
              {dirs.map((d) => (
                <button key={d.name} type="button" className={"fmb-row" + (dir === d.name ? " on" : "")} aria-pressed={dir === d.name} onClick={() => setDir(dir === d.name ? null : d.name)}
                  title={`${d.name} จัดแล้ว ${d.done} จาก ${d.all} ไฟล์ ${pctText(d.done, d.all)}`} data-fmt-dir={d.name}>
                  <span className="fmb-name">{d.name}<em>{DIR_TH[d.name] ?? ""}</em></span>
                  <span className="fmb-track"><i style={{ width: `${(d.done / d.all) * 100}%` }} /></span>
                  <span className="fmb-num">{d.done} จาก {d.all}</span>
                </button>
              ))}
            </div>
          </section>
          <section>
            <h4>จำนวนไฟล์ที่จัดแล้วสะสม</h4>
            <Steps />
          </section>
        </div>
        <div className="fmb-bar">
          <Seg label="ไฟล์ที่แสดง" value={show} onChange={setShow} options={[{ value: "done", label: "จัดแล้ว" }, { value: "todo", label: "ยังไม่จัด" }, { value: "all", label: "ทั้งหมด" }]} />
          <SearchBox value={q} onChange={setQ} placeholder="ค้นชื่อไฟล์" label="ค้นชื่อไฟล์ Rust" />
          <span className="small" data-fmt-count>{fmt(list.length)} ไฟล์{dir ? ` ในโฟลเดอร์ ${dir}` : ""}</span>
        </div>
        <div className="lst-tablewrap fmb-list">
          <table className="lst-table"><thead><tr><th>ไฟล์</th><th className="num">บรรทัด</th><th>วันที่จัด</th></tr></thead>
            <tbody>{list.map((r) => <tr key={r.f} data-fmt-file={r.f}><td>{r.f}</td><td className="num">{fmt(r.n)}</td><td>{r.at ? thDate(r.at) : "ยังไม่จัด"}</td></tr>)}</tbody></table>
          {!list.length && <div className="small fmb-none">ไม่มีไฟล์ที่ตรงกับที่เลือก</div>}
        </div>
      </div>
    </Dialog>
  );
}

const W = 420, H = 250, L = 34, R = 14, T = 14, B = 28;

/** กราฟขั้นบันได จำนวนไฟล์สะสมตามวันที่จัด · ชี้แล้วบอกวันที่กับจำนวน */
function Steps() {
  const [at, setAt] = useState<number | null>(null);
  const pts = useMemo(() => {
    const per = new Map<string, number>();
    for (const r of FMT_ROWS) if (r.at) per.set(r.at, (per.get(r.at) ?? 0) + 1);
    let sum = 0;
    return [...per].sort(([a], [b]) => a.localeCompare(b)).map(([d, n]) => ({ d, n, sum: (sum += n), t: Date.parse(d) }));
  }, []);
  if (!pts.length) return <div className="small fmb-none">ยังไม่มีไฟล์ที่จัดแล้ว</div>;
  const day = 86_400_000, t0 = pts[0].t - day, t1 = pts[pts.length - 1].t, top = Math.ceil(pts[pts.length - 1].sum / 5) * 5;
  const x = (t: number) => L + ((t - t0) / Math.max(day, t1 - t0)) * (W - L - R), y = (n: number) => H - B - (n / top) * (H - T - B);
  const path = `M${x(t0)} ${y(0)}` + pts.map((p, i) => `H${x(p.t)}V${y(p.sum)}` + (i === pts.length - 1 ? "" : "")).join("");
  const near = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
    setAt(pts.reduce((k, p, i) => (Math.abs(x(p.t) - px) < Math.abs(x(pts[k].t) - px) ? i : k), 0));
  };
  const p = at == null ? null : pts[at];
  return (
    <div className="fmb-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`จัดแล้วสะสม ${pts[pts.length - 1].sum} ไฟล์`} onMouseMove={near} onMouseLeave={() => setAt(null)} data-fmt-chart>
        {[0, top / 2, top].map((n) => <g key={n}><line x1={L} x2={W - R} y1={y(n)} y2={y(n)} className="fmb-grid" /><text x={L - 6} y={y(n) + 4} textAnchor="end">{Math.round(n)}</text></g>)}
        <path d={`${path}V${y(0)}Z`} className="fmb-area" />
        <path d={path} className="fmb-line" />
        {p && <line x1={x(p.t)} x2={x(p.t)} y1={T} y2={H - B} className="fmb-cross" />}
        {pts.map((q, i) => <circle key={q.d} cx={x(q.t)} cy={y(q.sum)} r={at === i ? 6 : 4.5} className="fmb-dot" />)}
        <text x={x(pts[0].t)} y={H - 8} textAnchor={pts.length > 1 ? "start" : "middle"}>{thDate(pts[0].d)}</text>
        {pts.length > 1 && <text x={W - R} y={H - 8} textAnchor="end">{thDate(pts[pts.length - 1].d)}</text>}
      </svg>
      {p && <div className="fmb-tip" style={{ left: `${Math.min(80, Math.max(20, (x(p.t) / W) * 100))}%` }} role="tooltip" data-fmt-tip><b>{fmt(p.sum)} ไฟล์</b><span>{thDate(p.d)} เพิ่ม {p.n} ไฟล์</span></div>}
    </div>
  );
}
