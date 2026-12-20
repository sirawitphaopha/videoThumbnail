/* ทะเบียนเมนูคลิกขวาทั้งโปรแกรม (BUGS ข้อ 164.5 · ROADMAP ข้อ 39)
   พี่กันสั่ง 28 พ.ย. 2569 "39 คลิกขวาตามนั้น และจุดไหนควรทำได้ ก็ทำ และสร้างหน้าตั้งค่าเรื่องคลิกขวาด้วย ว่าอยากเพิ่มลดอะไร"
   ทุกเมนูมีรหัส ชื่อ และรายการข้อ · หน้าตั้งค่าหัวข้อเมนูคลิกขวาติ๊กซ่อนหรือแสดงทีละข้อ เก็บในเครื่อง (ms.ctxHidden) มีผลทันที
   เมนูใหม่ เพิ่มที่นี่แล้วใช้ CtxMenu ส่งรหัสเมนู ข้อที่ซ่อนจะไม่ขึ้นเอง */
import { useSyncExternalStore, type ReactNode } from "react";
import { MENUS, type MenuDef, type MenuItemDef } from "./ctxMenuList";

export { MENUS, type MenuDef, type MenuItemDef } from "./ctxMenuList";

const KEY = "ms.ctxHidden";
type Hidden = Record<string, string[]>;
function load(): Hidden {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return v && typeof v === "object" ? (v as Hidden) : {};
  } catch {
    return {};
  }
}
let hidden = load();
const subs = new Set<() => void>();
export const useCtxHidden = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => hidden,
  );
/** เหตุผลที่ซ่อนข้อนี้ไม่ได้ ไม่มีคือซ่อนได้ */
export const lockOf = (menu: string, item: string) =>
  MENUS.find((m) => m.id === menu)?.items.find((x) => x.id === item)?.lock ?? null;
export const isShown = (menu: string, item: string) => !!lockOf(menu, item) || !(hidden[menu] ?? []).includes(item);
export function setShown(menu: string, item: string, on: boolean) {
  if (lockOf(menu, item)) return;
  const cur = new Set(hidden[menu] ?? []);
  if (on) cur.delete(item);
  else cur.add(item);
  hidden = { ...hidden, [menu]: [...cur] };
  if (!hidden[menu].length) {
    const { [menu]: _, ...rest } = hidden;
    hidden = rest;
  }
  try {
    if (Object.keys(hidden).length) localStorage.setItem(KEY, JSON.stringify(hidden));
    else localStorage.removeItem(KEY);
  } catch {
    /* จำไม่ได้ ใช้ค่านี้ถึงปิดโปรแกรม */
  }
  subs.forEach((f) => f());
}
/* ข้อที่เมนูจริงแสดงแต่ยังไม่อยู่ในทะเบียน ตัวเมนูกลางจดเองทุกครั้งที่เปิด หน้าตั้งค่าขึ้นตามอัตโนมัติ ซ่อนได้เหมือนข้ออื่น
   (BUGS ข้อ 282.1 พี่กันสั่ง "ตั้งให้มันเป้นพื้นฐานเลย แบบอัปเดตอัตโนมัติ" หลังเพิ่มข้อในเมนูหน้าดูหนังแล้วหน้าตั้งค่าไม่ขึ้นตาม) · จำไว้ในเครื่อง */
const SEEN_KEY = "ms.ctxSeen";
type Seen = Record<string, MenuItemDef[]>;
let seen: Seen = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "null");
    return v && typeof v === "object" ? (v as Seen) : {};
  } catch {
    return {};
  }
})();
const seenSubs = new Set<() => void>();
export const useCtxSeen = () =>
  useSyncExternalStore(
    (f) => {
      seenSubs.add(f);
      return () => seenSubs.delete(f);
    },
    () => seen,
  );
/** ไอคอนของข้อที่เมนูจริงแสดง จำไว้ระหว่างเปิดโปรแกรม ตัวอย่างเมนูในหน้าตั้งค่าใช้เมื่อตารางไอคอนไม่มี (BUGS ข้อ 284) */
const icons: Record<string, ReactNode> = {};
export const iconSeen = (menu: string, id: string): ReactNode => icons[`${menu}:${id}`] ?? null;

