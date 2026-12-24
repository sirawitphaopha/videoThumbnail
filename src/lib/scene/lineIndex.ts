/* อ่านซับทำดัชนีบทพูดไปแล้วกี่เรื่อง จำชุดล่าสุดจาก Rust ให้แผงค้นใช้ (BUGS ข้อ 1112 แผน encode ชั้น 2.6)
   Rust อ่านทีละเรื่องเบื้องหลังและบอกทุกเรื่องที่จบ ตัวเลขเดินทันทีจากเหตุการณ์ รายชื่อเรื่องที่ค้นไม่ได้ถามตามหลัง */
import { listen } from "@tauri-apps/api/event";
import { useSyncExternalStore } from "react";
import { inApp, sceneApi, type LineIndex, type LineNews } from "../api";
import { usePageActive } from "../pageActive";

type Sides = { regular: LineIndex; adult: LineIndex };
/** both null คือยังไม่ได้คำตอบ */
type View = { both: Sides | null; failed: unknown };

let view: View = { both: null, failed: null },
  listening = false,
  /** ถามอยู่ มีข่าวใหม่ระหว่างนั้นถามอีกรอบเดียว อ่านพันเรื่องติดกันไม่ถามพันครั้งซ้อนกัน */
  busy = false,
  stale = false;
const subs = new Set<() => void>(),
  ears = new Set<(n: LineNews) => void>();
const put = (next: View) => {
  view = next;
  subs.forEach((f) => f());
};

async function load() {
  stale = true;
  if (busy) return;
  busy = true;
  while (stale && subs.size) {
    stale = false;
    try {
      put({ both: await sceneApi.lineIndex(), failed: null });
    } catch (e) {
      put({ ...view, failed: e });
    }
  }
  busy = false;
}

function hear(news: LineNews) {
  const side = news.adult ? "adult" : "regular";
  if (view.both) {
    const { done, total } = news;
    put({ ...view, both: { ...view.both, [side]: { ...view.both[side], done, total } } });
  }
  ears.forEach((f) => f(news));
  if (subs.size) void load();
}
function listenOnce() {
  if (listening || !inApp) return;
  listening = true;
  void listen<LineNews>("scene-lines", (e) => hear(e.payload));
}

const sub = (f: () => void) => {
  subs.add(f);
  listenOnce();
  void load();
  return () => {
    subs.delete(f);
  };
};
const quiet = () => () => {};
export function useLineIndex(adult: boolean): LineIndex | null {
  const { both } = useSyncExternalStore(usePageActive() ? sub : quiet, () => view);
  return both && (adult ? both.adult : both.regular);
}

/** เรียก f ทุกครั้งที่ประโยคของเรื่องไหนเปลี่ยน คืนตัวเลิกฟัง */
export function onLineNews(f: (n: LineNews) => void) {
  listenOnce();
  ears.add(f);
  return () => {
    ears.delete(f);
  };
}
