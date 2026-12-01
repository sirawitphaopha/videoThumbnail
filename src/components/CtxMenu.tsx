/* เมนูคลิกขวากลางของทั้งโปรแกรม (BUGS ข้อ 163.7 ทำครั้งแรกที่ชั้นวาง · ข้อ 164.5 ย้ายมาเป็นตัวกลาง ใช้ทุกจุดที่คลิกขวาได้)
   รายการข้อของแต่ละเมนูอยู่ทะเบียน lib/ctxMenus.ts ข้อที่ซ่อนในหน้าตั้งค่าไม่ขึ้นเอง
   ข้อที่ทำไม่ได้จางเป็นสีปุ่มที่กดไม่ได้ ชี้แล้วบอกเหตุผล · ข้อที่มีเมนูย่อยชี้หรือกดแล้วกางกล่องย่อยออกด้านขวาของข้อนั้น ชิดขอบจอกางไปซ้าย (BUGS ข้อ 175.62)
   วัดขนาดก่อนขึ้นจอ ชิดขอบกางกลับทาง (สกิล popup-fit) · Esc ปิดชั้นบนสุด กดข้างนอกหรือย่อขยายหน้าต่างปิด · ลูกศรขึ้นลง Home End เลื่อนข้อ */
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useClickOutside, useEscClose } from "../lib/popup";
import { isShown, useCtxHidden } from "../lib/ctxMenus";

export type CtxItem = {
  id: string; label: string; icon?: ReactNode;
  /** เหตุผลที่กดไม่ได้ · null หรือไม่ส่ง = กดได้ */
  why?: string | null;
  run?: () => void;
  /** ข้อที่เลือกอยู่ ขึ้นเครื่องหมายถูกท้ายข้อ (เมนูย่อยเลือกแทร็ก BUGS ข้อ 175.90) */
  on?: boolean;
  /** ข้อย่อย กดข้อนี้แล้วกาง */
  sub?: CtxItem[];
  /** แถวให้ดาวห้าดวง */
  stars?: { value: number; onRate: (n: number) => void };
};

const STAR = "M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.7l6.2-.9z";

