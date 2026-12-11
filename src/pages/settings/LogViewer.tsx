/* ดูบันทึกการใช้งานในโปรแกรม แบ่งตามวัน (BUGS ข้อ 241.7 พี่กันสั่ง "มีกดที่อยู่ไฟล์ เเบ่งตามวันได้ เเละดูในโปรแกรมได้")
   เลือกวันจากดรอปดาวน์ กรองตามชนิด ค้นคำ กดเปิดไฟล์ของวันนั้นได้ · ตารางเลื่อนในกรอบ หัวตารางตรึง ใหม่สุดก่อน
   ไฟล์รายเดือนของเดิม (ก่อน 7 ธ.ค. 2569) ขึ้นเป็นเดือน บรรทัดเก่าไม่มีชนิด นับเป็น งาน */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Dropdown from "../../components/Dropdown";
import SearchBox from "../../components/SearchBox";
import { IcFile, IcRefresh } from "../../components/icons";
import { Seg } from "../../components/ui";
import { logApi, type LogDay, type LogRow } from "../../lib/api";
import type { SetOpen } from "./setCtx";

const TH_MONTH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
/** 2026-12-07.log เป็น 7 ธ.ค. 2569 · 2026-11.log เป็น พ.ย. 2569 ทั้งเดือน */
export function dayLabel(name: string) {
  const m = name.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?\.log$/);
  if (!m) return name;
  const mo = TH_MONTH[Number(m[2]) - 1] ?? m[2], y = Number(m[1]) + 543;
  return m[3] ? `${Number(m[3])} ${mo} ${y}` : `${mo} ${y} ทั้งเดือน`;
}

const KINDS = ["ทั้งหมด", "งาน", "คำสั่ง", "กด", "หน้า", "ผิดพลาด", "ระบบ"] as const;
type K = (typeof KINDS)[number];

