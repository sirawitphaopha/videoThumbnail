/* คลังหนังฝั่งหน้าจอ ใช้ร่วมทุกหน้า (ชั้นวาง เมนูซ้าย ตรวจไฟล์)
   อ่านคลังจากฝั่ง Rust ตอนเปิด · ฟังเหตุการณ์ตอนอ่านโฟลเดอร์ ปกขึ้นทีละเรื่อง (สเปกข้อ 5)
   อ่านโฟลเดอร์ใหม่ตอนเปิดโปรแกรมครั้งเดียว ถ้าการตั้งค่าเปิดไว้ (สเปกข้อ 9 ตั้งต้นเปิด) */
import { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { api, inApp, type FolderState, type LibraryReply, type Movie } from "./api";
import { useSettings } from "./settings";
import { useToast } from "../components/Toasts";
import { readsOnStart } from "./loadedSay";
import { META_UNREAD } from "./javMeta";
import { keepSame, mergeMovies, moveMovies } from "./libraryMerge";

export type ScanProgress = { done: number; total: number; last?: Movie };
/** ระหว่างอ่านโฟลเดอร์ หนังขึ้นชั้นเป็นก้อนทุกเท่านี้ มิลลิวินาที */
const FLUSH_MS = 250;

type Ctx = {
  movies: Movie[];
  folders: FolderState[];
  loaded: boolean;
  scanning: boolean;
  /** last เรื่องที่เพิ่งอ่านเสร็จ บอกว่ากำลังอ่านโฟลเดอร์ของคลังไหน */
  progress: ScanProgress | null;
  scan: () => void;
};

export const LibCtx = createContext<Ctx>({
  movies: [],
  folders: [],
  loaded: false,
  scanning: false,
  progress: null,
  scan: () => {},
});
export const useLibrary = () => useContext(LibCtx);

/** อ่านโฟลเดอร์ตอนเปิดโปรแกรมแล้วหรือยัง · กันโหมดทดสอบของ React สั่งซ้ำสองรอบ */
let startedOnce = false;

export function LibraryHost({ children }: { children: React.ReactNode }) {
  const { settings } = useSettings();
  const toast = useToast();
  const [lib, setLib] = useState<LibraryReply>({ movies: [], folders: [], scanning: false });
  const [loaded, setLoaded] = useState(false);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  // หนังที่ขึ้นชั้นแล้วในรอบอ่านนี้ คำว่า อ่านแล้ว X ใช้เลขนี้อย่างเดียว (ดูที่ scan-progress)
  const seen = useRef(0);

  const scan = useCallback(() => {
    setLib((l) => ({ ...l, scanning: true }));
    // ไม่ล้าง seen ตรงนี้ กดอ่านซ้ำระหว่างกำลังอ่าน ฝั่ง Rust อ่านรอบเดิมต่อ ล้างเฉพาะตอน scan-started กับ scan-finished
    setProgress(null);
    api.scanLibrary().catch((e) => {
      setLib((l) => ({ ...l, scanning: false }));
      toast({ kind: "bad", title: "อ่านโฟลเดอร์ไม่สำเร็จ", detail: String(e) });
    });
  }, [toast]);

  // อ่านคลังที่จำไว้ทันที หนังขึ้นชั้นก่อน แล้วค่อยอ่านโฟลเดอร์ใหม่เบื้องหลัง
  useEffect(() => {
    let live = true;
    api
      .getLibrary()
      .then((r) => {
        if (!live) return;
        setLib(r);
        setLoaded(true);
        // อ่านคลังเดิมไม่ได้ บอกตรง ๆ แถบแดงไม่หายเอง (AUDIT-2026-12-12 ข้อ 16 · BUGS ข้อ 438.2)
        if (r.loadWarning) toast({ kind: "bad", title: "อ่านคลังหนังเดิมไม่ได้", detail: r.loadWarning });
      })
      .catch((e) => toast({ kind: "bad", title: "อ่านคลังหนังไม่สำเร็จ", detail: String(e) }));
    return () => {
      live = false;
    };
  }, [toast]);

  useEffect(() => {
    const say = (e: Event) =>
      toast({ kind: "bad", title: "อ่านข้อมูลหนังผู้ใหญ่ที่เก็บไว้ไม่ได้", detail: String((e as CustomEvent).detail) });
    window.addEventListener(META_UNREAD, say);
    return () => window.removeEventListener(META_UNREAD, say);
  }, [toast]);

  useEffect(() => {
    if (!inApp) return;
    let waiting: Movie[] = [],
      timer = 0,
      flushed = 0,
      reading = false;
    const flush = () => {
      window.clearTimeout(timer);
      timer = 0;
      flushed = performance.now();
      const batch = waiting;
      waiting = [];
      // ไม่แตะสถานะกำลังอ่าน เหตุการณ์นี้มาจากงานอื่นได้ด้วย (เปลี่ยนชื่อ รวมไฟล์) เดิมสั่งเป็นกำลังอ่าน เปลี่ยนชื่อเสร็จแล้วหน้าจอค้าง
      // คำว่า อ่านแล้ว X จาก N นับจากหนังที่ขึ้นชั้นจริง ฝั่ง Rust ส่งความคืบหน้าไม่ครบทุกเรื่อง
      seen.current += batch.length;
      const done = seen.current,
        add = () => {
          setLib((l) => ({ ...l, movies: mergeMovies(l.movies, batch) }));
          setProgress((p) => (p ? { ...p, last: batch.at(-1), done: Math.min(p.total, done) } : p));
        };
      // ระหว่างอ่านโฟลเดอร์วาดชั้นแบบไม่เร่ง กดเมนูแล้วจอตอบก่อน · เลขกับปกขึ้นพร้อมกัน
      if (reading) startTransition(add);
      else add();
    };
    const offs: Promise<() => void>[] = [
      listen<Movie>("movie-updated", (e) => {
        waiting.push(e.payload);
        // ให้คะแนน เปลี่ยนชื่อ จับคู่ปก ขึ้นจอทันที · อ่านโฟลเดอร์อยู่รวมเป็นก้อน
        const wait = reading ? FLUSH_MS - (performance.now() - flushed) : 0;
        if (wait <= 0) flush();
        else timer ||= window.setTimeout(flush, wait);
      }),
      // บันทึกผลดึงหลายเรื่อง มาทีเดียวทั้งก้อน ชั้นวาดใหม่รอบเดียว (BUGS ข้อ 1441.4)
      listen<Movie[]>("movies-updated", (e) => {
        waiting.push(...e.payload);
        if (waiting.length) flush();
      }),
      // ห่อใหม่หรือเปลี่ยนชื่อจากในโปรแกรม เลขไฟล์เปลี่ยน (app/moved.rs)
      listen<{ was: string; movie: Movie }[]>("movies-moved", (e) => {
        setLib((l) => ({ ...l, movies: moveMovies(l.movies, e.payload) }));
      }),
      listen("scan-started", () => {
        seen.current = 0;
        reading = true;
        setProgress(null);
        setLib((l) => ({ ...l, scanning: true }));
      }),
      // ใช้แค่จำนวนทั้งหมดจากฝั่ง Rust ส่วนเลขที่อ่านแล้วนับจากหนังที่ขึ้นชั้นจริง
      // ฝั่ง Rust อ่านสามไฟล์พร้อมกัน เธรดที่ได้เลข 5 ส่งความคืบหน้าก่อนเธรดเลข 4 ส่งหนังได้ เดิมใช้เลขของ Rust คำบอกขึ้น 5 ขณะปกบนชั้นมี 4 (check-stage2 เจอ 24 พ.ย. 2569 BUGS ข้อ 157)
      listen<{ done: number; total: number }>("scan-progress", (e) =>
        setProgress((p) => ({
          ...p,
          total: e.payload.total,
          done: p?.done ?? Math.min(e.payload.total, seen.current),
        })),
      ),
      listen<LibraryReply>("scan-finished", (e) => {
        window.clearTimeout(timer);
        timer = 0;
        waiting = [];
        reading = false;
        seen.current = 0;
        // กดเมนูตรงจังหวะอ่านจบ จอตอบก่อน รายการสุดท้ายตามมา
        startTransition(() => {
          setLib((l) => ({ ...e.payload, movies: keepSame(l.movies, e.payload.movies) }));
          setProgress(null);
        });
      }),
      listen<string>("library-error", (e) => toast({ kind: "bad", title: "บันทึกคลังหนังไม่สำเร็จ", detail: e.payload })),
    ];
    return () => {
      window.clearTimeout(timer);
      offs.forEach((p) => p.then((off) => off()));
    };
  }, [toast]);

  // อ่านโฟลเดอร์ตอนเปิดโปรแกรม ครั้งเดียว
  useEffect(() => {
    if (!loaded || !settings || startedOnce) return;
    if (readsOnStart(settings)) {
      startedOnce = true;
      // oxlint-disable-next-line react/set-state-in-effect -- อ่านโฟลเดอร์ครั้งเดียวตอนเปิดโปรแกรม
      scan();
    }
  }, [loaded, settings, scan]);

  const value = useMemo<Ctx>(
    () => ({
      movies: lib.movies,
      folders: lib.folders,
      loaded,
      scanning: lib.scanning,
      progress,
      scan,
    }),
    [lib, loaded, progress, scan],
  );

  return <LibCtx.Provider value={value}>{children}</LibCtx.Provider>;
}
