/* รายการของชั้นไฟล์ที่แปลง จำชุดล่าสุดจาก Rust ไว้ให้หน้าจอ ทั่วไปกับผู้ใหญ่คนละก้อน (BUGS ข้อ 1105)
   หน้าที่ซ่อนอยู่ไม่ถามและไม่วาดใหม่ กลับมาเปิดแล้วถามใหม่เสมอ ระหว่างรอเห็นชุดเดิมไปก่อน
   เสียบไดรฟ์คืนไม่มีเหตุการณ์บอก จึงถามใหม่ตอนกลับมาที่หน้าต่างโปรแกรมด้วย แบบเดียวกับความจุไดรฟ์ (lib/drives.ts) */
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState, useSyncExternalStore } from "react";
import { inApp, vencShelfApi, type EncodedItem, type EncodedMore } from "../api";
import { keepSame } from "../keepSame";
import { usePageActive } from "../pageActive";

/** items null คือยังไม่ได้คำตอบ · broken อ่าน encodes.json ไม่ได้ · failed ถามไม่สำเร็จ ทั้งสองอย่างต่างจากว่าง */
type View = { items: EncodedItem[] | null; broken: string | null; failed: unknown };

function shelfOf(adult: boolean) {
  let view: View = { items: null, broken: null, failed: null },
    asking = false,
    stale = false;
  const subs = new Set<() => void>();
  const put = (next: View) => {
    view = next;
    subs.forEach((f) => f());
  };
  const load = async () => {
    // เปลี่ยนระหว่างรอคำตอบ ถามอีกรอบหลังรอบนี้จบ
    stale = asking;
    if (asking) return;
    asking = true;
    try {
      const got = await vencShelfApi.list(adult);
      if (!got) throw new Error("ไม่ได้คำตอบจากโปรแกรม");
      const old = new Map(view.items?.map((x) => [x.id, x]));
      // เทียบด้วยเลขรายการ มีเรื่องใหม่แทรกหัวแถวแล้วการ์ดเดิมไม่ต้องคิดใหม่
      const items = got.items.map((x) => keepSame(old.get(x.id), x));
      put({ items: keepSame(view.items, items), broken: got.broken, failed: null });
    } catch (e) {
      put({ ...view, failed: e });
    }
    asking = false;
    if (stale) refresh();
  };
  /** ไม่มีใครดูอยู่ ไม่ต้องถาม เปิดหน้าแล้วถามเอง */
  const refresh = () => {
    if (subs.size) void load();
  };
  const sub = (f: () => void) => {
    subs.add(f);
    listenOnce();
    void load();
    return () => {
      subs.delete(f);
    };
  };
  return { sub, now: () => view, load, refresh };
}
const SHELF = { normal: shelfOf(false), adult: shelfOf(true) };

let listening = false;
function listenOnce() {
  if (listening) return;
  listening = true;
  const refresh = () => {
    SHELF.normal.refresh();
    SHELF.adult.refresh();
  };
  window.addEventListener("focus", refresh);
  if (inApp)
    void listen("venc-shelf", () => {
      details.clear();
      refresh();
    });
}

const quiet = () => () => {};
export function useEncodedShelf(adult: boolean) {
  const shelf = adult ? SHELF.adult : SHELF.normal,
    view = useSyncExternalStore(usePageActive() ? shelf.sub : quiet, shelf.now);
  return { ...view, reload: shelf.load };
}

/* ---------- รายละเอียดของรายการเดียว ---------- */
/** กดเรื่องเดิมซ้ำขึ้นทันที · ล้างเมื่อรายการเปลี่ยน */
const details = new Map<string, EncodedMore>();
type Asked = { id: string; more?: EncodedMore; error?: unknown };

export function useEncodedMore(id: string) {
  const [asked, setAsked] = useState<Asked | null>(null),
    [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    const done = (a: Asked) => {
      if (live) setAsked(a);
    };
    moreOf(id).then(
      (more) => done({ id, more }),
      (error: unknown) => done({ id, error }),
    );
    // กดเรื่องอื่นระหว่างรอ คำตอบของเรื่องก่อนหน้ามาทีหลังได้
    return () => {
      live = false;
    };
  }, [id, round]);
  const mine = asked?.id === id ? asked : null;
  return { more: mine?.more ?? details.get(id) ?? null, error: mine?.error, retry: () => setRound((n) => n + 1) };
}

export async function moreOf(id: string): Promise<EncodedMore> {
  const kept = details.get(id);
  if (kept) return kept;
  const more = await vencShelfApi.more(id);
  details.set(id, more);
  return more;
}