export default function LogViewer({ toast }: { toast: SetOpen["toast"] }) {
  const [days, setDays] = useState<LogDay[] | null | "bad">(null);
  const [day, setDay] = useState("");
  const [rows, setRows] = useState<LogRow[] | null | "bad">(null);
  const [kind, setKind] = useState<K>("ทั้งหมด");
  const [q, setQ] = useState("");
  const [tick, setTick] = useState(0);

  // ผลที่มาช้าของวันเดิมไม่เขียนทับวันที่เลือกใหม่ (live) · ไม่มีวันให้อ่าน ตารางว่างแทนโครงจางค้าง (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 15)
  useEffect(() => {
    let live = true;
    logApi.days().then((d) => { if (!live) return; setDays(d); setDay((cur) => (cur && d.some((x) => x.name === cur) ? cur : d[0]?.name ?? "")); if (!d.length) setRows([]); },
      () => { if (live) { setDays("bad"); setRows("bad"); } });
    return () => { live = false; };
  }, [tick]);
  useEffect(() => {
    if (!day) return;
    let live = true;
    setRows(null);
    logApi.read(day).then((r) => { if (live) setRows(r); }, () => { if (live) setRows("bad"); });
    return () => { live = false; };
  }, [day, tick]);

  const shown = useMemo(() => {
    if (!Array.isArray(rows)) return [];
    const s = q.trim().toLowerCase();
    return rows.filter((r) => (kind === "ทั้งหมด" || r.kind === kind) && (!s || `${r.what} ${r.detail}`.toLowerCase().includes(s)));
  }, [rows, kind, q]);
  const errs = Array.isArray(rows) ? rows.filter((r) => r.kind === "ผิดพลาด").length : 0;

  // ตารางสูงลงไปจนถึงขอบล่างของพื้นที่หน้าตั้งค่า ไม่เหลือที่ว่างใต้ตาราง (BUGS ข้อ 319 พี่กันสั่ง "ตารางยังเหลือที่ว่างอีกยอะด้านล่าง ให้เอาออก")
  // เดิมสูงสุดตายตัว 460 · วัดใหม่ทุกครั้งที่พื้นที่เลื่อนเปลี่ยนขนาด เพราะคำอธิบายข้างบนตัดบรรทัดต่างกันตามความกว้าง
  const tblRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const t = tblRef.current;
    let sc = t?.parentElement ?? null;
    while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
    if (!t || !sc) return;
    const box = sc;
    const fit = () => {
      const top = t.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
      // ชิดขอบล่างของพื้นที่ ไม่เว้นระยะการ์ด (ข้อ 319.1 พี่กันสั่ง "เอาไม่ให้มีขอบเลย") · การ์ดนี้ไม่มีระยะล่าง (SetCardsShelf.tsx)
      t.style.maxHeight = `${Math.max(240, Math.floor(box.clientHeight - top) - 1)}px`;  // หัก 1 กันเศษจุดภาพทำให้หน้าเลื่อนได้ 1 จุด
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    // ข้อความข้างบนเปลี่ยนความสูงได้โดยพื้นที่เลื่อนไม่เปลี่ยนขนาด วัดใหม่ตามการ์ดด้วย
    const card = t.closest(".setcard");
    if (card) ro.observe(card);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="logview" data-logview>
      <div className="logbar">
        {Array.isArray(days) && days.length > 0
          ? <Dropdown fit label="วันของบันทึก" value={day} onChange={setDay} options={days.map((d) => ({ value: d.name, label: `${dayLabel(d.name)} (${d.lines.toLocaleString("en-US")} รายการ)` }))} />
          : <span className="small">{days === "bad" ? "อ่านรายการวันไม่ได้" : days == null ? "กำลังอ่านรายการวัน" : "ยังไม่มีบันทึก"}</span>}
        <Seg small label="ชนิดของบันทึก" value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k, label: k === "ผิดพลาด" && errs ? <span>ผิดพลาด <b className="logerrn">{errs}</b></span> : k }))} />
        <SearchBox value={q} onChange={setQ} placeholder="ค้นในบันทึก" label="ค้นในบันทึก" width={200} />
        <span style={{ flex: 1 }} />
        <button type="button" className="btn btn-ghost btn-sm" title="อ่านบันทึกใหม่" onClick={() => setTick((t) => t + 1)} data-log-reload><IcRefresh size={14} />อ่านใหม่</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={!day} title={day ? `เปิดไฟล์ ${day}` : "ยังไม่มีไฟล์บันทึก"} onClick={() => logApi.openFile(day).catch((e: unknown) => toast({ kind: "bad", title: "เปิดไฟล์บันทึกไม่ได้", detail: String(e) }))} data-log-openfile><IcFile size={14} />เปิดไฟล์ {day}</button>
      </div>
      <div className="tblwrap logtbl" data-log-table ref={tblRef}>
        <table>
          <thead><tr><th>เวลา</th><th>ชนิด</th><th>งาน</th><th>รายละเอียด</th></tr></thead>
          <tbody>
            {rows == null && [0, 1, 2, 3, 4].map((i) => <tr key={i}><td colSpan={4}><div className="skel" style={{ height: 14, width: `${90 - i * 9}%` }} /></td></tr>)}
            {rows === "bad" && <tr><td colSpan={4} className="toolbad">อ่านไฟล์บันทึกไม่ได้</td></tr>}
            {Array.isArray(rows) && shown.length === 0 && <tr><td colSpan={4} className="small">{rows.length ? "ไม่มีรายการที่ตรงตัวกรอง" : "วันนี้ยังไม่มีรายการ"}</td></tr>}
            {shown.slice(0, 3000).map((r, i) => <tr key={i} className={r.kind === "ผิดพลาด" ? "logbad" : undefined} data-log-row={r.kind}>
              <td className="logtime">{r.time.slice(11) || r.time}</td>
              <td><span className={"logkind k-" + r.kind}>{r.kind}</span></td>
              <td className="logwhat">{r.what}</td>
              <td className="logdetail">{r.detail}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
      {shown.length > 3000 && <div className="small">แสดง 3,000 รายการล่าสุดจาก {shown.length.toLocaleString("en-US")} รายการ เปิดไฟล์เพื่อดูทั้งหมด</div>}
    </div>
  );
}
