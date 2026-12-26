/* แผ่นภาพของแผนที่ ขอจาก Rust แล้วทยอยรับจนครบทั้งเรื่อง (BUGS ข้อ 1229)
   แผ่นที่ยังโหลดไม่เสร็จไม่นับว่ามี ช่องจึงเป็นโครงจางจนภาพพร้อม ไม่ว่างแวบหนึ่ง · ออกจากหน้าแล้วบอกให้เลิกทำ กลับมาทำต่อ */
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState } from "react";
import { filmTagApi, inApp, thumbUrl, type FilmMap, type MapCut } from "../../lib/api";
import { keepSame } from "../../lib/keepSame";
import { NO_TILES, tilesOf, type Tiles } from "../../lib/tagging/tiles";

/** ถือรูปไว้ เบราว์เซอร์ไม่ทิ้งภาพที่ถอดแล้วระหว่างที่ยังไม่มีช่องไหนใช้ */
type Loaded = Map<string, HTMLImageElement | null>;
async function loadSheets(map: FilmMap, have: Loaded): Promise<(string | null)[]> {
  return Promise.all(
    map.sheets.map(async ({ path }) => {
      const url = thumbUrl(path);
      if (!url) return null;
      if (!have.has(url)) {
        const img = new Image();
        img.src = url;
        have.set(
          url,
          await img.decode().then(
            () => img,
            () => null,
          ),
        );
      }
      return have.get(url) ? url : null;
    }),
  );
}

/** ออกแล้วกลับมาทันทีไม่ต้องสั่งเลิก ตัวเดิมทำต่อได้เลย */
const LEAVE_MS = 400;
const leaving = new Map<string, number>();
const stopLater = (path: string) =>
  leaving.set(
    path,
    window.setTimeout(() => void filmTagApi.mapStop(path).catch(() => {}), LEAVE_MS),
  );
/** ไม่มีข่าวนานเท่านี้ทั้งที่ยังไม่จบ ถามเอง เผื่อตัวทำแผนที่เพิ่งเลิกตอนเรากลับมา */
const QUIET_MS = 8_000;

export type MapState = {
  tiles: Tiles;
  /** เส้นแบ่งซีนที่โปรแกรมแบ่งให้ ยังทำแผนที่ไม่จบเป็นค่าว่าง */
  cuts: MapCut[];
  /** ทำไม่ได้เพราะอะไร */
  failed: string | null;
};
const NO_CUTS: MapCut[] = [];
export function useFilmMap(path: string, on: boolean) {
  const [state, setState] = useState<MapState>({ tiles: NO_TILES, cuts: NO_CUTS, failed: null }),
    sheets = useRef<Loaded>(new Map()),
    ask = useRef(() => {});
  useEffect(() => {
    if (!on) return;
    clearTimeout(leaving.get(path));
    let live = true,
      busy = false,
      again = false,
      done = false;
    const once = async () => {
      try {
        const map = await filmTagApi.map(path);
        if (!live) return;
        if (!map) throw new Error("ไม่ได้คำตอบจากโปรแกรม");
        const urls = await loadSheets(map, sheets.current);
        done = map.done;
        if (live) setState((s) => ({ tiles: tilesOf(map, urls), cuts: keepSame(s.cuts, map.cuts), failed: null }));
      } catch (e) {
        // ทำไม่ได้แล้วรอผู้ใช้กดลองใหม่ ไม่ถามเองซ้ำ
        done = true;
        if (live) setState((s) => ({ ...s, failed: String(e).replace(/^Error: /, "") }));
      }
    };
    /** มีแผ่นใหม่ระหว่างถามอยู่ ถามอีกรอบเดียวหลังจบ */
    ask.current = async () => {
      again = busy;
      if (busy) return;
      busy = true;
      do {
        again = false;
        await once();
      } while (again && live);
      busy = false;
    };
    const off = inApp
      ? listen<string>("film-map", (e) => {
          if (e.payload === path) ask.current();
        })
      : null;
    ask.current();
    const id = setInterval(() => !done && ask.current(), QUIET_MS);
    return () => {
      live = false;
      clearInterval(id);
      void off?.then((f) => f());
      if (!done) stopLater(path);
    };
  }, [path, on]);
  const retry = useCallback(() => {
    setState((s) => ({ ...s, failed: null }));
    ask.current();
  }, []);
  return { ...state, retry };
}
