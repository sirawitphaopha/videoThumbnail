/* ค่ากับงานทั้งหมดของหน้าชั้นไฟล์ที่แปลงหนึ่งหน้า (BUGS ข้อ 1105) · ทั่วไปกับผู้ใหญ่ใช้ตัวเดียวกันคนละชุดค่า
   คำค้น ตัวกรอง เรื่องที่เลือก และตำแหน่งเลื่อน อยู่กับหน้านั้น สลับหน้าแล้วไม่ปนกัน */
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { nearMoved } from "../../../lib/nearRows";
import type { EncodedItem } from "../../../lib/api";
import type { EncodedReq } from "../../../lib/encodeBus";
import { encodedSlot } from "../../../lib/coverRatio";
import { digest, type EncodedFilter } from "../../../lib/encode/shelf";
import { useShelfLook } from "../../../lib/encode/shelfLook";
import { useEncodedShelf } from "../../../lib/encode/shelfStore";
import { useSettings } from "../../../lib/settings";
import { useCenterOnView } from "../../shelf/useKeepSel";
import { useMadeArt } from "./useMadeArt";
import { useShelfRun, type ShelfAsk, type ShelfNav } from "./useShelfRun";

/** req รายการที่หน้าอื่นขอให้เปิด มาจากแผงรายละเอียดของชั้นวาง */
export type MadeProps = { adult: boolean; req: EncodedReq | null; onConsumed: () => void } & ShelfNav;

const NONE: EncodedItem[] = [];

export function useMadeShelf(p: MadeProps) {
  const { adult, req, onConsumed } = p;
  const { items, broken, failed, reload } = useEncodedShelf(adult);
  const { settings } = useSettings();
  const [look, setLook] = useShelfLook(adult);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<EncodedFilter>("all");
  const [sel, setSel] = useState<string | null>(null);
  const [ask, setAsk] = useState<ShelfAsk | null>(null);
  const [menu, setMenu] = useState<{ it: EncodedItem; x: number; y: number } | null>(null);
  const run = useShelfRun(p, setAsk);

  const shown = useMemo(() => digest(items ?? NONE, query, filter, look.sort), [items, query, filter, look.sort]),
    { list, total } = shown;
  const art = useMadeArt(look.orient);
  // เรื่องที่ถูกกรองออกไม่มีการ์ดให้เทียบ แผงจึงปิดตาม แบบเดียวกับชั้นวาง
  const selected = list.find((it) => it.id === sel) ?? null;

  const wrap = useRef<HTMLDivElement>(null),
    /** มาจากหน้าอื่น เลื่อนให้รายการนั้นอยู่กลางจอ */
    [jump, setJump] = useState(0);
  useCenterOnView(wrap, sel, `${look.view} ${jump}`);
  // เรียงหรือกรองใหม่แล้วตำแหน่งเดิมไม่มีความหมาย
  const order = `${look.sort} ${filter} ${query}`,
    seen = useRef(order);
  useEffect(() => {
    if (seen.current === order || !wrap.current) return;
    seen.current = order;
    wrap.current.scrollTop = 0;
    nearMoved(wrap.current);
  }, [order]);

  // หน้าอื่นขอให้เปิดรายการ ล้างตัวกรองก่อนไม่งั้นรายการนั้นอาจซ่อนอยู่
  const [taken, setTaken] = useState<EncodedReq | null>(null);
  if (req && req !== taken && items) {
    setTaken(req);
    setQuery("");
    setFilter("all");
    setSel(req.id);
    setJump(jump + 1);
  }
  useEffect(() => {
    if (taken) onConsumed();
  }, [taken]); // eslint-disable-line react-hooks/exhaustive-deps

  const openMenu = (e: MouseEvent) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-es-card]")?.dataset.esCard,
      it = list.find((x) => x.id === id);
    if (!it) return;
    e.preventDefault();
    setMenu({ it, x: e.clientX, y: e.clientY });
  };

  return {
    adult,
    ...shown,
    state: failed
      ? "failed"
      : !items
        ? "loading"
        : broken
          ? "broken"
          : !total
            ? "empty"
            : list.length
              ? "list"
              : "none",
    /** มีรายการให้นับ อ่านไม่ได้หรือยังอ่านไม่เสร็จห้ามขึ้นว่า 0 */
    known: total > 0 && !failed && !broken,
    failed,
    broken,
    reload,
    look,
    setLook,
    query,
    setQuery,
    filter,
    setFilter,
    slot: encodedSlot(adult, look.orient),
    art,
    frames: settings?.showFrames ?? false,
    selected,
    /** กดเรื่องเดิมซ้ำคือปิดแผง */
    pick: (id: string) => setSel((was) => (was === id && selected ? null : id)),
    close: () => setSel(null),
    wrap,
    menu,
    openMenu,
    closeMenu: () => setMenu(null),
    ask,
    closeAsk: () => setAsk(null),
    run,
    goEncode: () => p.onPage("encode"),
  } as const;
}
export type MadeShelf = ReturnType<typeof useMadeShelf>;
