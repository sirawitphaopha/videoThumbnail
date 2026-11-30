/* ภาพที่ค้างในที่ว่างของหน้าต่างเลือกช่วงตอนไม่ได้ชี้เส้นเวลา (BUGS ข้อ 175.15 พี่กันถาม "เเล้วทำไมเอาเมส์ออกเเล้วภาพมันไม่คงอยู่ล่่ะ")
   เดิมเมาส์ออกจากเส้นแล้วภาพหาย กลับเป็นกรอบคำแนะนำ · ตอนนี้ขึ้นภาพตรงเฟรมเริ่มของช่วงที่เลือกค้างไว้ วางเหนือจุดนั้นบนเส้นทั้งเรื่อง
   เลือกหรือลากช่วงใหม่แล้วภาพเปลี่ยนตาม · ภาพตรงเฟรมยังไม่มา ใช้ภาพตอนชี้ของคีย์เฟรมก่อนจุดนั้นหรือภาพที่ใกล้ที่สุดไปก่อน (peekCache.ts)
   กดภาพแล้วเปิดตัวดูรูปเต็มจอ เป็นภาพขนาดจริงของหนังตรงเฟรมเริ่มของช่วง (BUGS ข้อ 175.16 "ให้กดขยายได้") */
import { useEffect, useRef, useState } from "react";
import ImageViewer from "../../components/ImageViewer";
import { vidApi, type VidTable } from "../../lib/api";
import { seekOf, type Framerate } from "../../lib/vidFrames";
import { cachedPeek, framePeek, onPeekCached } from "../watch/peekCache";
import { sceneStep, scenesOf } from "../../lib/sceneJob";
import { clock } from "./grabCalc";

const PEEK_H = 108;

