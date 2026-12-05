/* ชิ้นส่วนของเส้นเวลา แยกจาก Timeline.tsx ตอนก้อน Timeline ยาวเกิน 200 บรรทัด (BUGS ข้อ 203.69 · กฎแบ่งไฟล์ BUGS ข้อ 173) เนื้อยกมาทั้งก้อน
   TlPeek กล่องภาพตอนชี้พร้อมเวลาและชื่อบท · TlRange แถบช่วงที่เลือกกับปุ่มจับปลาย · TlLoadBar แถบสีอ่านภาพตัวอย่างทั้งเรื่องถึงไหนแล้ว */
import { clock, type Range } from "../framegrab/grabCalc";
import { trickProgress } from "./peekCache";

/** กล่องภาพตอนชี้ · at เวลาของภาพที่เห็น (BUGS ข้อ 203.60.3) */
export function TlPeek(p: { x: number; img: string | null; exact: boolean; peekW: number; waitW: string; at: number; chapName: string }) {
  return (
    <div className="wtl-peek" style={{ left: p.x }} data-wtlpeek data-overmpv>
      {/* ภาพยังไม่มา ขึ้นกล่องขนาดเท่าภาพพร้อมตัวหมุน (BUGS ข้อ 175.1 เดิมเป็นกล่องดำเปล่า ดูเหมือนค้าง) */}
      {p.img ? <span className="wtl-peekimg"><img src={p.img} alt="" style={{ width: p.peekW }} data-wtlexact={p.exact ? "1" : "0"} />{!p.exact && <span className="spinner" role="status" aria-label="กำลังโหลดภาพตรงจุด" />}</span>
        : <span className="wtl-peekwait" style={{ width: p.waitW }} role="status" aria-label="กำลังโหลดภาพ" data-wtlwait><span className="spinner" /></span>}
      <b>{clock(p.at, false)}</b>
      {p.chapName && <span className="wtl-chapname" data-wtlchapname>{p.chapName}</span>}
    </div>
  );
}

/** อ่านภาพตัวอย่างทั้งเรื่องถึงไหนแล้ว ตอนเพิ่งเปิดหนัง ครบแล้วจางหาย (BUGS ข้อ 203.64 "เราอยากให้มันมีสีกำลังเพิ่มขึ้นเรื่อยๆ")
    fileOff เวลาของไฟล์ที่เฟรมแรก (มิลลิวินาที) · pct แปลงเวลาเป็นตำแหน่งบนเส้น */
export function TlLoadBar(p: { movie: string; durMs: number; fileOff: number; pct: (ms: number) => string }) {
  const g = trickProgress(p.movie);
  if (!g) return null;
  const at = Math.min(p.durMs, g.done ? p.durMs : Math.max(0, g.ms - p.fileOff));
  return <div className={"wtl-load" + (g.done ? " done" : "")} style={{ width: p.pct(at) }} title={g.done ? undefined : `กำลังอ่านภาพตัวอย่าง ${Math.round((at / p.durMs) * 100)}%`} data-wtlload={g.done ? "done" : Math.round(at)} />;
}

/** แถบช่วงที่เลือก · สั้นกว่าเกณฑ์ (tiny) เป็นขีดกว้างอย่างน้อย 4 จุดไม่มีปุ่มจับ · handA handB ปลายนั้นอยู่ในเส้น มีปุ่มจับ · onHand ตัวเริ่มลากปลายช่วง */
export function TlRange(p: { r: Range; left: string; right: string; tiny: boolean; handA: boolean; handB: boolean; onHand: (side: "a" | "b") => (e: React.MouseEvent) => void }) {
  const id = `${p.r.a}-${p.r.b}`;
  return p.tiny
    ? <div className="wtl-range tiny" style={{ left: p.left, width: `max(4px, calc(${p.right} - ${p.left}))` }} data-wtlrange={id} data-wtltiny />
    : <div className="wtl-range" style={{ left: p.left, width: `calc(${p.right} - ${p.left})` }} data-wtlrange={id}>
      {p.handA && <span className="wtl-hand a" onMouseDown={p.onHand("a")} role="slider" aria-label="จุดเริ่มของช่วง" aria-valuenow={p.r.a} tabIndex={-1} data-wtlhand="a" />}
      {p.handB && <span className="wtl-hand b" onMouseDown={p.onHand("b")} role="slider" aria-label="จุดจบของช่วง" aria-valuenow={p.r.b} tabIndex={-1} data-wtlhand="b" />}
    </div>;
}