/** ข้อในเมนูจริงแบบเก็บได้ ตัวอย่างในหน้าตั้งค่าเอาไปให้ตัวเมนูกลางแสดง (BUGS ข้อ 286.1) */
export type SnapItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  why?: string | null;
  on?: boolean;
  hint?: string;
  tag?: string;
  lead?: string;
  sub?: SnapItem[];
  stars?: { value: number };
};
type SeenItem = SnapItem;
const SNAP_KEY = "ms.ctxSnap";
let snaps: Record<string, SnapItem[][]> = (() => {
  try {
    const v = JSON.parse(localStorage.getItem(SNAP_KEY) ?? "null");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
})();
/** ภาพรวมล่าสุดของเมนูจริง ไอคอนมีเฉพาะที่เห็นในรอบที่เปิดโปรแกรมนี้ */
export const snapOf = (menu: string): SnapItem[][] | null => snaps[menu] ?? null;
const strip = (x: SnapItem): SnapItem => ({
  id: x.id,
  label: x.label,
  ...(x.why ? { why: x.why } : {}),
  ...(x.on ? { on: true } : {}),
  ...(x.hint ? { hint: x.hint } : {}),
  ...(x.tag ? { tag: x.tag } : {}),
  ...(x.lead ? { lead: x.lead } : {}),
  ...(x.sub?.length ? { sub: x.sub.map(strip) } : {}),
  ...(x.stars ? { stars: { value: x.stars.value } } : {}),
});
const keepIcons = (x: SnapItem): SnapItem => ({
  ...strip(x),
  icon: x.icon,
  ...(x.sub?.length ? { sub: x.sub.map(keepIcons) } : {}),
});
/** ตัวเมนูกลางส่งกลุ่มข้อที่แสดงมา · จดหน้าตาทุกข้อ และจดข้อที่ไม่มีในทะเบียนให้หน้าตั้งค่าขึ้นตาม */
export function noteSeen(menu: string, groups: SeenItem[][]) {
  const items = groups.flat();
  for (const x of items) if (x.icon) icons[`${menu}:${x.id}`] = x.icon;
  // ภาพรวมทั้งเมนู เก็บในเครื่องแบบไม่มีไอคอน ในรอบนี้เก็บพร้อมไอคอน
  const plain = groups.map((g) => g.map(strip));
  const changed = JSON.stringify(plain) !== JSON.stringify((snaps[menu] ?? []).map((g) => g.map(strip)));
  snaps = { ...snaps, [menu]: groups.map((g) => g.map(keepIcons)) };
  if (changed) {
    try {
      localStorage.setItem(
        SNAP_KEY,
        JSON.stringify(Object.fromEntries(Object.entries(snaps).map(([k, v]) => [k, v.map((g) => g.map(strip))]))),
      );
    } catch {
      /* จำไม่ได้ ใช้ถึงปิดโปรแกรม */
    }
    seenSubs.forEach((f) => f());
  }
  const def = MENUS.find((m) => m.id === menu);
  if (!def) return;
  const have = new Set([...def.items.map((x) => x.id), ...(seen[menu] ?? []).map((x) => x.id)]);
  const add = items.filter((x) => !have.has(x.id)).map((x) => ({ id: x.id, label: x.label }));
  if (!add.length) return;
  seen = { ...seen, [menu]: [...(seen[menu] ?? []), ...add] };
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch {
    /* จำไม่ได้ ใช้ถึงปิดโปรแกรม */
  }
  seenSubs.forEach((f) => f());
}

export function itemsOf(m: MenuDef): MenuItemDef[] {
  return [...m.items, ...(seen[m.id] ?? []).filter((x) => !m.items.some((d) => d.id === x.id))];
}

export function resetShown() {
  hidden = {};
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ไม่มีที่เก็บ */
  }
  subs.forEach((f) => f());
}
