/* หน้าต่างเลือกเวลาก่อนแตกเฟรม (BUGS ข้อ 170 ขั้น 4 · ROADMAP 28.10 28.11 28.24.3 28.25.1 28.25.3)
   เลือกได้สามทาง พิมพ์เวลาเริ่มกับเวลาจบ กดบนเส้นเวลา (ย้อน 1 วินาที ไปข้างหน้า 4 วินาที) หรือปรับความยาว 1 ถึง 10 วินาที
   ช่วงทั้งฉากที่ยาวเกิน 10 วินาที บอกในหน้าต่างว่าตัดเหลือ 10 วินาทีแรก ลากแถบสีไปช่วงอื่นในฉากได้
   inline ขึ้นเต็มพื้นที่เนื้อหาของหน้าเฟรมแทนหน้าต่างซ้อน ภาพของจุดที่เลือกใหญ่ตามที่ว่าง (BUGS ข้อ 179 พี่กันถาม "ทำไมหน้านี้เราไม่ทำใหญ่ๆเลย ไม่ต้อง popup ให้มันอยู่ในหน้านี้เลย" "เพราะเรารู้สึกว่าภาพมันเล็ก")
   ไม่ส่ง inline เป็นหน้าต่างซ้อนของหน้าดูหนังตามข้อ 175.55 แต่กว้างและภาพสูงตามขนาดจอ (พี่กันเลือก "หน้าดูหนังคงเป็นหน้าต่างเดิม")
   ปิดได้ทางปุ่มยกเลิกกับ Esc ทั้งสองแบบ */
import type { CoverImage } from "../poster/PosterPage";
import { useEffect, useRef, useState } from "react";
import Dialog from "../../components/Dialog";
import { useEscClose } from "../../lib/popup";
import { useHotkeys } from "../../lib/hotkeys";
import { hk } from "../../lib/keymap";
import { usePageActiveRef } from "../../lib/pageActive";
import { IbFrameNext, IbFramePrev, IcFrames } from "../../components/icons";
import type { VidTable } from "../../lib/api";
import type { Framerate } from "../../lib/vidFrames";
import { fileSec } from "../../lib/watchJob";
import Timeline from "../watch/Timeline";
import { clock, countOf, focusOf, MAX_SPAN_MS, parseClock, rangeLength, rangeOf, spanMs, type Range } from "./grabCalc";
import { aspectOf } from "./useGrab";
import InfoTip from "../../components/InfoTip";
import type { Tip } from "../../lib/codecAdv";
import { fitsWindow, windowFor } from "../watch/timelineCalc";
import { loadFramePeeks, prefetchPeeks, stopFramePeeks, stopPrefetch } from "../watch/peekCache";
import { seekOf } from "../../lib/vidFrames";
import RestPeek from "./RestPeek";
import { useLibrary } from "../../lib/library";

const NEAR_TIP: Tip = { w: "เส้นนี้ขยายเฉพาะราว 30 ถึง 90 วินาทีรอบช่วงที่เลือก เพื่อให้เห็นคีย์เฟรมและลากปลายช่วงได้ละเอียด ย้ายช่วงไปไกลให้กดบนเส้นทั้งเรื่องข้างบน", o: [
  ["เส้นบางสีเทา", "คือคีย์เฟรมของหนัง จุดที่หนังเก็บภาพไว้เต็มภาพ ภาพเล็กตอนชี้ใช้ภาพที่คีย์เฟรมก่อนจุดที่ชี้ จึงขึ้นเร็วแต่อาจคลาดจากจุดที่ชี้ไม่กี่วินาที ส่วนเฟรมที่แตกจริงตรงทุกเฟรม", "", ""],
  ["แถบสี", "คือช่วงที่จะแตกเฟรม ลากปุ่มที่ปลายสองข้างเพื่อปรับจุดเริ่มกับจุดจบ ยาวได้ไม่เกิน 10 วินาที", "", ""],
] };
/* วิธีเลือกช่วง เดิมเป็นข้อความสองบรรทัดใต้หัวข้อ ย้ายเข้าปุ่ม ⓘ ข้างหัวข้อ กดแล้วค่อยอ่าน (BUGS ข้อ 179.1 พี่กันสั่ง "เอาคำอธบิบายเป็นปุ่มกดดู") */
const HELP_TIP: Tip = { w: "", o: [
  ["กดบนเส้นเวลา", "ได้ช่วงที่เริ่มก่อนจุดนั้น 1 วินาทีและจบหลังจุดนั้น 4 วินาที", "", ""],
  ["ปรับช่วง", "ลากปลายแถบสี พิมพ์เวลาเริ่มกับเวลาจบ หรือเลื่อนแถบความยาว โดยยาวได้ไม่เกิน 10 วินาที", "", ""],
] };
const Help = () => <span className="grd-help" data-range-help><InfoTip title="วิธีเลือกช่วงเวลา" tip={HELP_TIP} /></span>;

