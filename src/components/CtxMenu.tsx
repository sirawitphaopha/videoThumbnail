/* เมนูคลิกขวากลางของทั้งโปรแกรม (BUGS ข้อ 163.7 ทำครั้งแรกที่ชั้นวาง · ข้อ 164.5 ย้ายมาเป็นตัวกลาง ใช้ทุกจุดที่คลิกขวาได้)
   รายการข้อของแต่ละเมนูอยู่ทะเบียน lib/ctxMenus.ts ข้อที่ซ่อนในหน้าตั้งค่าไม่ขึ้นเอง
   ข้อที่ทำไม่ได้จางเป็นสีปุ่มที่กดไม่ได้ ชี้แล้วบอกเหตุผล · ข้อที่มีเมนูย่อยชี้หรือกดแล้วกางกล่องย่อยออกด้านขวาของข้อนั้น ชิดขอบจอกางไปซ้าย (BUGS ข้อ 175.62)
   วัดขนาดก่อนขึ้นจอ ชิดขอบกางกลับทาง (สกิล popup-fit) · Esc ปิดชั้นบนสุด กดข้างนอกหรือย่อขยายหน้าต่างปิด · ลูกศรขึ้นลง Home End เลื่อนข้อ */
import { CodeText } from "./JavCode";
import { MmCheck, MmMore, type CtxItem } from "./ctxMenuParts";
import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useClickOutside, useEscClose } from "../lib/popup";
import { isShown, noteSeen, useCtxHidden } from "../lib/ctxMenus";

export { copyText, useCtx, type CtxItem } from "./ctxMenuParts";

/** อยู่ในหน้าตั้งค่า ชิ้นเมนูจริงของแต่ละหน้าที่วางในนี้เข้าโหมดตัวอย่างเอง (BUGS ข้อ 286.3) */
/** report รับรายการข้อจริงของเมนูที่วางอยู่ หน้าตั้งค่าเอาชื่อและข้อย่อยไปทำรายการติ๊ก (BUGS ข้อ 286.4) */
export const CtxDemo = createContext<{ report?: (g: CtxItem[][]) => void } | null>(null);

const STAR = "M12 3l2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.7l6.2-.9z";