export default function RestPeek(p: { movie: string; table: VidTable; fr: Framerate; n: number; durMs: number; aspect: number; band: HTMLDivElement | null; hidden?: boolean }) {
  const [, setVer] = useState(0);
  const [bw, setBw] = useState(0);
  const [shot, setShot] = useState<{ a: number; url: string } | null>(null);
  /** ภาพขยาย n เฟรมที่ดูอยู่ (เดินทีละเฟรมได้ BUGS ข้อ 175.21) */
  const [big, setBig] = useState<{ n: number; src: string; thumb: string; rect: DOMRect } | null>(null);
  /** ภาพขนาดเต็มที่ถอดไว้ ตามเลขเฟรม ขอทีละ 8 เฟรมในทิศที่เดิน กดลูกศรต่อกันแล้วขึ้นทันที เก็บไม่เกิน 64 เฟรม */
  const fullCache = useRef(new Map<number, string>());
  /** ภาพขยายที่ดูอยู่ล่าสุด ตัวดูรูปจำคำสั่งลูกศรไว้ตั้งแต่ตอนเปิด คำสั่งจึงต้องอ่านเฟรมปัจจุบันจากตรงนี้ ไม่ใช่จากค่าตอนสร้างคำสั่ง */
  const bigRef = useRef(big);
  bigRef.current = big;
  const [opening, setOpening] = useState(false);
  /** ภาพที่ขึ้นล่าสุดกับเวลาของภาพนั้น เลือกจุดใหม่แล้วภาพเดิมค้างจนภาพใหม่มา สลับทีเดียว ไม่ขึ้นตัวหมุนคั่น (BUGS ข้อ 175.104 "เอาออกจากตอนเลือกเเตกเฟรมด้วย") */
  const last = useRef<{ movie: string; img: string; ms: number } | null>(null);
  useEffect(() => onPeekCached(() => setVer((v) => v + 1)), []);
  useEffect(() => {
    const el = p.band;
    if (!el) return;
    const ro = new ResizeObserver(() => setBw(el.clientWidth));
    ro.observe(el);
    setBw(el.clientWidth);
    return () => ro.disconnect();
  }, [p.band]);
  // ภาพเล็กตรงเฟรมเริ่มของช่วง ขอหลังช่วงนิ่ง 120 ms (พิมพ์เวลาทีละตัวไม่ขอทุกตัว) คำตอบของช่วงเก่าที่มาทีหลังไม่ใช้
  useEffect(() => {
    let live = true;
    const a = p.n;
    const tm = setTimeout(() => { vidApi.frames(p.movie, seekOf(p.table, a), 1, PEEK_H).then((v) => { if (live && v[0]) setShot({ a, url: v[0] }); }, () => {}); }, 120);
    return () => { live = false; clearTimeout(tm); };
  }, [p.movie, p.n]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!bw) return null;
  const keys = p.table.keys;
  let key = 0;
  for (let lo = 0, hi = keys.length - 1; lo <= hi;) { const m = (lo + hi) >> 1; if (keys[m] <= p.n) { key = keys[m]; lo = m + 1; } else hi = m - 1; }
  // ภาพตรงเฟรมจากที่ถอดไว้ของเส้นใกล้ช่วงที่เลือกขึ้นทันที ไม่ต้องรอขอภาพแยก (BUGS ข้อ 175.22)
  const exact = (shot?.a === p.n ? shot.url : null) ?? framePeek(p.movie, p.n);
  // ใช้ภาพคีย์เฟรมได้เฉพาะเมื่อจุดเริ่มอยู่ตรงคีย์เฟรมนั้นพอดี ไม่เอาภาพของจุดอื่นมาแทน อาจเป็นคนละฉาก (BUGS ข้อ 175.43)
  const img = exact ?? (key === p.n ? cachedPeek(p.movie, key) : null);
  const peekW = Math.round(PEEK_H * (p.aspect > 0.2 && p.aspect < 5 ? p.aspect : 16 / 9));
  if (img) last.current = { movie: p.movie, img, ms: p.fr.timeAt(p.n) };
  const shown = img ? last.current : last.current?.movie === p.movie ? last.current : null;
  const ms = shown?.ms ?? p.fr.timeAt(p.n);
  // อยู่กลางที่ว่างเสมอ (BUGS ข้อ 175.23 พี่กันบอก "รูปมันไปอยู่ฝั่งซ้ายทำไม ต้องกลางนี่" เดิมวางเหนือจุดเริ่มของช่วงบนเส้นทั้งเรื่อง)
  const x = bw / 2;
  const name = p.movie.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, "") ?? "";
  // กดภาพ ขอภาพขนาดจริงตรงเฟรมเริ่มของช่วงแล้วเปิดตัวดูรูปเต็มจอ ระหว่างขอขึ้นตัวหมุนบนภาพ
  const fullH = Math.min(2160, Math.max(90, p.table.h)), count = p.table.times.length;
  const fullOf = async (n: number, dir: 1 | -1) => {
    const hit = fullCache.current.get(n);
    if (hit) return hit;
    const start = dir > 0 ? n : Math.max(0, n - 7);
    const v = await vidApi.frames(p.movie, seekOf(p.table, start), 8, fullH);
    v.forEach((u, i) => fullCache.current.set(start + i, u));
    while (fullCache.current.size > 64) fullCache.current.delete(fullCache.current.keys().next().value as number);
    return fullCache.current.get(n) ?? v[0] ?? null;
  };
  const open = (e: React.MouseEvent | React.KeyboardEvent) => {
    if (opening || !img) return;
    const rect = (e.currentTarget as HTMLElement).querySelector("img")?.getBoundingClientRect() ?? (e.currentTarget as HTMLElement).getBoundingClientRect();
    setOpening(true);
    fullOf(p.n, 1).then((u) => { if (u) setBig({ n: p.n, src: u, thumb: img, rect }); }, () => {}).finally(() => setOpening(false));
  };
  // เดินทีละเฟรมหรือกระโดดฉากในภาพขยาย (ลูกศรซ้ายขวาของตัวดูรูป กับเมนูฉาก) ภาพเดิมเป็นภาพย่อระหว่างรอ (BUGS ข้อ 175.21)
  const go = (n: number, dir: 1 | -1) => {
    const cur = bigRef.current;
    if (!cur) return;
    const m = Math.max(0, Math.min(count - 1, n));
    if (m === cur.n) return;
    const prev = cur.src;
    setBig((b) => (b ? { ...b, n: m } : b));
    fullOf(m, dir).then((u) => { if (u) setBig((b) => (b && b.n === m ? { ...b, src: u, thumb: prev } : b)); }, () => {});
  };
  const scenes = scenesOf(p.table).list;
  return (
    <>
      <div className="wtl-peek rest" style={{ left: x, visibility: p.hidden ? "hidden" : undefined }} aria-hidden={p.hidden || undefined} role="button" tabIndex={0} aria-label="ดูภาพขนาดเต็มของจุดเริ่มของช่วงที่เลือก"
        onClick={open} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(e); } }} data-wtlrest>
        {shown ? <span className="wtl-peekimg"><img src={shown.img} alt="" style={{ width: peekW }} data-wtlexact={img ? "1" : "0"} />{opening && <span className="spinner" role="status" aria-label="กำลังโหลดภาพขนาดเต็ม" />}</span>
          : <span className="wtl-peekwait" style={{ width: peekW }} role="status" aria-label="กำลังโหลดภาพ" data-wtlwait><span className="spinner" /></span>}
        <b>{clock(ms, false)} จุดที่เลือก</b>
      </div>
      {big && <ImageViewer src={big.src} thumb={big.thumb} originRect={big.rect} onClose={() => setBig(null)}
        info={{ name: `${name} ${clock(p.fr.timeAt(big.n))} เฟรม ${big.n.toLocaleString("en-US")}`, origDimText: `${p.table.w} × ${p.table.h}` }}
        hasPrev={big.n > 0} hasNext={big.n < count - 1} onPrev={() => go((bigRef.current?.n ?? p.n) - 1, -1)} onNext={() => go((bigRef.current?.n ?? p.n) + 1, 1)}
        menuActions={[
          { label: "ไปฉากก่อนหน้า", onClick: () => { const s0 = sceneStep(scenes, bigRef.current?.n ?? p.n, -1); if (s0 != null) go(s0, -1); } },
          { label: "ไปฉากถัดไป", onClick: () => { const s1 = sceneStep(scenes, bigRef.current?.n ?? p.n, 1); if (s1 != null) go(s1, 1); } },
          { label: "กลับไปจุดที่เลือก", onClick: () => go(p.n, 1) },
        ]} />}
    </>
  );
}
