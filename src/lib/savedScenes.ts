/* ฉากที่จำไว้ จำชุดล่าสุดจาก Rust ไว้ให้หน้าดูหนังกับหน้าฉากใช้ก้อนเดียวกัน (BUGS ข้อ 1112)
   ถามเฉพาะเรื่องที่มีหน้าจอดูอยู่ · เปลี่ยนจากหน้าไหนก็ตาม Rust ส่งเหตุการณ์ scenes แล้วทุกหน้าได้ชุดใหม่ */
import { listen } from "@tauri-apps/api/event";
import { useSyncExternalStore } from "react";
import { inApp, sceneApi, type SavedScene } from "./api";
import { keepSame } from "./keepSame";
import { usePageActive } from "./pageActive";

/** items null คือยังไม่ได้คำตอบ · broken อ่าน scenes.json ไม่ได้ · failed ถามไม่สำเร็จ */
export type ScenesView = { items: SavedScene[] | null; broken: string | null; aged: string | null; failed: unknown };
/** เรื่องไหน ไม่ส่งทั้งสองคือทุกเรื่อง */
export type ScenesOf = { movie?: string | null; path?: string | null };

function storeOf(of: ScenesOf) {
  let view: ScenesView = { items: null, broken: null, aged: null, failed: null },
    job: Promise<void> | null = null,
    stale = false,
    /** นับการแก้ที่วางลงเอง คำตอบที่ถามไว้ก่อนแก้เป็นของเก่า ใช้ไม่ได้ */
    edits = 0;
  const subs = new Set<() => void>();
  const put = (next: ScenesView) => {
    view = next;
    subs.forEach((f) => f());
  };
  const once = async () => {
    const before = edits;
    try {
      const got = await sceneApi.list(of);
      if (!got) throw new Error("ไม่ได้คำตอบจากโปรแกรม");
      if (before !== edits) {
        stale = true;
        return;
      }
      const old = new Map(view.items?.map((x) => [x.id, x])),
        items = got.items.map((x) => keepSame(old.get(x.id), x));
      put({ items: keepSame(view.items, items), broken: got.broken, aged: got.aged ?? null, failed: null });
    } catch (e) {
      put({ ...view, failed: e });
    }
  };
  /** จบเมื่อได้ชุดล่าสุดแล้ว · เปลี่ยนระหว่างรอคำตอบ ถามอีกรอบในงานเดิม */
  const load = () => {
    stale = !!job;
    job ??= (async () => {
      do {
        stale = false;
        await once();
      } while (stale && subs.size);
      job = null;
    })();
    return job;
  };
  const refresh = () => {
    if (subs.size) void load();
  };
  /** วางคำตอบของคำสั่งแก้ลงเลย ไม่รอถามใหม่ ของบนจอจึงไม่เด้งกลับค่าเดิมระหว่างรอ */
  const patch = (s: SavedScene) => {
    const old = view.items?.find((x) => x.id === s.id);
    if (!view.items || !old) return;
    edits++;
    const items = view.items.map((x) => (x === old ? keepSame(old, { ...s, here: old.here }) : x));
    put({ ...view, items: of.movie || of.path ? items.sort((a, b) => a.from - b.from) : items });
  };
  const drop = (id: string) => {
    if (!view.items?.some((x) => x.id === id)) return;
    edits++;
    put({ ...view, items: view.items.filter((x) => x.id !== id) });
  };
  const sub = (f: () => void) => {
    subs.add(f);
    listenOnce();
    void load();
    return () => {
      subs.delete(f);
    };
  };
  return { sub, now: () => view, load, refresh, patch, drop };
}

const STORES = new Map<string, ReturnType<typeof storeOf>>();
const keyOf = (of: ScenesOf) => `${of.movie ?? ""}|${of.path?.toLowerCase() ?? ""}`;
function shared(of: ScenesOf) {
  const key = keyOf(of),
    store = STORES.get(key) ?? storeOf(of);
  STORES.set(key, store);
  return store;
}

/** ฉากที่เพิ่งแก้ ทุกหน้าที่แสดงฉากนี้ได้ค่าใหม่พร้อมกัน */
export const patchScene = (s: SavedScene) => STORES.forEach((store) => store.patch(s));
export const dropScene = (id: string) => STORES.forEach((store) => store.drop(id));

let listening = false;
function listenOnce() {
  if (listening) return;
  listening = true;
  if (inApp) void listen("scenes", () => STORES.forEach((s) => s.refresh()));
}

const quiet = () => () => {};
/** null คือยังไม่ได้เลือกเรื่อง ไม่ถาม */
export function useSavedScenes(of: ScenesOf | null) {
  const store = shared(of ?? { path: "?" }),
    active = usePageActive(),
    view = useSyncExternalStore(of && active ? store.sub : quiet, store.now);
  return { ...view, reload: store.load };
}
