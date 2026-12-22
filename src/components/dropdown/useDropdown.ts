/* ค่ากับงานของดรอปดาวน์ กางปิด ค้น เลื่อนไฮไลต์ วัดที่ว่าง · แยกจาก Dropdown.tsx (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useClickOutside, useEscClose } from "../../lib/popup";
import { useDropPlacement, useSideFit } from "../../lib/popupFit";
import { widest } from "../../lib/widest";
import type { DdProps } from "./types";

export type DdState<T extends string> = ReturnType<typeof useDropdown<T>>;
export function useDropdown<T extends string>(p: DdProps<T>) {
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
  const { options, display, sizes, stretch, cap } = p;
  // ป้ายที่ซ่อนไว้กันความกว้างปุ่ม · ปุ่มยืดเต็มช่องกับปุ่มกว้างตายตัวไม่ใช้
  const shown = useMemo(
    () => (stretch || cap ? [] : widest([...options.map((o) => (display ? display(o) : o.label)), ...(sizes ?? [])])),
    [options, display, sizes, stretch, cap],
  );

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

  return {
    open,
    setOpen,
    hi,
    setHi,
    qy,
    search,
    searchRef,
    list,
    show,
    wrap,
    panel,
    btn,
    place,
    fixedPos,
    text,
    shown,
    side,
    pick,
    onKey,
  };
}
