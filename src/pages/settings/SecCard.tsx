/* การ์ดหนึ่งหัวข้อในหน้าตั้งค่า · วาดของข้างในเฉพาะหัวข้อที่เปิด (BUGS ข้อ 693.2)
   เดิมวาดครบ 25 หัวข้อพร้อมกันแล้วซ่อนไว้ กดหัวข้อเดียวคิดใหม่ทั้ง 25 เปิดหน้าตั้งค่าครั้งแรกช้ากว่าหน้าอื่นหลายเท่า
   หัวข้อที่ยังไม่เคยเปิด มีแต่กรอบเปล่า · หัวข้อที่เคยเปิดแล้วเก็บของเดิมไว้ ที่พิมพ์ค้างไม่หาย กลับมาเปิดแล้วคิดใหม่ด้วยค่าล่าสุด */
import { createContext, startTransition, useContext, useEffect, useRef, useState } from "react";
import { usePageActive } from "../../lib/pageActive";
import { SET_GROUPS } from "./data";
import { usePark } from "../../lib/liveDom";

/** หัวข้อที่เตรียมไว้แล้ว */
const WarmCtx = createContext<ReadonlySet<string>>(new Set());
/** สองหัวข้อนี้วาดของเฉพาะตอนเปิดอยู่ เตรียมไว้ไม่ได้อะไร */
const WARM = SET_GROUPS.flatMap((g) => g.items.map((x) => x.id)).filter((id) => id !== "log" && id !== "tips");

/** เปิดหน้าตั้งค่าแล้ว เตรียมหัวข้ออื่นทีละข้อตอนเครื่องว่าง · กดอะไรอยู่ งานเตรียมหยุดให้ก่อน ออกจากหน้านี้หยุดเตรียม */
export function WarmSections({ children }: { children: React.ReactNode }) {
  const active = usePageActive(), [n, setN] = useState(0);
  const [ready, setReady] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!active || n >= WARM.length) return;
    let idle = 0;
    const t = window.setTimeout(() => { idle = requestIdleCallback(() => startTransition(() => { setReady((r) => new Set(r).add(WARM[n])); setN(n + 1); }), { timeout: 500 }); }, n ? 40 : 700);
    return () => { window.clearTimeout(t); if (idle) cancelIdleCallback(idle); };
  }, [active, n]);
  return <WarmCtx.Provider value={ready}>{children}</WarmCtx.Provider>;
}

/** เก็บของที่วาดไว้ คิดใหม่เฉพาะตอนเปิดอยู่กับจังหวะที่ปิด */
function useKept(on: boolean, children: React.ReactNode, warm: boolean) {
  const kept = useRef<React.ReactNode>(null), was = useRef(false);
  // จังหวะที่ออกจากหัวข้อ คิดใหม่อีกหนึ่งครั้ง ของข้างในรู้ว่าปิดแล้ว (เช่น ตารางบันทึกที่ต้องอ่านใหม่ทุกครั้งที่เปิด) แล้วค่อยหยุด
  // warm เตรียมไว้ล่วงหน้าหนึ่งครั้งตอนเครื่องว่าง กดครั้งแรกจึงเร็วเท่าครั้งต่อไป
  if (on || was.current || (warm && kept.current === null)) kept.current = children;
  was.current = on;
  return kept.current;
}

/** กลุ่มหัวข้อที่อยู่ไฟล์เดียวกัน ไม่มีหัวข้อไหนในกลุ่มเปิดอยู่ก็ไม่คิดทั้งไฟล์ · hide ซ่อนทั้งกลุ่มเอง ใช้กับไฟล์ที่ไม่ได้ใช้ SecCard */
export function SecGroup({ ids, sec, hide, children }: { ids: string[]; sec: string; hide?: boolean; children: React.ReactNode }) {
  const ready = useContext(WarmCtx);
  const on = ids.includes(sec), node = useKept(on, children, ids.some((x) => ready.has(x))), box = useRef<HTMLDivElement>(null);
  usePark(box, on);
  return hide ? <div ref={box} style={{ display: on ? "contents" : "none" }}>{node}</div> : <>{node}</>;
}

export default function SecCard({ id, sec, children, ...rest }: { id: string; sec: string; children: React.ReactNode } & React.HTMLAttributes<HTMLDivElement> & { "data-keepcolor"?: boolean }) {
  const on = sec === id, node = useKept(on, children, useContext(WarmCtx).has(id)), box = useRef<HTMLDivElement>(null);
  usePark(box, on);
  return <div ref={box} className="setcard" data-setcard={id} hidden={!on} {...rest}>{node}</div>;
}
