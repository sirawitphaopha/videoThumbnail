/* สิ่งที่เลือกดูในคลังภาพหนึ่งคลัง ตัวกรอง ชนิด แท็ก คำค้น แบบเรียง เรื่องที่เลือก กับรายการที่ได้ (BUGS ข้อ 202.2 · 1113)
   สองคลังมีชุดของตัวเอง ไม่ปนกัน · แบบหน้าใช้ร่วมกันและจำไว้ในเครื่อง */
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  groupsOf,
  hasDates,
  homeOf,
  pickItems,
  type GalFilter,
  type GalItem,
  type GalLayout,
  type GalSort,
  type KindPick,
  type Picks,
} from "./galleryCalc";
import { hasSame } from "./galleryOrigin";

const LAYOUT_KEY = "ms.galLayout";
let layoutNow: GalLayout = (() => {
  try {
    const v = localStorage.getItem(LAYOUT_KEY);
    return v === "stack" || v === "date" ? v : "side";
  } catch {
    return "side";
  }
})();
const subs = new Set<() => void>();
function setLayout(v: GalLayout) {
  layoutNow = v;
  subs.forEach((f) => f());
  try {
    localStorage.setItem(LAYOUT_KEY, v);
  } catch {
    /* จำไม่ได้ ใช้ถึงปิดโปรแกรม */
  }
}
/** พี่กันเคาะ 1 ธ.ค. 2569 ทำทั้งสามแบบ สลับแบบได้ในหน้า เปิดมาเป็นแบบรายชื่อเรื่องด้านซ้าย */
const useLayout = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    () => layoutNow,
  );

const NO_DATES = "โปรแกรมยังไม่ได้จดวันที่ของภาพที่เก็บไว้ จึงเรียงได้ตามเวลาในหนังอย่างเดียว";

/** ทำไมไม่มีอะไรให้ดู */
function emptyWhy(all: GalItem[], { filter, kind, tags, q }: Picks, adult: boolean): string {
  if (!all.length) return `ยังไม่มีภาพในคลัง${adult ? "ภาพผู้ใหญ่" : ""} กดหัวใจหรือบันทึกเฟรมจากหน้าเฟรมหรือหน้าดูหนัง แล้วภาพจะมาอยู่ที่นี่`;
  if (q.trim()) return `ไม่เจอเรื่องที่ชื่อมีคำว่า ${q.trim()}`;
  if (tags.length) return "ไม่มีฉากที่มีครบทุกแท็กที่เลือก";
  if (kind !== "all" && filter !== "all") return "ไม่มีชิ้นไหนตรงกับชนิดและตัวกรองที่เลือกไว้";
  if (kind === "anim") return "ยังไม่มีภาพเคลื่อนไหว ทำได้จากฉากที่จำไว้ในหน้าฉาก";
  if (kind === "scene") return "ยังไม่มีฉาก จำฉากได้จากหน้าดูหนัง แล้วฉากจะมาอยู่ที่นี่";
  if (kind === "pin") return "ยังไม่มีหมุดเสร็จ ปักได้จากปุ่มเสร็จในหน้าดูหนัง";
  if (kind === "still" || filter === "all") return "ยังไม่มีภาพนิ่ง";
  return filter === "like" ? "ยังไม่มีเฟรมที่กดหัวใจ" : "ยังไม่มีภาพที่บันทึกเป็นไฟล์";
}

export function useGalleryView(items: GalItem[], ready: boolean, adult: boolean) {
  const layout = useLayout(),
    [filter, setFilter] = useState<GalFilter>("all"),
    [kind, setKindRaw] = useState<KindPick>("all"),
    [tags, setTags] = useState<string[]>([]),
    [q, setQ] = useState(""),
    [one, setOne] = useState(false),
    [sort, setSort] = useState<GalSort>("new"),
    /** null ยังไม่เคยเลือก ใช้เรื่องแรก · ว่างคือทุกเรื่อง */
    [sel, setSel] = useState<string | null>(null);
  /** แท็กเป็นของฉาก ไปดูชนิดอื่นแล้วล้าง */
  const setKind = (k: KindPick) => {
    setKindRaw(k);
    if (k === "still" || k === "anim") setTags([]);
  };
  /** กดแท็กแล้วเหลือเฉพาะที่มีแท็กนั้น อยู่เรื่องเดิม (BUGS ข้อ 1481) */
  const flipTag = (tag: string) => {
    setTags(tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag]);
    if (kind === "still" || kind === "anim") setKindRaw("all");
  };

  /** มาจากเมนูท่า เห็นเฉพาะคำนี้ จากทุกเรื่อง */
  const onlyTag = (tag: string) => {
    setFilter("all");
    setQ("");
    setTags([tag]);
    setKindRaw("all");
    setSel("");
  };

  // ยังอ่านรายการอยู่ ปุ่มเรียงขึ้นตามที่เลือกไว้ ไม่เปลี่ยนคำตอนอ่านเสร็จ
  const sortWhy = useMemo(() => (!ready || hasDates(items) ? undefined : NO_DATES), [items, ready]),
    order: GalSort = sortWhy ? "time" : sort;
  const { swapLabel, count, shown, hidden, movies } = useMemo(
      () => pickItems(items, { filter, kind, tags, q, one }, order),
      [items, filter, kind, tags, q, one, order],
    ),
    twins = useMemo(() => hasSame(items), [items]);
  const { groups, pick, list, sub } = useMemo(
    () => groupsOf(shown, movies, layout, order, sel),
    [shown, movies, layout, order, sel],
  );
  const film = pick?.key ?? null,
    { counts, words } = useMemo(() => count(film), [count, film]);

  const name = adult ? "คลังภาพผู้ใหญ่" : "คลังภาพ";
  const showAll = () => {
    setTags([]);
    setFilter("all");
    setKind("all");
    setQ("");
    setOne(false);
  };
  return {
    layout,
    setLayout,
    filter,
    setFilter,
    kind,
    setKind,
    tags,
    flipTag,
    onlyTag,
    /** ล้างหัวใจ บันทึกแล้ว และแท็ก · null ไม่ได้กรองอะไรอยู่ */
    clear:
      filter === "all" && !tags.length
        ? null
        : () => {
            setFilter("all");
            setTags([]);
          },
    /** เฟรมละภาพเดียว · null ไม่มีเฟรมไหนมีภาพจากหลายไฟล์ */
    one: twins ? { on: one, hidden, flip: () => setOne(!one) } : null,
    q,
    setQ,
    swapLabel,
    sort: order,
    setSort,
    sortWhy,
    sel: pick?.key ?? "",
    setSel,
    counts,
    words,
    movies,
    /** เลือกเรื่องเดียว ชื่อเรื่องอยู่หัวหน้าแล้ว */
    pick,
    groups,
    list,
    title: !ready || layout !== "side" ? name : (pick?.title ?? "ทุกเรื่อง"),
    // ระหว่างอ่านรายการ ตัวนับเป็นโครงจาง ไม่ขึ้นเลขที่ยังไม่ครบ
    sub: ready ? sub : "",
    empty: shown.length ? "" : emptyWhy(items, { filter, kind, tags, q }, adult),
    /** เปลี่ยนเมื่อเลือกดูอย่างอื่น */
    view: [layout, filter, kind, tags.join("|"), q, one, order, pick?.key].join("\n"),
    /** ชิ้นนี้โดนตัวกรองซ่อนอยู่ ล้างให้เห็นก่อน แล้วเลือกเรื่องของมัน */
    reveal: (it: GalItem) => {
      if (!shown.includes(it)) showAll();
      setSel(homeOf(it).path);
    },
  };
}