/** bounds กรอบที่เมนูต้องอยู่ข้างใน ไม่ส่ง = ทั้งหน้าต่าง · center วางเมนูข้างเมาส์ ให้จุดที่คลิกอยู่กลางความสูงของเมนู ไม่ชิดบนไม่ชิดล่าง (เมนูบนภาพหนัง BUGS ข้อ 175.97 "กึ่งกลางก็ข้างๆเมาส์สิวะ") */
/** minWidth ความกว้างขั้นต่ำของเมนู เมนูที่กางจากแถบให้กว้างเท่าแถบ (BUGS ข้อ 178.18) · ส่งแล้วเมนูกว้างตามชื่อได้ถึงขอบหน้าต่าง ไม่ติดเพดาน 320 จุด (BUGS ข้อ 178.22 ชื่อโฟลเดอร์ยาวดันลูกศรตกขอบ) */
/** sub บรรทัดที่สองใต้หัวเมนู ตรึงไม่วิ่ง เช่นเวลาและเฟรมของภาพ (BUGS ข้อ 203.56) */
/** demo ตัวอย่างในหน้าตั้งค่า วางนิ่งในการ์ด ชี้แล้วกางเมนูย่อยได้จริง กดแล้วไม่ทำงาน ไม่ปิดเอง ไม่จดลงทะเบียน (BUGS ข้อ 286.1 พี่กันสั่ง "เราอยากให้มันกดได้จริงๆ มีตัวเลือกออกมาได้" · "คือยกมาหมด") */
/** width ความกว้างตายตัว เมนูที่ต้องกว้างเท่าปุ่มที่กางพอดี (BUGS ข้อ 352 พี่กันสั่ง "ต้องยาวให้เท่ากัน") ชื่อยาวกว่าที่ว่างถูกตัด ป้ายจำนวนกับลูกศรยังอยู่ */
export default function CtxMenu({
  menu,
  title,
  sub,
  x,
  y,
  groups,
  onClose,
  attrs,
  bounds,
  center,
  minWidth,
  width,
  demo: demoProp = false,
}: {
  menu: string;
  title: string;
  sub?: string;
  x: number;
  y: number;
  groups: CtxItem[][];
  onClose: () => void;
  attrs?: Record<string, string>;
  bounds?: { left: number; top: number; right: number; bottom: number } | null;
  center?: boolean;
  minWidth?: number;
  width?: number;
  demo?: boolean;
}) {
  useCtxHidden();
  const demoCtx = useContext(CtxDemo);
  const demo = demoProp || !!demoCtx;
  useEffect(() => {
    demoCtx?.report?.(groups);
  });
  const ref = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const flyRef = useRef<HTMLDivElement>(null);
  const [fly, setFly] = useState<{ left: number; top: number } | null>(null);
  /** เมนูย่อยชั้นที่สอง กางจากข้อในกล่องย่อย (BUGS ข้อ 179.14 พี่กันสั่ง "เราหมายถึงให้มี > เลื่อกการบีบอัด") */
  const fly2Ref = useRef<HTMLDivElement>(null);
  const [fly2, setFly2] = useState<{ left: number; top: number } | null>(null);
  const [open2, setOpen2] = useState<string | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEscClose(!demo, onClose);
  useClickOutside(!demo, ref, onClose);
  // ตัวอย่าง กดข้างนอกหรือเลื่อนหน้า หุบเมนูย่อย
  useClickOutside(demo && !!open, ref, () => {
    setOpen(null);
    setOpen2(null);
  });
  useEffect(() => {
    if (!demo || !open) return;
    const f = () => {
      setOpen(null);
      setOpen2(null);
    };
    window.addEventListener("scroll", f, true);
    return () => window.removeEventListener("scroll", f, true);
  }, [demo, open]);
  // ข้อที่ทะเบียนยังไม่มี จดให้หน้าตั้งค่าขึ้นตามเอง (BUGS ข้อ 282.1) · เก็บภาพรวมเมนูให้ตัวอย่างในหน้าตั้งค่าโคลน (ข้อ 286.1)
  useEffect(() => {
    if (demo) return;
    noteSeen(menu, groups);
  }, [menu]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = groups.map((g) => g.filter((it) => isShown(menu, it.id))).filter((g) => g.length);
  // กรอบที่เมนูต้องอยู่ข้างใน · ขอบบนเริ่มใต้แถบชื่อโปรแกรม เมนูยาวไม่ทับแถบบน (BUGS ข้อ 951.4 เมนูที่ปกในแดชบอร์ดเริ่มที่ 8 พิกเซล หัวเมนูโดนแถบชื่อโปรแกรมบัง)
  const L = bounds?.left ?? 0,
    T = bounds?.top ?? (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--titlebar-h")) || 0),
    W = bounds?.right ?? window.innerWidth,
    H = bounds?.bottom ?? window.innerHeight;
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el || demo) return;
    const w = el.offsetWidth,
      h = el.offsetHeight,
      pad = 8;
    if (center) {
      const left = x + w + pad > W ? Math.max(L + pad, x - w) : x;
      setPos({ left, top: Math.max(T + pad, Math.min(Math.round(y - h / 2), H - h - pad)) });
      return;
    }
    const left = x + w + pad > W ? Math.max(L + pad, x - w) : x;
    const top = y + h + pad > H ? Math.max(T + pad, Math.min(y - h, H - h - pad)) : Math.max(T + pad, y);
    setPos({ left, top });
  }, [x, y, center, demo, L, T, W, H]);
  // กล่องย่อยข้างขวาของข้อที่กาง ชิดขอบขวาของจอแล้วไปข้างซ้าย ล้นล่างแล้วดันขึ้น
  useLayoutEffect(() => {
    const fl = flyRef.current,
      item = open ? boxRef.current?.querySelector<HTMLElement>(`[data-mm="${CSS.escape(open)}"]`) : null;
    if (!fl || !item) {
      setFly(null);
      return;
    }
    const r = item.getBoundingClientRect(),
      w = fl.offsetWidth,
      h = fl.offsetHeight,
      pad = 8;
    const left = r.right - 2 + w + pad > W ? Math.max(L + pad, r.left - w + 2) : r.right - 2;
    const top = Math.max(T + pad, Math.min(r.top - 6, H - h - pad));
    setFly((f) => (f && f.left === left && f.top === top ? f : { left, top }));
  }, [open, pos, demo, L, T, W, H]);
  // กล่องย่อยชั้นที่สองข้างขวาของข้อในกล่องย่อย ชิดขอบขวาของจอแล้วไปข้างซ้าย ล้นล่างแล้วดันขึ้น
  useLayoutEffect(() => {
    const fl = fly2Ref.current,
      item = open2 ? flyRef.current?.querySelector<HTMLElement>(`[data-mm="${CSS.escape(open2)}"]`) : null;
    if (!fl || !item) {
      setFly2(null);
      return;
    }
    const r = item.getBoundingClientRect(),
      w = fl.offsetWidth,
      h = fl.offsetHeight,
      pad = 8;
    const left = r.right - 2 + w + pad > W ? Math.max(L + pad, r.left - w + 2) : r.right - 2;
    const top = Math.max(T + pad, Math.min(r.top - 6, H - h - pad));
    setFly2((f) => (f && f.left === left && f.top === top ? f : { left, top }));
  }, [open2, fly, L, T, W, H]);
  // โฟกัสข้อแรกที่กดได้หลังเมนูขึ้นจอแล้ว (ตอนวัดขนาดเมนูยังซ่อนอยู่ โฟกัสไม่ได้)
  const focused = useRef(false);
  useLayoutEffect(() => {
    if (pos && !focused.current && !demo) {
      focused.current = true;
      ref.current?.querySelector<HTMLButtonElement>("[role=menuitem]:not([aria-disabled=true])")?.focus();
    }
  }, [pos, demo]);
  useLayoutEffect(() => {
    if (demo) return;
    const close = () => onClose();
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [onClose, demo]);
  const keys = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const all = [...(ref.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? [])];
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    const j =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? all.length - 1
          : (i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length;
    all[j]?.focus();
  };
  /** lvl 0 เมนูหลัก 1 กล่องย่อย 2 กล่องย่อยชั้นที่สอง */
  /** slot รายการนี้มีเครื่องหมายถูกอย่างน้อยหนึ่งข้อ ข้อที่ไม่มีวางช่องว่างเท่าเครื่องหมายถูก ข้อความท้ายข้อตรงแนวทุกข้อ (BUGS ข้อ 179.12 "เราบอกให้เว้นที่ให้ icon") */
  const btn = (it: CtxItem, lvl = 0, slot = false): ReactNode => {
    const sub = lvl > 0;
    if (it.stars) {
      const v = it.stars.value,
        rate = it.stars.onRate;
      return (
        <div key={it.id} className="mm-stars" role="group" aria-label={`${it.label} ตอนนี้ ${v} ดาว`} data-mmstars={v}>
          <span className="mm-lbl">{it.label}</span>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="menuitem"
              className={"star" + (n <= v ? " on" : "")}
              aria-label={v === n ? `ล้างคะแนน ${n} ดาว` : `ให้ ${n} ดาว`}
              title={v === n ? "กดอีกครั้งเพื่อล้างคะแนน" : `ให้ ${n} ดาว`}
              onClick={() => {
                if (demo) return;
                onClose();
                rate(v === n ? 0 : n);
              }}
              data-mmstar={n}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
                <path d={STAR} />
              </svg>
            </button>
          ))}
        </div>
      );
    }
    const hasSub = !!it.sub?.length;
    const isOpen = lvl === 0 ? open === it.id : lvl === 1 ? open2 === it.id : false;
    return (
      <Fragment key={it.id}>
        <button
          type="button"
          role="menuitem"
          className={"mm-item" + (it.why ? " off" : "") + (sub ? " sub" : "")}
          aria-disabled={it.why ? true : undefined}
          aria-expanded={hasSub ? isOpen : undefined}
          // ชื่อลงท้ายตัวอังกฤษ เว้นวรรคก่อนคำว่าไม่ได้ ไม่งั้นติดกันเป็น HEICไม่ได้ (BUGS ข้อ 203.45.1)
          title={it.why ? `${it.label}${/[!-~]$/.test(it.label) ? " " : ""}ไม่ได้ ${it.why}` : undefined}
          // ชี้ข้อที่มีเมนูย่อยแล้วกางเลย ไม่ต้องกด (BUGS ข้อ 175.62 "เอาไปชี้ที่เครื่องเล่นอื่นทำไมมันไม่มี icon โปรแกรมอื่นออกมาให้เลือก")
          onMouseEnter={(e) => {
            // ชื่อที่ถูกตัดเพราะเมนูแคบ (เช่นเมนูโฟลเดอร์ที่กว้างเท่าปุ่ม) ชี้แล้วขึ้นชื่อเต็ม (BUGS ข้อ 354 พี่กันสั่ง "ควรมี tooltip") · ข้อที่กดไม่ได้ใช้คำอธิบายเหตุผลเดิม
            const lb = e.currentTarget.querySelector<HTMLElement>(".mm-lbl");
            if (!it.why && lb) e.currentTarget.title = lb.scrollWidth > lb.clientWidth + 1 ? it.label : "";
            if (lvl === 0) {
              setOpen(hasSub && !it.why ? it.id : null);
              setOpen2(null);
            } else if (lvl === 1) setOpen2(hasSub && !it.why ? it.id : null);
          }}
          onClick={() => {
            if (it.why) return;
            if (hasSub && lvl < 2) {
              if (lvl === 0) setOpen(isOpen ? null : it.id);
              else setOpen2(isOpen ? null : it.id);
              return;
            }
            if (demo) return;
            onClose();
            it.run?.();
          }}
          data-mm={it.id}
        >
          {/* ข้อในกล่องย่อยที่ไม่มีไอคอน ไม่เว้นช่องไอคอนด้านหน้า (BUGS ข้อ 175.90 "เว้นช่องไฟไว้ทำไม") */}
          {(!sub || it.icon) && <span className="mm-ic">{it.icon}</span>}
          {it.lead && <span className="mm-tag mm-lead">{it.lead}</span>}
          <span className="mm-lbl">{it.label}</span>
          {it.tag && <span className="mm-tag">{it.tag}</span>}
          {it.hint && <span className="mm-hint">{it.hint}</span>}
          {it.on && <MmCheck />}
          {slot && !it.on && !hasSub && <span className="mm-on mm-onslot" aria-hidden="true" />}
          {hasSub && <MmMore />}
        </button>
      </Fragment>
    );
  };
  const openItem = shown.flat().find((it) => it.id === open && it.sub?.length);
  const openItem2 = openItem?.sub?.find((it) => it.id === open2 && it.sub?.length);
  return (
    <div ref={ref} style={{ display: "contents" }}>
      <div
        ref={boxRef}
        className={demo ? "mm mm-demo" : "mm pop-in"}
        role="menu"
        aria-label={`เมนูของ ${title}`}
        onKeyDown={keys}
        onContextMenu={(e) => e.preventDefault()}
        style={
          demo
            ? undefined
            : {
                left: pos?.left ?? x,
                top: pos?.top ?? y,
                visibility: pos ? "visible" : "hidden",
                ...(width
                  ? { width, minWidth: width, maxWidth: width }
                  : { minWidth, maxWidth: minWidth ? "calc(100vw - 16px)" : undefined }),
              }
        }
        data-ctxmenu={demo ? undefined : menu}
        {...attrs}
      >
        {/* ชื่อวิ่งด้วย transform ของกล่องลูก ไม่ใช่ text-indent ความกว้างเมนูกับระยะที่วัดจึงไม่เปลี่ยนระหว่างวิ่ง (BUGS ข้อ 203.42) */}
        <div className="mm-head" title={title}>
          <span className="mm-run">
            <CodeText text={title} />
          </span>
        </div>
        {sub && (
          <div className="mm-headsub" data-mmheadsub>
            {sub}
          </div>
        )}
        {shown.length === 0 ? (
          <div className="mm-empty small" data-mmempty>
            ซ่อนทุกข้อของเมนูนี้ไว้ เปิดได้ในหน้าตั้งค่าหัวข้อเมนูคลิกขวา
          </div>
        ) : (
          shown.map((g, i) => (
            <Fragment key={i}>
              {i > 0 && <div className="mm-sep" role="separator" />}
              {g.map((it) =>
                btn(
                  it,
                  0,
                  shown.flat().some((x) => x.on),
                ),
              )}
            </Fragment>
          ))
        )}
      </div>
      {openItem && (
        // กล่องใหม่ทุกข้อ ไม่ใช้กล่องเดิมซ้ำ หน้าดูหนังจึงเห็นว่ากล่องเก่าไปกล่องใหม่มา แล้วย้ายช่องในภาพหนังตามทันที (BUGS ข้อ 1250)
        <div
          key={openItem.id}
          ref={flyRef}
          className="mm mm-fly"
          role="menu"
          aria-label={openItem.label}
          onMouseEnter={() => setOpen(openItem.id)}
          style={{ left: fly?.left ?? 0, top: fly?.top ?? 0, visibility: fly ? "visible" : "hidden" }}
          data-mmfly={openItem.id}
        >
          {openItem
            .sub!.filter((s2) => isShown(menu, s2.id))
            .map((s2) =>
              btn(
                s2,
                1,
                openItem.sub!.some((x) => x.on),
              ),
            )}
        </div>
      )}
      {openItem && openItem2 && (
        <div
          key={openItem2.id}
          ref={fly2Ref}
          className="mm mm-fly"
          role="menu"
          aria-label={openItem2.label}
          onMouseEnter={() => {
            setOpen(openItem.id);
            setOpen2(openItem2.id);
          }}
          style={{ left: fly2?.left ?? 0, top: fly2?.top ?? 0, visibility: fly2 ? "visible" : "hidden" }}
          data-mmfly={openItem2.id}
        >
          {openItem2
            .sub!.filter((s3) => isShown(menu, s3.id))
            .map((s3) =>
              btn(
                s3,
                2,
                openItem2.sub!.some((x) => x.on),
              ),
            )}
        </div>
      )}
    </div>
  );
}
