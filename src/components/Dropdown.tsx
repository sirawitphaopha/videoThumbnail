/* ดรอปดาวน์ที่ทำเอง ใช้แทนช่องเลือกของระบบทุกที่ที่มีข้อความไทย (form-input 6.12 ⑧)
   ✓ วัดที่ว่างก่อนกางด้วยตัววัดกลาง ล่างไม่พอพลิกขึ้น (popup-fit)
   ✓ ลูกศรขึ้นลงเลื่อน Enter เลือก Esc ปิด กดข้างนอกปิด (เมนูเลือกค่า ไม่มีงานค้าง)
   ✓ ตัวหนังสือในปุ่มไม่มีอะไรตัด ตัดที่ขอบปุ่มที่เดียว หัว ไ ใ โ ไม่โดนเฉือน
   ✓ ปุ่มกว้างเท่าตัวเลือกที่ยาวที่สุด ไม่หดกระตุกตอนเปลี่ยนค่า */
import { Swap } from "./icons";
import { Check as LuCheck } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { dropStyle, sideStyle, useDropPlacement, useSideFit } from "../lib/popupFit";
import { useClickOutside, useEscClose } from "../lib/popup";
import { IcChevronDown, IcSearch } from "./icons";
// ช่องพิมพ์ไทยแบบวาดตัวหนังสือแยกชั้น สระบนสระล่างไม่โดนตัด (BUGS ข้อ 495.1)
import ThaiInput from "./ThaiInput";

/** group หัวกลุ่มใหญ่ · sub หัวย่อยในกลุ่ม · ตัวเลือกเรียงตามกลุ่มมาแล้ว หัวขึ้นตอนกลุ่มเปลี่ยน */
export type DdOption<T extends string> = {
  value: T;
  label: string;
  group?: string;
  sub?: string;
  /** คำสั้นจาง ๆ ท้ายแถว เช่น ดูภาพรวม (BUGS ข้อ 42 "เน้นเนียน เน้นเนิร์ด") */
  note?: string;
  /** ป้ายเล็กหน้าชื่อ แบบป้าย PNG ของเมนูคลิกขวา เช่น จับคู่ (BUGS ข้อ 272) */
  lead?: string;
  /** เหตุผลที่เลือกแถวนี้ไม่ได้ · แถวจาง ชี้แล้วขึ้นเหตุผล กดไม่เลือก */
  off?: string;
  /** คำอธิบายตอนชี้ และค้นด้วยคำนี้ได้ เช่น ความหมายของแท็ก (BUGS ข้อ 584.145) */
  hint?: string;
};

