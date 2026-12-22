/* ข้อมูลแยกเว็บของทั้งคลัง อ่านครั้งเดียวตอนเปิดหน้าเทียบหรือหน้าต่างเทียบครั้งแรก ใช้ร่วมกันทั้งโปรแกรม (BUGS ข้อ 987.5) */
import { useEffect, useSyncExternalStore } from "react";
import { javSiteApi, type SiteBook } from "./api";

type State = { books: Map<string, SiteBook> | null; err: string | null };
let state: State = { books: null, err: null };
let started = false;
const subs = new Set<() => void>();
const put = (s: State) => {
  state = s;
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

export async function loadSiteBooks() {
  started = true;
  try {
    const list = await javSiteApi.list();
    put({ books: new Map(list.map((b) => [b.code.toUpperCase(), b])), err: null });
  } catch (e) {
    started = false;
    put({ ...state, err: String(e) });
  }
}
/** อ่านใหม่เรื่องเดียว หลังดึงใหม่ทุกเว็บ */
export async function reloadSiteBook(code: string) {
  const b = await javSiteApi.one(code);
  put({ books: new Map(state.books).set(code, b), err: null });
}

/** on ปิดอยู่ยังไม่อ่าน หน้าที่เตรียมไว้ล่วงหน้าไม่แตะดิสก์จนกว่าจะเปิดดู */
export function useSiteBooks(on = true): State {
  const s = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (on && !started) void loadSiteBooks();
  }, [on]);
  return s;
}
