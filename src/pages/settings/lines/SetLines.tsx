/* หัวข้อบรรทัดโค้ดในหน้าตั้งค่า ไว้ดูเล่นว่าแต่ละรุ่นโค้ดโตขึ้นเท่าไหร่ (BUGS ข้อ 160 · docs/PLAN-2026-11-27-นับบรรทัด.md)
   ตัวเลขสรุป ตัวกรอง กราฟทุก commit และตารางทุกรุ่น · ข้อมูลอยู่ lineData คำนวณอยู่ lineCalc กราฟอยู่ LineChart ตัวกรองอยู่ useLineFilter */
import { Fragment, useEffect, useRef, useState } from "react";
import InfoTip from "../../../components/InfoTip";
import { IcChevronDown, IcCopy, IcLayers, IcLines } from "../../../components/icons";
import ClearAllBtn, { SelectAllBtn } from "../../../components/ClearAllBtn";
import LineCopyDialog from "./LineCopyDialog";
import FmtDialog, { fmtDone } from "./FmtDialog";
import LineFilterPop from "./LineFilterPop";
import CountUp from "./CountUp";
import { usePageActive } from "../../../lib/pageActive";
import Dropdown from "../../../components/Dropdown";
import LineZoomBar from "./LineZoomBar";
import { useLineZoom } from "./useLineZoom";
import { Seg } from "../../../components/ui";
import type { SetOpen } from "../setCtx";
import LineChart from "./LineChart";
import { KIND_NAMES, STATS, darkBg, groupColor, kindColor, shownVer, type GroupId } from "./lineData";
import { cntOf, commitsOf, filesOf, fmt, kindsOf, signed, thDate, totalOf, versionRows } from "./lineCalc";
import { KINDS_TIP, LINES_TIP } from "./lineTips";
import { useLineFilter, type Preset } from "./useLineFilter";
import { fillTip, tip } from "../../../lib/tips";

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
    <div className="setcard" data-setcard="lines" data-keepcolor hidden={sec !== "lines"}>
      {/* คำอธิบายต่อท้ายหัวข้อในแถบเดียวกัน (BUGS ข้อ 219) */}
      <h3 style={{ display: "flex", alignItems: "center", gap: 10 }}><span>บรรทัดโค้ด <InfoTip title="บรรทัดโค้ดนับอะไรบ้าง" tip={LINES_TIP} /></span><span className="small lst-hdesc" data-lines-desc>ทุกบรรทัดของโปรแกรม Medikammer นับเองทุกครั้งที่สร้างโปรแกรม ย้อนไปถึงวันแรกที่เริ่มเขียน</span>
        <button type="button" className="btn btn-ghost btn-sm" style={{ margin: "-4px 0 -4px auto", flex: "none" }} onClick={() => setFmtOpen(true)} title="ดูว่าไฟล์ Rust ไหนจัดบรรทัดด้วย fmt แล้ว" data-fmt-open><IcLines size={14} />ไฟล์ที่จัดบรรทัดแล้ว ({fmtDone})</button></h3>
      <FmtDialog open={fmtOpen} onClose={() => setFmtOpen(false)} />
      {!st ? <div className="lst-empty" data-lines-empty>
        <b>ยังไม่มีตัวเลข</b>
        <div className="small">{STATS?.why ? `นับไม่สำเร็จเพราะ${STATS.why}` : "ตัวนับยังไม่ได้รัน ซึ่งจะรันเองตอนเปิดโหมดพัฒนาหรือสร้างโปรแกรม หรือสั่ง npm run stats:lines เอง"}</div>
      </div> : <Body st={st} f={f} on={sec === "lines" && pageOn} onCopy={() => setCopyOpen(true)} />}
      {st && <LineCopyDialog st={st} open={copyOpen} onClose={() => setCopyOpen(false)} />}
    </div>
  );
}

