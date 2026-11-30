/* หน้าต่างเลือกเวลาก่อนแตกเฟรม (BUGS ข้อ 170 ขั้น 4 · ROADMAP 28.10 28.11 28.24.3 28.25.1 28.25.3)
   เลือกได้สามทาง พิมพ์เวลาเริ่มกับเวลาจบ กดบนเส้นเวลา (ย้อน 1 วินาที ไปข้างหน้า 4 วินาที) หรือปรับความยาว 1 ถึง 10 วินาที
   ช่วงทั้งฉากที่ยาวเกิน 10 วินาที บอกในหน้าต่างว่าตัดเหลือ 10 วินาทีแรก ลากแถบสีไปช่วงอื่นในฉากได้ */
import { useEffect, useRef, useState } from "react";
import Dialog from "../../components/Dialog";
import { IcFrames } from "../../components/icons";
import type { VidTable } from "../../lib/api";
import type { Framerate } from "../../lib/vidFrames";
import { fileSec } from "../../lib/watchJob";
import Timeline from "../watch/Timeline";
import { clock, countOf, MAX_SPAN_MS, parseClock, rangeLength, rangeOf, spanMs, type Range } from "./grabCalc";

export default function RangeDialog(p: { movie: string; table: VidTable; fr: Framerate; init: Range; cut: boolean; full?: Range; blockWhy?: string | null; onGo: (r: Range) => void; onClose: () => void }) {
  const count = p.table.times.length, durMs = p.fr.timeAt(count);
  const [r, setR] = useState<Range>(p.init);
  const [aTxt, setATxt] = useState(clock(p.fr.timeAt(p.init.a)));
  const [bTxt, setBTxt] = useState(clock(p.fr.timeAt(p.init.b + 1)));
  const [bad, setBad] = useState("");
  /** เพิ่งตัดช่วงที่พิมพ์ยาวเกิน ยังไม่ได้เห็นคำเตือน (ตัดตอนออกจากช่องก็นับ) กดแตกเฟรมครั้งแรกจึงแค่บอก */
  const cutJust = useRef(false);
  /** ช่วงที่ได้หลังตัด พิมพ์ช่วงอื่นแล้วเลิกนับว่าเพิ่งตัด */
  const cutTo = useRef<Range | null>(null);
  const show = (x: Range, typed = false) => { if (!typed) { cutJust.current = false; setBad(""); } setR(x); setATxt(clock(p.fr.timeAt(x.a))); setBTxt(clock(p.fr.timeAt(x.b + 1))); };
  useEffect(() => { show(p.init); }, [p.init.a, p.init.b]); // eslint-disable-line react-hooks/exhaustive-deps
  const commit = () => {
    const a = parseClock(aTxt), b = parseClock(bTxt);
    if (a == null || b == null) { setBad("พิมพ์เวลาแบบ 1:23:10.5 หรือ 83:10 หรือเป็นวินาที"); return null; }
    if (b <= a) { setBad("เวลาจบต้องอยู่หลังเวลาเริ่ม"); return null; }
    const x = rangeOf(p.fr, count, a, b);
    const cut = b - a > MAX_SPAN_MS;
    show(x, true);
    if (!cut && cutJust.current && (cutTo.current?.a !== x.a || cutTo.current?.b !== x.b)) cutJust.current = false;
    if (cut) { setBad("ช่วงที่พิมพ์ยาวเกิน 10 วินาที โปรแกรมจึงตัดเหลือ 10 วินาทีแรก"); cutJust.current = true; cutTo.current = x; }
    else if (!cutJust.current) setBad("");
    return { x, cut };
  };
  const len = spanMs(p.fr, r);
  // พิมพ์ช่วงเกิน 10 วินาทีแล้วกดแตกเฟรมเลย ครั้งแรกตัดแล้วบอกก่อน ไม่ปิดหน้าต่างทันที (ผู้ช่วยตรวจทาน ข้อ 14)
  const go = () => { if (p.blockWhy) return; const c = commit(); if (!c) return; if (cutJust.current) { cutJust.current = false; return; } p.onGo(c.x); };
  return (
    <Dialog open onClose={p.onClose} kind="menu" width={760} title="เลือกช่วงเวลาที่จะแตกเฟรม"
      actions={<>
        <button type="button" className="btn btn-ghost" onClick={p.onClose}>ยกเลิก</button>
        <button type="button" className={"btn " + (p.blockWhy ? "btn-wait" : "btn-main")} onClick={go} aria-disabled={!!p.blockWhy || undefined} title={p.blockWhy ?? undefined} data-rangego><IcFrames size={15} />แตกเฟรม {countOf(r).toLocaleString("en-US")} ภาพ</button>
      </>}>
      <div className="grd" data-rangedlg>
        <div className="small" style={{ whiteSpace: "pre-line" }} data-range-help>{"กดบนเส้นเวลาเพื่อเลือกช่วงที่เริ่มก่อนจุดนั้น 1 วินาทีและจบหลังจุดนั้น 4 วินาที\nแล้วลากปลายแถบสีหรือพิมพ์เวลาเพื่อปรับ แต่ยาวได้ไม่เกิน 10 วินาที"}</div>
        <Timeline movie={p.movie} fr={p.fr} count={count} durMs={durMs} posMs={p.fr.timeAt(r.a)} toFile={(ms) => fileSec(p.table, ms)} keys={p.table.keys} ticks={p.full ? [p.full.a, p.full.b + 1] : undefined}
          range={r} rangeMode onRange={show} label="เลือกช่วงบนเส้นเวลา" />
        <div className="grd-row">
          <label className="grd-f">เวลาเริ่ม<input className="inp" value={aTxt} onChange={(e) => setATxt(e.target.value)} onBlur={() => void commit()} onKeyDown={(e) => { if (e.key === "Enter") commit(); }} data-range-a /></label>
          <label className="grd-f">เวลาจบ<input className="inp" value={bTxt} onChange={(e) => setBTxt(e.target.value)} onBlur={() => void commit()} onKeyDown={(e) => { if (e.key === "Enter") commit(); }} data-range-b /></label>
          <label className="grd-f grd-len">ความยาว {(len / 1000).toFixed(1)} วินาที
            <input type="range" min={1} max={10} step={0.5} value={Math.min(10, Math.max(1, Math.round(len / 500) / 2))} onChange={(e) => show(rangeLength(p.fr, count, r, Number(e.target.value) * 1000))} aria-label="ความยาวของช่วง" data-range-len /></label>
        </div>
        {p.cut && <div className="grd-warn" data-range-cut>ฉากนี้ยาว {(spanMs(p.fr, p.full!) / 1000).toFixed(1)} วินาที เกิน 10 วินาทีที่แตกได้ โปรแกรมจึงตั้ง 10 วินาทีแรกของฉากไว้ให้ ลากแถบสีไปช่วงอื่นในฉากได้</div>}
        {bad && <div className="grd-warn" data-range-bad>{bad}</div>}
        {p.blockWhy && <div className="grd-warn" data-range-space>{p.blockWhy} ย้ายโฟลเดอร์แคชไปไดรฟ์อื่นได้ในหน้าตั้งค่าหัวข้อเฟรม</div>}
        <div className="small" data-range-sum>ช่วง {clock(p.fr.timeAt(r.a))} ถึง {clock(p.fr.timeAt(r.b + 1))} มี {countOf(r).toLocaleString("en-US")} เฟรม หนังเรื่องนี้ {p.fr.value.toFixed(3).replace(/\.?0+$/, "")} เฟรมต่อวินาที</div>
      </div>
    </Dialog>
  );
}