export default function Dropdown<T extends string>(p: {
  options: DdOption<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  /** ข้อความบนปุ่ม · ไม่ส่ง = ใช้ป้ายของตัวเลือกที่เลือกอยู่ */
  display?: (opt: DdOption<T> | undefined) => string;
  /** ไอคอนหน้าข้อความบนปุ่ม (ไม่ส่ง = ไม่มี หน้าตาเดิม) · หัวหน้าคลังภาพ BUGS ข้อ 203.33 */
  icon?: React.ReactNode;
  /** ปุ่มยืดเต็มช่องไหม · ไม่ยืด = กว้างเท่าตัวเลือกที่ยาวที่สุด */
  stretch?: boolean;
  /** ช่องพิมพ์ค้นบนสุดของรายการ ค้นทั้งป้าย หัวกลุ่ม หัวย่อย (BUGS ข้อ 27 พี่กัน "ดีเลยย เอา") */
  search?: boolean;
  /** รายการลอยบนสุดของหน้า ไม่โดนกรอบที่เลื่อนได้ตัด (ใช้ในแถวของรายการที่เลื่อนในกรอบ เช่นคิวแปลงเสียง) */
  portal?: boolean;
  /** เหตุผลที่ตอนนี้เปลี่ยนค่าไม่ได้ · ปุ่มจาง ชี้แล้วขึ้นเหตุผล กดไม่กาง (สกิล button-feedback ปุ่มกดไม่ได้ต้องบอกเหตุผล) */
  disabled?: string;
  /** ข้อความเพิ่มที่ใช้กันความกว้างปุ่ม เมื่อข้อความบนปุ่มเปลี่ยนได้มากกว่าป้ายตัวเลือก (เช่น อัตโนมัติ 0.5 วินาที) ปุ่มไม่หดขยาย */
  sizes?: string[];
  /** ขอบขวาของรายการต้องไม่เลยจุดนี้ (พิกัดบนจอ) · ใช้กันรายการบังของสำคัญทางขวา เช่นแถบสีของกราฟความถี่ (BUGS ข้อ 77 ต่อ) */
  keepLeftOf?: () => number | null;
  /** รายการกว้างเท่าปุ่มพอดี ขอบซ้ายขวาตรงปุ่ม ปุ่มกันที่เผื่อเครื่องหมายถูกท้ายแถวไว้ 14 จุด (BUGS ข้อ 320 พี่กันสั่ง "ทำให้ปุ่มมันตรงกัน") */
  fit?: boolean;
  /** คำแนะนำในช่องค้นหา · ไม่ส่ง = "พิมพ์ค้น" (เดิมเขียนตัวอย่างของเสียงตายตัว ทุกดรอปดาวน์ที่ค้นได้ขึ้น alac 5.1 320 · BUGS ข้อ 143) */
  hint?: string;
  /** ปุ่มเสริมใต้ช่องค้นหา เช่น ปุ่มเรียงตามชื่อหรือจำนวน (BUGS ข้อ 399.1) */
  tools?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const [qy, setQy] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  // โฟกัสช่องค้นโดยไม่ให้หน้าเลื่อน (autoFocus ทำให้หน้าเลื่อนนิดหนึ่ง ตัวปิดเมนูตอนหน้าเลื่อนเลยปิดเมนูทันที เจอตอนตรวจ)
  useEffect(() => {
    if (!open || !p.search) return;
    const id = requestAnimationFrame(() => searchRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(id);
  }, [open, p.search]);
  /** ตัวเลือกที่ตรงคำค้น คำค้นว่างได้ทุกตัว */
  const matching = (q: string) => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return p.options;
    return p.options.filter((o) => {
      const t = `${o.label} ${o.group ?? ""} ${o.sub ?? ""} ${o.hint ?? ""}`.toLowerCase();
      return words.every((w) => t.includes(w));
    });
  };
  const list = matching(qy);
  const atValue = () =>
    Math.max(
      0,
      p.options.findIndex((o) => o.value === p.value),
    );
  /** กางรายการ ล้างคำค้นเดิม ไฮไลต์ตัวที่เลือกอยู่ · ทำตอนกดกางที่เดียว หน้าวาดใหม่ระหว่างพิมพ์ค้นคำไม่หาย (BUGS ข้อ 334.2) */
  const show = () => {
    setQy("");
    setHi(atValue());
    setOpen(true);
  };
  /** คำค้นเปลี่ยน ไฮไลต์ตัวแรกที่เจอ · ลบจนว่างกลับไปตัวที่เลือกอยู่ */
  const search = (q: string) => {
    setQy(q);
    if (q.trim()) setHi(matching(q).length ? 0 : -1);
    else setHi(atValue());
  };
  // ปุ่มกดไม่ได้ระหว่างกางอยู่ ปิดรายการเลย
  if (p.disabled && open) setOpen(false);
  const wrap = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const place = useDropPlacement(open, wrap, panel);
  const close = useCallback(() => {
    setOpen(false);
    btn.current?.focus();
  }, []);
  useEscClose(open, close);
  useClickOutside(open && !p.portal, wrap, () => setOpen(false));
  // ลอยบนสุดของหน้า กดนอกปุ่มและนอกรายการปิด · หน้าเลื่อนปิด (ตำแหน่งยึดกับจอ)
  const [fixedPos, setFixedPos] = useState<{
    left: number;
    right: number;
    top: number;
    bottom: number;
    width: number;
  } | null>(null);
  // วัดก่อนจอติด และล้างค่าตอนปิด การกางครั้งต่อไปไม่แวบที่ตำแหน่งเก่าหนึ่งเฟรม (AUDIT ข้อ 145 · สกิล popup-fit ด่านตรวจข้อ 5)
  useLayoutEffect(() => {
    if (!open || !p.portal) return;
    // กว้างถึงขอบขวาของกลุ่มที่ปุ่มอยู่ (เช่นถึงปุ่มตั้งค่าข้างดรอปดาวน์ในแถวคิว · พี่กันสั่ง "ขยายให้ยาวถึงปุ่มตั้ค่าได้")
    const r = wrap.current?.getBoundingClientRect(),
      pr = wrap.current?.parentElement?.getBoundingClientRect();
    if (r) {
      const right = Math.max(r.right, pr?.right ?? r.right);
      setFixedPos({ left: r.left, right, top: r.top, bottom: r.bottom, width: right - r.left });
    }
    return () => setFixedPos(null);
  }, [open, p.portal]);
  useEffect(() => {
    if (!open || !p.portal) return;
    const down = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!wrap.current?.contains(t) && !panel.current?.contains(t)) setOpen(false);
    };
    // ปิดเฉพาะเมื่อกล่องที่ครอบปุ่มเลื่อน (ปุ่มย้ายที่) กล่องอื่นในหน้าเลื่อนเองไม่ปิด (AUDIT ข้อ 145)
    const scroll = (e: Event) => {
      const t = e.target as Node;
      if (panel.current?.contains(t)) return;
      if (wrap.current && (t === document || (t instanceof Node && t.contains(wrap.current)))) setOpen(false);
    };
    document.addEventListener("mousedown", down);
    window.addEventListener("scroll", scroll, true);
    return () => {
      document.removeEventListener("mousedown", down);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [open, p.portal]);

  const cur = p.options.find((o) => o.value === p.value);
  const text = p.display ? p.display(cur) : (cur?.label ?? "");
  const shown = [
    ...new Set([
      ...(p.display ? p.options.map((o) => p.display!(o)) : p.options.map((o) => o.label)),
      ...(p.sizes ?? []),
    ]),
  ];

  useEffect(() => {
    if (!open || hi < 0) return;
    // เลื่อนเฉพาะในรายการ · เดิมใช้ scrollIntoView เลื่อนทั้งหน้าต่างด้วยได้ รายการแบบลอยเห็นหน้าเลื่อนแล้วปิดตัวเองทันที กดแล้วเหมือนไม่กาง (BUGS ข้อ 719.4)
    const box = panel.current,
      at = box?.querySelectorAll<HTMLElement>("[role=option]")[hi];
    if (!box || !at) return;
    const b = box.getBoundingClientRect(),
      r = at.getBoundingClientRect(),
      head = box.querySelector<HTMLElement>(".ddsearch")?.offsetHeight ?? 0;
    if (r.top < b.top + head) box.scrollTop -= b.top + head - r.top;
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
  }, [hi, open]);

  // แนวนอน ยึดขอบขวาของปุ่ม ขอบขวาเลยจุดที่ห้ามบังขยับไปซ้าย ขอบซ้ายเลยพื้นที่เนื้อหา (ทับเมนูซ้าย) ขยับกลับมา · วัดหลังวาดก่อนจอติด ไม่เห็นกระโดด
  const side = useSideFit(open && !p.portal, wrap, panel, "right", p.keepLeftOf);
  const pick = (v: T) => {
    if (p.options.find((o) => o.value === v)?.off) return;
    p.onChange(v);
    close();
  };

  const onKey = (e: React.KeyboardEvent) => {
    const n = list.length;
    if (p.disabled) return;
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      show();
      return;
    }
    if (!open) return;
    // ค้นไม่เจอ ไม่มีตัวให้เลื่อน เดิม (h + 1) % 0 ได้ NaN ไฮไลต์ค้าง ลูกศรใช้ไม่ได้อีก (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 14)
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !n) {
      e.preventDefault();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHi((h) => (h + 1) % n);
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((h) => (h <= 0 ? n - 1 : h - 1));
    }
    if (e.key === "Enter" || (e.key === " " && !p.search)) {
      e.preventDefault();
      if (hi >= 0 && list[hi]) pick(list[hi].value);
    }
    if (e.key === "Tab") setOpen(false);
  };

  return (
    <div ref={wrap} style={{ position: "relative", flex: p.stretch ? 1 : "none", minWidth: 0 }}>
      <button
        ref={btn}
        type="button"
        className={"dd" + (p.disabled ? " off" : "")}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${p.label}: ${text}`}
        aria-disabled={p.disabled ? true : undefined}
        title={p.disabled || undefined}
        onClick={() => {
          if (p.disabled) return;
          if (open) setOpen(false);
          else show();
        }}
        onKeyDown={onKey}
        style={{ width: p.stretch ? "100%" : undefined }}
      >
        {p.icon}
        {p.stretch ? (
          // ตัดที่ขอบปุ่มที่เดียว ตัวหนังสือห้ามตัดเอง ไม่งั้นหัว ไ ใ โ ที่ยื่นซ้ายโดนเฉือน (สกิล form-input ⑧ · พี่กันทัก 11 พ.ย. 2569 "หัว ไ ขาด")
          // ตัดแนวนอนที่ขอบช่องข้อความ (clip ไม่บังคับแนวตั้ง หัวสระบนล่างยังไม่โดนเฉือน) เว้นซ้าย 2 จุดแล้วดึงกลับให้หัว ไ ใ โ ไม่โดนตัด
          // เดิมข้อความยาวล้นไปใต้ลูกศร ปุ่มแปลงเป็นในคิวแปลงเสียงเห็น (VBR 160 ชนลูกศร (เทสเต็มเครื่องบ้าน BUGS ข้อ 500.7.9)
          <span
            data-dd-text
            style={{
              whiteSpace: "nowrap",
              minWidth: 0,
              flex: "1 1 auto",
              overflowX: "clip",
              paddingLeft: 2,
              marginLeft: -2,
            }}
          >
            {text}
          </span>
        ) : (
          <span style={{ display: "grid", minWidth: 0 }}>
            {shown.map((s) => (
              <span
                key={s}
                aria-hidden="true"
                style={{
                  gridArea: "1 / 1",
                  visibility: "hidden",
                  whiteSpace: "nowrap",
                  paddingRight: p.fit ? 14 : undefined,
                }}
              >
                {s}
              </span>
            ))}
            <span style={{ gridArea: "1 / 1", whiteSpace: "nowrap", minWidth: 0 }}>{text}</span>
          </span>
        )}
        <IcChevronDown />
      </button>
      {open &&
        (() => {
          const menu = (
            <div
              ref={panel}
              className="menu pop-in"
              role="listbox"
              aria-label={p.label}
              style={
                p.portal && fixedPos
                  ? {
                      position: "fixed",
                      left: fixedPos.left,
                      minWidth: fixedPos.width,
                      maxWidth: window.innerWidth - fixedPos.left - 8,
                      zIndex: "var(--z-pop)" as unknown as number,
                      maxHeight: place.max,
                      ...(place.up ? { bottom: window.innerHeight - fixedPos.top + 6 } : { top: fixedPos.bottom + 6 }),
                    }
                  : // แบบยืดเต็มช่อง รายการกว้างเท่าช่องพอดี ขอบซ้ายขวาตรงช่อง (พี่กันทัก "มันไม่เท่ากัน" สองรอบ · เดิมกว้างตามช่องค้นหาแล้วยึดขอบขวา ยื่นไม่ตรงช่อง)
                    p.stretch || p.fit
                    ? {
                        position: "absolute",
                        left: 0,
                        right: 0,
                        zIndex: "var(--z-menu)" as unknown as number,
                        ...dropStyle(place),
                      }
                    : {
                        position: "absolute",
                        ...sideStyle(side, "right"),
                        minWidth: "100%",
                        zIndex: "var(--z-menu)" as unknown as number,
                        ...dropStyle(place),
                      }
              }
            >
              {p.search && (
                <div className="ddsearch" onMouseDown={(e) => e.stopPropagation()}>
                  <IcSearch size={14} />
                  <ThaiInput
                    inputRef={searchRef}
                    className="ddq"
                    fontSize={13}
                    value={qy}
                    onChange={search}
                    onKeyDown={onKey}
                    placeholder={p.hint ?? "พิมพ์ค้น"}
                    label={"ค้นใน" + p.label}
                    inputProps={{ "data-ddsearch": "" }}
                  />
                </div>
              )}
              {p.tools && (
                <div
                  className="ddtools"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                  }}
                >
                  {p.tools}
                </div>
              )}
              {p.search && !list.length && <div className="ddempty">ไม่เจอตัวเลือกที่ตรงกับ “{qy}”</div>}
              {list.map((o, i) => (
                <div key={o.value} style={{ display: "contents" }}>
                  {o.group && o.group !== list[i - 1]?.group && (
                    <div className="ddgroup" role="presentation">
                      {o.group}
                    </div>
                  )}
                  {o.sub && (o.sub !== list[i - 1]?.sub || o.group !== list[i - 1]?.group) && (
                    <div className="ddsub" role="presentation">
                      {o.sub}
                    </div>
                  )}
                  <div
                    role="option"
                    aria-selected={o.value === p.value}
                    aria-disabled={o.off ? true : undefined}
                    title={o.off || o.hint || (o.label.length > 40 ? o.label : undefined)}
                    className={
                      "opt" + (o.value === p.value ? " on" : "") + (i === hi ? " hi" : "") + (o.off ? " off" : "")
                    }
                    onMouseEnter={() => setHi(i)}
                    onMouseLeave={() => setHi(-1)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(o.value)}
                  >
                    {o.lead && <span className="mm-tag mm-lead">{o.lead}</span>}
                    <span className="opt-t">{o.label}</span>
                    {o.note && <span className="note">{o.note}</span>}
                    {o.value === p.value && (
                      <Swap
                        L={LuCheck}
                        c={
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            aria-hidden="true"
                          >
                            <path d="M5 12.5l4.5 4.5L19 7.5" />
                          </svg>
                        }
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          );
          return p.portal ? createPortal(menu, document.body) : menu;
        })()}
    </div>
  );
}