export default function RangeDialog(p: { inline?: boolean; onCover?: (image: CoverImage) => void; movie: string; table: VidTable; fr: Framerate; init: Range; cut: boolean; full?: Range; blockWhy?: string | null; onGo: (r: Range) => void; onClose: () => void }) {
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
  // เส้นใกล้ช่วงที่เลือกเลื่อนตามเมื่อช่วงเกือบหลุดขอบ ลากปลายช่วงอยู่ในเส้นแล้วเส้นไม่ขยับ (BUGS ข้อ 175.3 175.4)
  const [win, setWin] = useState(() => windowFor(p.fr.timeAt(p.init.a), p.fr.timeAt(p.init.b + 1), durMs));
  // ระหว่างลากไม่เลื่อนเส้น (เส้นเลื่อนแล้วเวลาใต้เมาส์เปลี่ยน ช่วงกระโดดหนีมือ) ปล่อยเมาส์แล้วค่อยเลื่อนให้ช่วงอยู่ห่างขอบ
  // ลากบนเส้นทั้งเรื่อง เส้นใกล้ช่วงที่เลือกเลื่อนตามช่วงไปทีละนิดอย่างต่อเนื่อง ช่วงอยู่กลางเส้นตลอด
  // (BUGS ข้อ 175.12 เดิมเส้นล่างกระโดดทีละก้อนทุกครั้งที่ช่วงเกือบหลุดขอบ ลากไปเรื่อย ๆ แล้วกระพริบ)
  const [dragging, setDragging] = useState<"near" | "all" | null>(null);
  useEffect(() => {
    const a = p.fr.timeAt(r.a), b = p.fr.timeAt(r.b + 1);
    if (dragging === "near") {
      // ลากบนเส้นล่างจนแถบสีชนขอบ เส้นล่างเลื่อนตามเท่าที่เลย ช่วงอยู่ในเส้นครบทั้งช่วงเสมอ ไม่หลุดหายออกนอกขอบ
      // (BUGS ข้อ 175.24 พี่กันบอก "มันไม่ควรกลืนหายไปสิ" เดิมเส้นล่างนิ่งตลอดการลาก)
      const span = win.to - win.from;
      const shift = a < win.from ? a - win.from : b > win.to ? b - win.to : 0;
      if (shift) { const from = Math.max(0, Math.min(durMs - span, win.from + shift)); setWin({ from, to: from + span }); }
      return;
    }
    if (dragging === "all" || !fitsWindow(a, b, win, durMs)) setWin(windowFor(a, b, durMs));
  }, [r.a, r.b, dragging]); // eslint-disable-line react-hooks/exhaustive-deps
  // ถอดภาพตอนชี้ล่วงหน้าตอนเปิดหน้าต่าง คีย์เฟรมในเส้นใกล้ช่วงที่เลือกก่อน แล้วจุดกระจายทั่วทั้งเรื่อง 100 จุด ชี้ตรงไหนก็มีภาพใกล้ ๆ ขึ้นทันที (BUGS ข้อ 175.14)
  useEffect(() => {
    const keys = p.table.keys, at = (n: number) => ({ key: n, t: fileSec(p.table, p.fr.timeAt(n)) });
    const keyBefore = (n: number) => { let lo = 0, hi = keys.length - 1, k = 0; while (lo <= hi) { const m = (lo + hi) >> 1; if (keys[m] <= n) { k = keys[m]; lo = m + 1; } else hi = m - 1; } return k; };
    const near = keys.filter((n) => { const ms = p.fr.timeAt(n); return ms >= win.from && ms <= win.to; });
    const spread = Array.from({ length: 100 }, (_, i) => keyBefore(p.fr.frameAt((durMs * (i + 0.5)) / 100)));
    prefetchPeeks(p.movie, [...near, ...spread].map(at), 108);
  }, [p.movie, win.from, win.to]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { stopPrefetch(p.movie); stopFramePeeks(); }, [p.movie]);
  // ถอดทุกเฟรมในเส้นใกล้ช่วงที่เลือกเป็นภาพเล็ก ชี้ตรงไหนได้ภาพตรงเฟรมนั้น (BUGS ข้อ 175.22) · รอเส้นนิ่ง 300 ms ลากบนเส้นทั้งเรื่องอยู่ยังไม่ถอด
  // ไม่เกิน 1,500 เฟรม เส้นยาวกว่านั้นถอดช่วงกลางรอบช่วงที่เลือก
  useEffect(() => {
    if (dragging === "all") return;
    const tm = setTimeout(() => {
      const a0 = p.fr.frameAt(win.from), b0 = Math.min(count - 1, p.fr.frameAt(win.to));
      let a = a0, n = b0 - a0 + 1;
      if (n > 1500) { a = Math.max(a0, Math.min(b0 - 1499, Math.round((r.a + r.b) / 2) - 750)); n = 1500; }
      const h = 108, w = Math.max(2, Math.round((h * aspectOf(p.table)) / 2) * 2);
      loadFramePeeks(p.movie, a, n, seekOf(p.table, a), w, h);
    }, 300);
    return () => clearTimeout(tm);
  }, [p.movie, win.from, win.to, dragging]); // eslint-disable-line react-hooks/exhaustive-deps
  const [band, setBand] = useState<HTMLDivElement | null>(null);
  const [peeks, setPeeks] = useState(0);
  const peeking = peeks > 0;
  // เส้นหลักตรงจุดที่กด ห่างหัวช่วง 1 วินาที ภาพที่ค้างในกรอบด้านบนเป็นเฟรมตรงเส้นนี้ (BUGS ข้อ 175.45)
  const focus = focusOf(p.fr, r);
  const { movies } = useLibrary();
  const likes = movies.find((m) => m.path.toLowerCase() === p.movie.toLowerCase())?.likes?.map((l) => l.n);
  const tl = { movie: p.movie, likes, fr: p.fr, count, durMs, posMs: p.fr.timeAt(r.a), toFile: (ms: number) => fileSec(p.table, ms), keys: p.table.keys,
    ticks: p.full ? [p.full.a, p.full.b + 1] : undefined, range: r, rangeMode: true, onRange: show, peekIn: band, aspect: aspectOf(p.table),
    onPeek: (on: boolean) => setPeeks((n) => Math.max(0, n + (on ? 1 : -1))) };
  // พิมพ์ช่วงเกิน 10 วินาทีแล้วกดแตกเฟรมเลย ครั้งแรกตัดแล้วบอกก่อน ไม่ปิดหน้าต่างทันที (ผู้ช่วยตรวจทาน ข้อ 14)
  const go = () => { if (p.blockWhy) return; const c = commit(); if (!c) return; if (cutJust.current) { cutJust.current = false; return; } p.onGo(c.x); };
  // ปิดได้ทางปุ่มยกเลิกกับ Esc · ไม่มีข้างนอกให้กดพลาดแล้ว เพราะเป็นส่วนของหน้า (BUGS ข้อ 175.17 179)
  // แบบหน้าต่างให้หน้าต่างกลางจัดการ Esc เอง
  useEscClose(!!p.inline, p.onClose);
  // เลื่อนช่วงทั้งช่วงไป d เฟรม ความยาวเท่าเดิม ใช้ทั้งลูกศรข้างแถบภาพกับคีย์ลัด (BUGS ข้อ 179.19 179.25)
  const stepBy = (d: number) => { const n = r.b - r.a + 1, a = Math.max(0, Math.min(count - n, r.a + d)); if (a !== r.a) show({ a, b: a + n - 1 }); };
  const sec = Math.max(1, Math.round(p.fr.value));
  const activeRef = usePageActiveRef();
  // แบบหน้าต่างของหน้าดูหนัง คีย์ลัดของหน้าถูกปิดตอนหน้าต่างเปิด จึงบอกว่าใช้กับหน้าต่างนี้ได้
  const dlgSel = p.inline ? undefined : { dialog: "[data-rangedlg]" };
  useHotkeys([hk("range.next", () => stepBy(1), dlgSel), hk("range.prev", () => stepBy(-1), dlgSel), hk("range.fwd", () => stepBy(sec), dlgSel), hk("range.back", () => stepBy(-sec), dlgSel)], activeRef);
  const body = (
      <div className="grd" data-rangedlg>
        {/* ที่ว่างของภาพตอนชี้ ภาพของทั้งสองเส้นขึ้นตรงนี้ ไม่ทับข้อความ ไม่โดนกรอบตัด (BUGS ข้อ 175.2) */}
        <div className="wtl-band" ref={setBand} data-wtlband>
          {/* ไม่ได้ชี้ ขึ้นภาพตรงจุดเริ่มของช่วงที่เลือกค้างไว้ (BUGS ข้อ 175.15 เดิมเป็นกรอบคำแนะนำ เอาเมาส์ออกแล้วภาพหาย) */}
          {/* ชี้เส้นอยู่แค่ซ่อนไว้ ไม่ถอดออก เมาส์ผ่านเส้นแล้วกลับมาภาพขึ้นทันที ไม่โหลดใหม่ (BUGS ข้อ 175.26) */}
          <RestPeek movie={p.movie} table={p.table} fr={p.fr} n={focus} durMs={durMs} aspect={aspectOf(p.table)} band={band} hidden={peeking}
            onStep={stepBy} onCover={p.onCover} />
        </div>
        <div className="grd-cap small" data-grd-cap="all">ทั้งเรื่อง ยาว {clock(durMs, false)} กดตรงไหนก็ได้เพื่อย้ายช่วงไปที่นั่น</div>
        <Timeline {...tl} label="เลือกช่วงบนเส้นเวลาทั้งเรื่อง" markFrame={focus} scale plain loadBar onDrag={(on) => setDragging(on ? "all" : null)} />
        {/* เส้นใกล้ช่วงที่เลือก ขยายราว 30 ถึง 90 วินาทีรอบช่วง ขีดคีย์เฟรม ปุ่มจับปลายช่วงลากได้ (BUGS ข้อ 175.3 175.4) */}
        <div className="grd-cap small" data-grd-cap="near">ใกล้ช่วงที่เลือก {clock(win.from, false)} ถึง {clock(win.to, false)} ลากปลายแถบสีเพื่อปรับ
          <InfoTip title="เส้นใกล้ช่วงที่เลือก" tip={NEAR_TIP} />
          {/* เลื่อนช่วงไปต่อกันพอดี ความยาวเท่าเดิม (BUGS ข้อ 175.25 พี่กันบอก "ถ้าจะเลื่อนไปช่วงต่อไปก็มีปุ่มกดก็ได้นะ") */}
          <span className="grd-step">
            <button type="button" className={"btn btn-sm " + (r.a > 0 ? "btn-ghost" : "btn-wait")} aria-disabled={r.a <= 0 || undefined} title={r.a > 0 ? `เลื่อนไปช่วง ${(len / 1000).toFixed(1)} วินาทีก่อนหน้า ต่อกันพอดี` : "อยู่ต้นเรื่องแล้ว"}
              onClick={() => { if (r.a > 0) { const n = r.b - r.a + 1, a = Math.max(0, r.a - n); show({ a, b: a + n - 1 }); } }} data-range-step="-1"><IbFramePrev size={14} />ช่วงก่อนหน้า</button>
            <button type="button" className={"btn btn-sm " + (r.b < count - 1 ? "btn-ghost" : "btn-wait")} aria-disabled={r.b >= count - 1 || undefined} title={r.b < count - 1 ? `เลื่อนไปช่วง ${(len / 1000).toFixed(1)} วินาทีถัดไป ต่อกันพอดี` : "อยู่ท้ายเรื่องแล้ว"}
              onClick={() => { if (r.b < count - 1) { const n = r.b - r.a + 1, a = Math.min(count - n, r.b + 1); show({ a, b: a + n - 1 }); } }} data-range-step="1">ช่วงถัดไป<IbFrameNext size={14} /></button>
          </span></div>
        <Timeline {...tl} label="เลือกช่วงบนเส้นเวลาใกล้ช่วงที่เลือก" from={win.from} to={win.to} keyLines snapKeys exactFrames peekFixed markFrame={focus} scale plain onDrag={(on) => setDragging(on ? "near" : null)} />
        <div className="grd-row">
          <label className="grd-f">เวลาเริ่ม<input className="inp" value={aTxt} onChange={(e) => setATxt(e.target.value)} onBlur={() => void commit()} onKeyDown={(e) => { if (e.key === "Enter") commit(); }} data-range-a /></label>
          <label className="grd-f">เวลาจบ<input className="inp" value={bTxt} onChange={(e) => setBTxt(e.target.value)} onBlur={() => void commit()} onKeyDown={(e) => { if (e.key === "Enter") commit(); }} data-range-b /></label>
          <label className="grd-f grd-len">ความยาว {(len / 1000).toFixed(1)} วินาที
            <input type="range" min={1} max={10} step={0.5} value={Math.min(10, Math.max(1, Math.round(len / 500) / 2))} onChange={(e) => show(rangeLength(p.fr, count, r, Number(e.target.value) * 1000))} aria-label="ความยาวของช่วง" data-range-len /></label>
        </div>
        {p.cut && <div className="grd-warn" data-range-cut>ฉากนี้ยาว {(spanMs(p.fr, p.full!) / 1000).toFixed(1)} วินาที เกิน 10 วินาทีที่แตกได้ โปรแกรมจึงตั้ง 10 วินาทีแรกของฉากไว้ให้ ลากแถบสีไปช่วงอื่นในฉากได้</div>}
        {bad && <div className="grd-warn" data-range-bad>{bad}</div>}
        {p.blockWhy && <div className="grd-warn" data-range-space>{p.blockWhy} ย้ายโฟลเดอร์แคชไปไดรฟ์อื่นได้ในหน้าตั้งค่าหัวข้อเฟรม</div>}
        {/* สรุปช่วงอยู่แถวเดียวกับปุ่ม ปุ่มชิดขวาแบบท้ายหน้าต่างเดิม */}
        <div className="grd-foot">
          <div className="small" data-range-sum>ช่วง {clock(p.fr.timeAt(r.a))} ถึง {clock(p.fr.timeAt(r.b + 1))} มี {countOf(r).toLocaleString("en-US")} เฟรม หนังเรื่องนี้ {p.fr.value.toFixed(3).replace(/\.?0+$/, "")} เฟรมต่อวินาที</div>
          <button type="button" className="btn btn-ghost" onClick={p.onClose} data-rangecancel>ยกเลิก</button>
          <button type="button" className={"btn " + (p.blockWhy ? "btn-wait" : "btn-main")} onClick={go} aria-disabled={!!p.blockWhy || undefined} title={p.blockWhy ?? undefined} data-rangego><IcFrames size={15} />แตกเฟรม {countOf(r).toLocaleString("en-US")} ภาพ</button>
        </div>
      </div>
  );
  if (p.inline) return (
    <section className="grd-page" aria-label="เลือกช่วงเวลาที่จะแตกเฟรม" data-rangepage>
      <div className="grd-title">เลือกช่วงเวลาที่จะแตกเฟรม<Help /></div>
      {body}
    </section>
  );
  // แบบ work กดนอกหน้าต่างแล้วไม่ปิด (BUGS ข้อ 175.17) · กว้างตามจอ ไม่เกิน 1,100 จุด ที่ว่างของภาพสูงตามความสูงจอใน grd-dlg (BUGS ข้อ 179)
  return (
    <Dialog open onClose={p.onClose} kind="work" width={Math.max(760, Math.min(1100, window.innerWidth - 160))} title={<>เลือกช่วงเวลาที่จะแตกเฟรม<Help /></>}>
      <div className="grd-dlg">{body}</div>
    </Dialog>
  );
}