function Body({ st, f, on, onCopy }: { st: NonNullable<typeof STATS>; f: ReturnType<typeof useLineFilter>; on: boolean; onCopy: () => void }) {
  const { filter } = f;
  const [hk, setHk] = useState<0 | 1 | 2 | null>(null);
  // คอลัมน์หน้าจอกับ Rust ขึ้นเฉพาะกลุ่มที่เลือกนับอยู่ (BUGS ข้อ 215)
  const gcols = (["ui", "rust"] as const).filter((g) => filter.groups.includes(g));
  // ช่วงซูมของกราฟอยู่ระดับหน้า แถวซูมวางได้ทั้งในแถวตัวกรองและเหนือกราฟ (BUGS ข้อ 214.3)
  const z = useLineZoom(st.points.length + (st.now ? 1 : 0));
  // ตัวกรองเดือน เลือกแล้วกราฟซูมไปเฉพาะ commit ของเดือนนั้น ตารางเหลือรุ่นของเดือนนั้น (BUGS ข้อ 232 พี่กันสั่ง "เพิ่มเเถวตัวกรองอีกอัน คือตามเดือนหน่อย")
  const [month, setMonth] = useState("all");
  const allDates = [...st.points.map((p) => p.d), ...(st.now ? [st.now.d] : [])];
  const months = [...new Set(allDates.map((d) => d.slice(0, 7)))];
  const monthName = (m: string) => { const [y, mm] = m.split("-").map(Number); return `${thDate(`${y}-${String(mm).padStart(2, "0")}-01`).replace(/^1 /, "")} ${y + 543}`; };
  // ช่วงเวลาลัด ทั้งหมด วันนี้ 7 วัน 30 วัน ตั้งแต่รุ่นล่าสุด นับจากวันล่าสุดที่มี commit (BUGS ข้อ 232.1 พี่กันสั่ง "เพิ่มปุ่มอื่นๆเกี่ยวกับการกรองเวลาหน่อย")
  // month เก็บได้ทั้งเดือน YYYY-MM และช่วงลัด · ช่วงคือวันแรกถึงวันสุดท้ายแบบ YYYY-MM-DD เทียบเป็นข้อความได้
  const lastDay = allDates[allDates.length - 1]?.slice(0, 10) ?? "";
  const dayBack = (n: number) => { const d = new Date(lastDay + "T00:00:00"); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  // ตั้งแต่รุ่นล่าสุดนับจาก commit ของรุ่นล่าสุด ไม่นับจากวันที่ รุ่นก่อนหน้าที่ออกวันเดียวกันจะได้ไม่ติดมา
  const lastVmIdx = st.points.map((q) => q.vm).lastIndexOf(1);
  const sinceVer = lastVmIdx >= 0 ? st.points[lastVmIdx].d.slice(0, 10) : "";
  const span = (k: string): [string, string] | null =>
    k === "all" ? null : k === "today" ? [lastDay, lastDay] : k === "7d" ? [dayBack(6), lastDay] : k === "30d" ? [dayBack(29), lastDay] : k === "since" ? [sinceVer, lastDay] : [k + "-01", k + "-31"];
  const inSpan = (d: string, k: string) => { const r = span(k); const x = d.slice(0, 10); return !r || (x >= r[0] && x <= r[1]); };
  // ซูมหรือลากกราฟเองจนช่วงที่เห็นไม่ตรงกับที่ปุ่มตั้งไว้ ปล่อยปุ่มกรองกลับเป็นทั้งหมด (BUGS ข้อ 232.4 พี่กันว่า "พอเราขยายกราฟคืน ปุ่มกรองนี้จะหายไปเองนะ")
  const picked = useRef<{ fresh: boolean; a: number; b: number }>({ fresh: false, a: 0, b: 0 });
  useEffect(() => {
    const p = picked.current;
    if (p.fresh) { picked.current = { fresh: false, a: z.a, b: z.b }; return; }
    if (month !== "all" && (Math.abs(z.a - p.a) > 0.01 || Math.abs(z.b - p.b) > 0.01)) setMonth("all");
  }, [z.a, z.b, month]);
  const pickMonth = (m: string) => {
    picked.current = { ...picked.current, fresh: true };
    setMonth(m);
    if (m === "all") { z.showRange(0, z.full); return; }
    const idx = allDates.map((d, i) => ((m === "since" ? i >= lastVmIdx : inSpan(d, m)) ? i : -1)).filter((i) => i >= 0);
    if (idx.length) z.showRange(idx[0], idx[idx.length - 1]);
  };
  // แถวรุ่นที่กางดู commit ย่อยอยู่ (BUGS ข้อ 209)
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  const toggleRow = (k: string) => setOpened((o) => { const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const dark = darkBg();
  const rows = versionRows(st);
  const shownRows = month === "all" ? rows : month === "since" ? rows.filter((r) => r.now || (r.i ?? -1) >= lastVmIdx) : rows.filter((r) => inSpan(r.date, month));
  const nowRow = rows[0].now ? rows[0] : null;
  const vers = rows.filter((r) => !r.now && !r.first);
  const cur = nowRow ?? rows[0];
  const total = totalOf(cur.n, filter);
  const lastV = vers[0], prevV = vers[1];
  const ks = kindsOf(cur.n, filter.groups);
  const ksum = ks[0] + ks[1] + ks[2] || 1;
  const live = st.groups.filter((g) => g.live).map((g) => g.name).join(" ");
  // ชื่อปุ่มบอกว่าใช้ทำอะไร ไม่ใช้คำในโค้ด นับไม่ครบทุกส่วนต่อท้ายว่านับบางส่วน (BUGS ข้อ 205.4.1)
  const allOn = filter.groups.length === st.groups.length && filter.kinds.every(Boolean);
  const filterLabel = "ส่วนที่นับ"; // นับบางส่วนบอกด้วยจุดสีที่ปุ่ม ชื่อไม่ยาวขึ้น แถวไม่ตกบรรทัด (BUGS ข้อ 205.4.2)
  return (
    <>
      {/* การ์ดซ้าย แถบสัดส่วน คำอธิบายสี และแถวตัวกรองอยู่คอลัมน์ขวา การ์ดสูงตามเนื้อ ระยะเดิม (BUGS ข้อ 205 205.1 205.2) */}
      <div className="lst-head">
      <div className="lst-tiles">
        <div className="lst-tile" data-lines-total><span>ตอนนี้ทั้งหมด</span><b className="lst-all"><CountUp on={on} v={total} show={fmt} /></b><em>บรรทัด ใน {fmt(filesOf(cur.n, filter.groups))} ไฟล์</em></div>
        {lastV && <div className="lst-tile" data-lines-since><span>เพิ่มจากรุ่น {shownVer(lastV.label)}</span><b className={delta(total - totalOf(lastV.n, filter))}><CountUp on={on} v={total - totalOf(lastV.n, filter)} show={signed} /></b><em>งานที่ยังไม่ขึ้นรุ่น</em></div>}
        {lastV && prevV && <div className="lst-tile" data-lines-last><span title={`รุ่น ${shownVer(lastV.label)} เพิ่มจากรุ่น ${shownVer(prevV.label)}`}>{shownVer(lastV.label)} เพิ่มจาก {shownVer(prevV.label)}</span><b className={delta(totalOf(lastV.n, filter) - totalOf(prevV.n, filter))}><CountUp on={on} v={totalOf(lastV.n, filter) - totalOf(prevV.n, filter)} show={signed} /></b><em>ปล่อยเมื่อ {thDate(lastV.date)}</em></div>}
      </div>
      <div className="lst-side">
      {/* ชี้ช่องแล้วช่องนั้นหนาขึ้น ช่องอื่นจาง กล่องบอกชนิด จำนวน และสัดส่วนใต้ช่อง (BUGS ข้อ 221) */}
      <div className={"lst-split" + (hk != null ? " hov" : "")} data-lines-split aria-label="สัดส่วนชนิดบรรทัด" onMouseLeave={() => setHk(null)}>
        {([0, 1, 2] as const).map((k) => <i key={k} className={hk === k ? "on" : ""} style={{ width: `${(ks[k] / ksum) * 100}%`, background: kindColor(k, dark) }} onMouseEnter={() => setHk(k)} data-lines-seg={k} />)}
        {hk != null && <div className="lst-splittip pop-in" style={{ left: `${Math.min(88, Math.max(12, ((ks.slice(0, hk).reduce((x, y) => x + y, 0) + ks[hk] / 2) / ksum) * 100))}%` }} role="tooltip" data-lines-segtip>
          <b><i style={{ background: kindColor(hk, dark) }} />{KIND_NAMES[hk]}</b>
          <span>{fmt(ks[hk])} บรรทัด</span><span>{Math.round((ks[hk] / ksum) * 1000) / 10}% ของทั้งหมด</span>
        </div>}
      </div>
      <div className="lst-splitlab small">{([0, 1, 2] as const).map((k) => <span key={k}><i style={{ background: kindColor(k, dark) }} />{KIND_NAMES[k]} {fmt(ks[k])} ({Math.round((ks[k] / ksum) * 100)}%)</span>)}</div>

      <div className="lst-filters">
        <div className="lst-frow">
          <LineFilterPop label={filterLabel} partial={!allOn}>
            <div className="lst-fhead small">ช่วงเวลา</div>
            {/* ปุ่มช่วงเวลากับดรอปดาวน์เดือนแถวเดียวกัน (BUGS ข้อ 232.2) */}
            <div className="lst-trow">
              <Seg label="ช่วงเวลา" small value={/^\d{4}-\d{2}$/.test(month) ? ("" as string) : month} onChange={pickMonth} options={[{ value: "all", label: "ทั้งหมด" }, { value: "today", label: "วันนี้" }, { value: "7d", label: "7 วัน" }, { value: "30d", label: "30 วัน" }, { value: "since", label: "รุ่นล่าสุด", aria: sinceVer ? `ตั้งแต่รุ่นล่าสุด ${thDate(sinceVer)}` : undefined }]} />
              <span className="lst-month" data-lines-month><Dropdown label="เดือน" value={/^\d{4}-\d{2}$/.test(month) ? month : "all"} onChange={pickMonth} options={[{ value: "all", label: "ทุกเดือน" }, ...months.slice().reverse().map((m) => ({ value: m, label: monthName(m), note: `${allDates.filter((d) => d.startsWith(m)).length} commit` }))]} /></span>
            </div>
            {/* ปุ่มชุดกลุ่มย้ายเข้าแผง คอลัมน์ขวาจะเหลือสองบรรทัดพอดีการ์ด (BUGS ข้อ 205.3) */}
            <div className="lst-fhead small">ชุดกลุ่ม <InfoTip title="ชุดกลุ่ม" tip={fillTip(tip("SetLines.inline"), { count: st.groups.length, live: st.groups.filter((g) => g.live).map((g) => g.name).join(" "), off: st.groups.filter((g) => !g.live).map((g) => g.name).join(" ") })} /></div>
            <Seg<Preset> label="เลือกกลุ่มที่นับ" small value={f.preset} onChange={f.setPreset} options={[{ value: "all", label: "ทั้งหมด" }, { value: "live", label: "ใช้งานจริง", aria: `ใช้งานจริง ${live}` }, { value: "dev", label: "งานเบื้องหลัง" }, { value: "custom", label: "เลือกเอง", off: "ติ๊กกลุ่มข้างล่างเองแล้วปุ่มนี้ติดเอง" }]} />
            <div className="lst-fhead small">กลุ่มที่นับ<span className="lst-fbtns"><SelectAllBtn onClick={() => f.setPreset("all")} disabled={filter.groups.length === st.groups.length} title={filter.groups.length === st.groups.length ? "เลือกครบทุกกลุ่มแล้ว" : "ติ๊กทุกกลุ่ม"} data-lines-selall /><ClearAllBtn kind="text" onClick={f.clearGroups} disabled={!filter.groups.length} title={filter.groups.length ? "เอาติ๊กออกทุกกลุ่ม แล้วเลือกใหม่ทีละกลุ่ม" : "ยังไม่ได้เลือกกลุ่ม"} data-lines-clear /></span></div>
            <div className="lst-chips" role="group" aria-label="กลุ่มที่นับ">
              {st.groups.map((g) => { const on = filter.groups.includes(g.id); return (
                <button key={g.id} type="button" className={"lst-chip" + (on ? " on" : "")} aria-pressed={on} onClick={() => f.toggleGroup(g.id as GroupId)} data-lines-group={g.id}
                  title={on && filter.groups.length === 1 ? "ต้องเลือกอย่างน้อยหนึ่งกลุ่ม" : undefined}>
                  <i style={{ background: groupColor(g.id, dark) }} />{g.name}<em>{fmt(cntOf(cur.n[g.id], { ...filter, groups: [g.id] }))}</em>
                </button>); })}
            </div>
            <div className="lst-fhead small">ชนิดบรรทัด <InfoTip title="ชนิดบรรทัด" tip={KINDS_TIP} /></div>
            <div className="lst-chips" role="group" aria-label="ชนิดบรรทัดที่นับ">
              {([0, 1, 2] as const).map((k) => { const on = filter.kinds[k]; return (
                <button key={k} type="button" className={"lst-chip" + (on ? " on" : "")} aria-pressed={on} onClick={() => f.toggleKind(k)} data-lines-kind={k}
                  title={on && filter.kinds.filter(Boolean).length === 1 ? "ต้องเลือกอย่างน้อยหนึ่งชนิด" : undefined}>
                  <i style={{ background: kindColor(k, dark) }} />{KIND_NAMES[k]}
                </button>); })}
            </div>
          </LineFilterPop>
          <span className="lst-fpair">
            <span className="lst-flab small">ซ้อนตาม</span>
            <Seg label="กราฟซ้อนตาม" small value={f.stack} onChange={f.setStack} options={[{ value: "group", label: <span className="lst-ic"><IcLayers size={14} />กลุ่ม</span> }, { value: "kind", label: <span className="lst-ic"><IcLines size={14} />ชนิดบรรทัด</span> }]} />
          </span>
          <LineZoomBar z={z} where="row" />
          {/* ปุ่มคัดลอกขวาสุดของแถวตัวกรอง ชื่อสั้น คำอธิบายเต็มอยู่ตอนชี้ (BUGS ข้อ 206.2) */}
          <button type="button" className="btn btn-ghost btn-sm lst-copy" onClick={onCopy} title="เปิดข้อความสรุป ยอดรวม แยกกลุ่ม แยกชนิดบรรทัด ทุกรุ่น และจำนวน commit เลือกส่วนที่ใส่ได้ แล้วคัดลอกไปวางในแชทหรือโน้ต" data-lines-copy><IcCopy size={15} />คัดลอกสรุป</button>
        </div>

      </div>
      </div>
      </div>

      {!filter.groups.length && <div className="small lst-nogroup" data-lines-nogroup>ยังไม่ได้เลือกกลุ่มที่นับ กดปุ่มส่วนที่นับแล้วติ๊กกลุ่ม</div>}
      <LineChart points={st.points} now={st.now ? { d: st.now.d, v: st.now.v, vm: 0, s: "", n: st.now.n, now: true } : undefined} groups={st.groups} filter={filter} stack={f.stack} dark={dark} z={z} />

      <div className="lst-tablewrap">
        <table className="lst-table" data-lines-table>
          <thead><tr><th>รุ่น</th><th>วันที่</th><th className="num">บรรทัด</th><th className="num">เพิ่มจากรุ่นก่อน</th>{gcols.map((g) => <th key={g} className="num" data-lines-gcol={g}>{st.groups.find((x) => x.id === g)?.name ?? g}</th>)}
            {([0, 1, 2] as const).filter((k) => filter.kinds[k]).map((k) => <th key={k} className="num">{KIND_NAMES[k]}</th>)}<th className="num">ไฟล์</th></tr></thead>
          <tbody>{shownRows.map((r) => { const i = rows.indexOf(r); const older = rows[i + 1]; const t = totalOf(r.n, filter); const ks2 = kindsOf(r.n, filter.groups); const subs = commitsOf(st, rows, i); const canOpen = subs.length > (r.now ? 0 : 1); const isOpen = canOpen && opened.has(r.key); return (
            <Fragment key={r.key}>
            <tr className={r.now ? "now" : ""} data-lines-row={r.now ? "now" : r.first ? "first" : shownVer(r.label)}>
              <td>{canOpen ? <button type="button" className={"lst-open" + (isOpen ? " on" : "")} aria-expanded={isOpen} aria-label={`${isOpen ? "หุบ" : "กาง"} commit ย่อย ${subs.length} ตัว`} title={`${isOpen ? "หุบ" : "ดู"} commit ย่อย ${subs.length} ตัว`} onClick={() => toggleRow(r.key)} data-lines-open={r.key}><IcChevronDown size={14} stroke="currentColor" /></button> : <span className="lst-open-sp" />}{r.now ? <><b>ตอนนี้</b> <span className="small">ยังไม่ขึ้นรุ่น</span></> : r.first ? <>{shownVer(r.label)} <span className="small">เริ่มโปรเจกต์</span></> : <b>{shownVer(r.label)}</b>}</td>
              <td>{thDate(r.date)}</td><td className="num">{fmt(t)}</td>
              <td className={"num " + (older ? delta(t - totalOf(older.n, filter)) : "")}>{older ? signed(t - totalOf(older.n, filter)) : "–"}</td>
              {gcols.map((g) => <GCell key={g} v={cntOf(r.n[g], filter)} prev={older ? cntOf(older.n[g], filter) : null} />)}
              {([0, 1, 2] as const).filter((k) => filter.kinds[k]).map((k) => <td key={k} className="num">{fmt(ks2[k])}</td>)}
              <td className="num">{fmt(filesOf(r.n, filter.groups))}</td>
            </tr>
            {isOpen && subs.map((j) => { const p = st.points[j], prev = st.points[j - 1]; const tt = totalOf(p.n, filter); const kk = kindsOf(p.n, filter.groups); return (
              <tr key={p.h} className="sub" data-lines-sub={p.h}>
                <td><span className="lst-hash"><span className="lst-hid">{p.h.slice(0, 7)}</span><InfoTip title={`commit ${p.h.slice(0, 7)}`} tip={fillTip(tip("SetLines.commit"), { hash: p.h.slice(0, 7), message: p.s.replace(/\s*·\s*/g, ", ") })} noAbbr plain /></span></td>
                <td>{thDate(p.d)} <span className="small">{p.d.slice(11, 16)} น.</span></td><td className="num">{fmt(tt)}</td>
                <td className={"num " + (prev ? delta(tt - totalOf(prev.n, filter)) : "")}>{prev ? signed(tt - totalOf(prev.n, filter)) : "–"}</td>
                {gcols.map((g) => <GCell key={g} v={cntOf(p.n[g], filter)} prev={prev ? cntOf(prev.n[g], filter) : null} />)}
                {([0, 1, 2] as const).filter((k) => filter.kinds[k]).map((k) => <td key={k} className="num">{fmt(kk[k])}</td>)}
                <td className="num">{fmt(filesOf(p.n, filter.groups))}</td>
              </tr>); })}
            </Fragment>); })}</tbody>
        </table>
      </div>
    </>
  );
}

/** ช่องจำนวนบรรทัดของกลุ่ม พร้อมจำนวนที่เพิ่มจากแถวก่อนตัวเล็กใต้ (BUGS ข้อ 215) */
function GCell({ v, prev }: { v: number; prev: number | null }) {
  const d = prev == null ? null : v - prev;
  return <td className="num lst-gc">{fmt(v)}{d != null && <span className={"lst-gd " + delta(d)}>{signed(d)}</span>}</td>;
}

/** สีของตัวเลขเพิ่มลด เพิ่มเป็นสีเขียว ลดเป็นสีแดง ไม่เปลี่ยนเป็นสีเทา */
const delta = (n: number) => (n > 0 ? "lst-up" : n < 0 ? "lst-down" : "lst-zero");