/** bounds กรอบที่เมนูต้องอยู่ข้างใน ไม่ส่ง = ทั้งหน้าต่าง · center วางเมนูข้างเมาส์ ให้จุดที่คลิกอยู่กลางความสูงของเมนู ไม่ชิดบนไม่ชิดล่าง (เมนูบนภาพหนัง BUGS ข้อ 175.97 "กึ่งกลางก็ข้างๆเมาส์สิวะ") */
/** minWidth ความกว้างขั้นต่ำของเมนู เมนูที่กางจากแถบให้กว้างเท่าแถบ (BUGS ข้อ 178.18) */
export default function CtxMenu({ menu, title, x, y, groups, onClose, attrs, bounds, center, minWidth }: { menu: string; title: string; x: number; y: number; groups: CtxItem[][]; onClose: () => void; attrs?: Record<string, string>; bounds?: { left: number; top: number; right: number; bottom: number } | null; center?: boolean; minWidth?: number }) {
  useCtxHidden();
  const ref = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const flyRef = useRef<HTMLDivElement>(null);
  const [fly, setFly] = useState<{ left: number; top: number } | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEscClose(true, onClose);
  useClickOutside(true, ref, onClose);
  const shown = groups.map((g) => g.filter((it) => isShown(menu, it.id))).filter((g) => g.length);
  useLayoutEffect(() => {
    const el = boxRef.current; if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight, pad = 8;
    const L = bounds ? bounds.left : 0, T = bounds ? bounds.top : 0, W = bounds ? bounds.right : window.innerWidth, H = bounds ? bounds.bottom : window.innerHeight;
    if (center) {
      const left = x + w + pad > W ? Math.max(L + pad, x - w) : x;
      setPos({ left, top: Math.max(T + pad, Math.min(Math.round(y - h / 2), H - h - pad)) });
      return;
    }
    const left = x + w + pad > W ? Math.max(L + pad, x - w) : x;
    const top = y + h + pad > H ? Math.max(T + pad, Math.min(y - h, H - h - pad)) : Math.max(T + pad, y);
    setPos({ left, top });
  }, [x, y]);
  // กล่องย่อยข้างขวาของข้อที่กาง ชิดขอบขวาของจอแล้วไปข้างซ้าย ล้นล่างแล้วดันขึ้น
  useLayoutEffect(() => {
    const fl = flyRef.current, item = open ? boxRef.current?.querySelector<HTMLElement>(`[data-mm="${CSS.escape(open)}"]`) : null;
    if (!fl || !item) { setFly(null); return; }
    const r = item.getBoundingClientRect(), w = fl.offsetWidth, h = fl.offsetHeight, pad = 8;
    const L = bounds ? bounds.left : 0, T = bounds ? bounds.top : 0, W = bounds ? bounds.right : window.innerWidth, H = bounds ? bounds.bottom : window.innerHeight;
    const left = r.right - 2 + w + pad > W ? Math.max(L + pad, r.left - w + 2) : r.right - 2;
    const top = Math.max(T + pad, Math.min(r.top - 6, H - h - pad));
    setFly((f) => (f && f.left === left && f.top === top ? f : { left, top }));
  }, [open, pos]);
  // โฟกัสข้อแรกที่กดได้หลังเมนูขึ้นจอแล้ว (ตอนวัดขนาดเมนูยังซ่อนอยู่ โฟกัสไม่ได้)
  const focused = useRef(false);
  useLayoutEffect(() => { if (pos && !focused.current) { focused.current = true; ref.current?.querySelector<HTMLButtonElement>("[role=menuitem]:not([aria-disabled=true])")?.focus(); } }, [pos]);
  useLayoutEffect(() => {
    const close = () => onClose();
    window.addEventListener("resize", close); window.addEventListener("blur", close);
    return () => { window.removeEventListener("resize", close); window.removeEventListener("blur", close); };
  }, [onClose]);
  const keys = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const all = [...(ref.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? [])];
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    const j = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : (i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length;
    all[j]?.focus();
  };
  const btn = (it: CtxItem, sub = false): ReactNode => {
    if (it.stars) {
      const v = it.stars.value, rate = it.stars.onRate;
      return (
        <div key={it.id} className="mm-stars" role="group" aria-label={`${it.label} ตอนนี้ ${v} ดาว`} data-mmstars={v}>
          <span className="mm-lbl">{it.label}</span>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="menuitem" className={"star" + (n <= v ? " on" : "")} aria-label={v === n ? `ล้างคะแนน ${n} ดาว` : `ให้ ${n} ดาว`}
              title={v === n ? "กดอีกครั้งเพื่อล้างคะแนน" : `ให้ ${n} ดาว`} onClick={() => { onClose(); rate(v === n ? 0 : n); }} data-mmstar={n}>
              <svg width="14" height="14" viewBox="0 0 24 24" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d={STAR} /></svg>
            </button>
          ))}
        </div>
      );
    }
    const hasSub = !!it.sub?.length;
    const isOpen = open === it.id;
    return (
      <Fragment key={it.id}>
        <button type="button" role="menuitem" className={"mm-item" + (it.why ? " off" : "") + (sub ? " sub" : "")} aria-disabled={it.why ? true : undefined} aria-expanded={hasSub ? isOpen : undefined}
          title={it.why ? `${it.label}ไม่ได้ ${it.why}` : undefined}
          // ชี้ข้อที่มีเมนูย่อยแล้วกางเลย ไม่ต้องกด (BUGS ข้อ 175.62 "เอาไปชี้ที่เครื่องเล่นอื่นทำไมมันไม่มี icon โปรแกรมอื่นออกมาให้เลือก")
          onMouseEnter={() => { if (!sub) setOpen(hasSub && !it.why ? it.id : null); }}
          onClick={() => { if (it.why) return; if (hasSub) { setOpen(isOpen ? null : it.id); return; } onClose(); it.run?.(); }} data-mm={it.id}>
          {/* ข้อในกล่องย่อยที่ไม่มีไอคอน ไม่เว้นช่องไอคอนด้านหน้า (BUGS ข้อ 175.90 "เว้นช่องไฟไว้ทำไม") */}
          {(!sub || it.icon) && <span className="mm-ic">{it.icon}</span>}<span className="mm-lbl">{it.label}</span>
          {it.on && <svg className="mm-on" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-label="เลือกอยู่"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
          {hasSub && <svg className="mm-more" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>}
        </button>
      </Fragment>
    );
  };
  const openItem = shown.flat().find((it) => it.id === open && it.sub?.length);
  return (
    <div ref={ref} style={{ display: "contents" }}>
    <div ref={boxRef} className="mm pop-in" role="menu" aria-label={`เมนูของ ${title}`} onKeyDown={keys} onContextMenu={(e) => e.preventDefault()}
      style={{ left: pos?.left ?? x, top: pos?.top ?? y, visibility: pos ? "visible" : "hidden", minWidth }} data-ctxmenu={menu} {...attrs}>
      <div className="mm-head" title={title}>{title}</div>
      {shown.length === 0
        ? <div className="mm-empty small" data-mmempty>ซ่อนทุกข้อของเมนูนี้ไว้ เปิดได้ในหน้าตั้งค่าหัวข้อเมนูคลิกขวา</div>
        : shown.map((g, i) => <Fragment key={i}>{i > 0 && <div className="mm-sep" role="separator" />}{g.map((it) => btn(it))}</Fragment>)}
    </div>
    {openItem && <div ref={flyRef} className="mm mm-fly" role="menu" aria-label={openItem.label} onMouseEnter={() => setOpen(openItem.id)}
      style={{ left: fly?.left ?? 0, top: fly?.top ?? 0, visibility: fly ? "visible" : "hidden" }} data-mmfly={openItem.id}>{openItem.sub!.map((s2) => btn(s2, true))}</div>}
    </div>
  );
}

/** คัดลอกข้อความ · ตัวตรวจในโหมดพัฒนาเก็บลง __shelfClipOut ไม่แตะคลิปบอร์ดของคนที่ใช้คอม */
export async function copyText(text: string) {
  const w = window as unknown as { __shelfClipOut?: string[] };
  if (import.meta.env.DEV && w.__shelfClipOut) { w.__shelfClipOut.push(text); return; }
  await navigator.clipboard.writeText(text);
}

/** สถานะเมนูที่เปิดอยู่ · open(x, y, ค่าเฉพาะของเมนู) */
export function useCtx<T>() {
  const [at, setAt] = useState<{ x: number; y: number; v: T } | null>(null);
  return { at, open: (e: { clientX: number; clientY: number; preventDefault: () => void }, v: T) => { e.preventDefault(); setAt({ x: e.clientX, y: e.clientY, v }); }, close: () => setAt(null) };
}
