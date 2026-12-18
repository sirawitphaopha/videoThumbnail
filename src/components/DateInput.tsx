/* ช่องวันที่แบบเลือกจากปฏิทิน (form-input 6.11 ไม่ใช้ input type=date เพราะปี พ.ศ. ทำให้ค่าผิด)
   ยังพิมพ์วันที่แบบ YYYY-MM-DD ได้ตามเดิม กดในช่องหรือโฟกัสแล้วปฏิทินกาง · ตัววัดที่ว่างกลาง popupFit */
import { useRef, useState } from "react";
import ThaiInput from "./ThaiInput";
import { IbBack, IbNext, IcCalendar } from "./icons";
import { useDropPlacement, dropStyle } from "../lib/popupFit";
import { useClickOutside, useEscClose } from "../lib/popup";

const LABEL_MONTH = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const WD = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function parseIso(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  return y >= 1900 && y <= 2200 && dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? dt : null;
}

export default function DateInput(p: { label: string; value: string; onChange: (v: string) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const now = new Date();
  const base = parseIso(p.value) ?? now;
  const [view, setView] = useState({ y: base.getFullYear(), m: base.getMonth() });
  const place = useDropPlacement(open, wrap, panel);
  const close = () => setOpen(false);
  useEscClose(open, close);
  useClickOutside(open, wrap, close);
  const openCal = () => {
    const d = parseIso(p.value) ?? new Date();
    setView({ y: d.getFullYear(), m: d.getMonth() });
    setOpen(true);
  };
  const shift = (delta: number) => setView((v) => {
    const m = v.m + delta;
    return { y: v.y + Math.floor(m / 12), m: ((m % 12) + 12) % 12 };
  });
  const first = new Date(view.y, view.m, 1).getDay();
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const sel = parseIso(p.value);
  const today = isoOf(new Date());
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  return (
    <div ref={wrap} style={{ position: "relative" }}>
      <div onClick={openCal}>
        <ThaiInput label={p.label} value={p.value} onChange={p.onChange} placeholder="YYYY-MM-DD" onFocus={openCal} actions={<span className="datepick-ico" aria-hidden="true"><IcCalendar size={15} /></span>} />
      </div>
      {open && (
        <div ref={panel} className="menu pop-in datepick" role="dialog" aria-label="เลือกวันวางขาย" style={{ position: "absolute", ...dropStyle(place), left: 0, zIndex: "var(--z-pop)" }}>
          <div className="datepick-head">
            <button type="button" className="icon-btn" aria-label="เดือนก่อนหน้า" title="เดือนก่อนหน้า" onClick={() => shift(-1)}><IbBack size={14} /></button>
            <span className="datepick-title">{LABEL_MONTH[view.m]} {view.y}</span>
            <button type="button" className="icon-btn" aria-label="เดือนถัดไป" title="เดือนถัดไป" onClick={() => shift(1)}><IbNext size={14} /></button>
          </div>
          <div className="datepick-grid">
            {WD.map((w) => <span key={w} className="datepick-wd" aria-hidden="true">{w}</span>)}
            {cells.map((d, i) => d == null ? <span key={`b${i}`} className="datepick-day blank" aria-hidden="true" /> : (
              <button key={d} type="button" className={"datepick-day" + (sel && sel.getFullYear() === view.y && sel.getMonth() === view.m && sel.getDate() === d ? " on" : "") + (today === `${view.y}-${pad(view.m + 1)}-${pad(d)}` ? " today" : "")}
                aria-label={`วันที่ ${d} ${LABEL_MONTH[view.m]} ${view.y}`} aria-pressed={!!sel && sel.getFullYear() === view.y && sel.getMonth() === view.m && sel.getDate() === d}
                onClick={() => { p.onChange(`${view.y}-${pad(view.m + 1)}-${pad(d)}`); setOpen(false); }}>{d}</button>
            ))}
          </div>
          <div className="datepick-foot">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { p.onChange(today); setOpen(false); }}>วันนี้</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { p.onChange(""); setOpen(false); }}>ล้าง</button>
          </div>
        </div>
      )}
    </div>
  );
}