/** โครงจางของหน้าเลือกช่วงตอนยังอ่านเวลาของทุกเฟรมไม่เสร็จ ใช้กล่องและคลาสเดียวกับหน้าจริง ข้อมูลมาแล้วหน้าไม่กระโดด
    (BUGS ข้อ 184 "กำลังอ่านเฟรม มันแบบ โล่งมากกกกกก" เดิมขึ้นแค่บรรทัดกำลังอ่านบนหน้าว่าง) */
export function RangeSkel() {
  return (
    <section className="grd-page" aria-label="เลือกช่วงเวลาที่จะแตกเฟรม" aria-busy="true" data-rangeskel>
      <div className="grd-title">เลือกช่วงเวลาที่จะแตกเฟรม</div>
      <div className="grd" data-rangedlg>
        <div className="wtl-band grd-skelband"><span className="skel grd-skelimg" /></div>
        <div className="grd-cap small grd-skelcap" style={{ minHeight: 19 }}><span className="skel" style={{ width: 260, height: 12 }} /></div>
        <div className="grd-skeltl"><span className="skel" /><span className="skel" /></div>
        <div className="grd-cap small grd-skelcap" style={{ minHeight: 32 }}><span className="skel" style={{ width: 320, height: 12 }} /></div>
        <div className="grd-skeltl"><span className="skel" /><span className="skel" /></div>
        <div className="grd-row">
          {["เวลาเริ่ม", "เวลาจบ", "ความยาว"].map((t, i) => <div key={t} className={"grd-f" + (i === 2 ? " grd-len" : "")}><span>{t}</span><span className="skel" style={{ height: 36 }} /></div>)}
        </div>
        <div className="grd-foot">
          <div className="small" style={{ flex: 1 }}>กำลังอ่านเวลาของทุกเฟรม…</div>
          <span className="skel" style={{ width: 72, height: 38 }} /><span className="skel" style={{ width: 150, height: 38 }} />
        </div>
      </div>
    </section>
  );
}
