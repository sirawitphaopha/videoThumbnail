/* ภาพที่ขึ้นบนจอของหน้าเทียบเฟรม (แผน encode ชั้น 4.1)
   สิ่งที่อยากดู (want) กับสิ่งที่อยู่บนจอ (shown) แยกกัน ภาพครบทุกช่องแล้วจึงสลับทีเดียว ระหว่างรอของเดิมค้างไว้
   ป้ายบนภาพอ่านจาก shown เสมอ ชื่อไฟล์กับเลขเฟรมจึงตรงกับภาพที่เห็นทุกจังหวะ */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { thumbUrl } from "../../lib/api";
import { compareApi, type CompareFile, type CompareShot } from "../../lib/api/compare";
import { picStore, type Made, type Pic } from "../../lib/compare/pics";
import { setOf, type Compare } from "./useCompare";
import type { Links } from "./useLinks";

export type Mode = "one" | "side" | "wipe";
/** ช่องหนึ่งบนจอ · diff คือกุญแจของภาพขยายจุดต่าง ว่างคือภาพจริงของไฟล์ */
export type Cell = { path: string; key: string; diff: string; wait: boolean };
/** cells ช่องที่เห็น · all ทุกไฟล์ของเฟรมนี้ ซ้อนรอไว้ให้สลับ */
export type View = { mode: Mode; at: number; gain: number; cells: Cell[]; all: Cell[] };

const shots = picStore<CompareShot>(),
  diffs = picStore<null>(),
  /** เลขเฟรมของไฟล์เฟรมเรตแปรผัน ตามภาพมาทีหลัง ไม่มีภาพให้ถอด */
  numbers = picStore<number | null>(async () => {});
/** กดเดินเฟรมค้างไว้ ขอภาพห่างกันอย่างน้อยเท่านี้ */
const HOLD_MS = 140;
const urlOf = (path: string) => thumbUrl(path) ?? "";

const useStore = (store: { subscribe: (f: () => void) => () => void; version: () => number }) =>
  useSyncExternalStore(store.subscribe, store.version);

type Look = { mode: Mode; gain: number; left: string };
export function useShots(cmp: Compare, links: Links, active: boolean, { mode, gain, left }: Look) {
  useStore(diffs);
  const { doc, base } = cmp,
    { files, at, on } = doc,
    baseId = doc.base,
    shotVer = useStore(shots),
    numberVer = useStore(numbers),
    [shown, setShown] = useState<View | null>(null);
  // ขนาดไฟล์อยู่ในกุญแจ แปลงใหม่ทับชื่อเดิมแล้วไม่ได้ภาพของไฟล์เก่า
  const shotKey = (f: CompareFile, t: number) =>
      [f.path, f.facts.size, (t - f.offset).toFixed(4), baseId, base?.facts.size].join("|"),
    waits = files.map((f) => links.waiting(f)).join(),
    picOf = (c: Cell): Pic<unknown> | null => (c.diff ? diffs.at(c.diff) : shots.at(c.key));

  const want = useMemo<View | null>(() => {
    if (at === null || !files.length) return null;
    const source = files.find((f) => f.path === baseId),
      sourceShot = source && shots.at(shotKey(source, at)),
      all = files.map((f): Cell => {
        const key = shotKey(f, at),
          shot = shots.at(key),
          pair = gain > 0 && f.path !== baseId && sourceShot?.state === "ready" && shot?.state === "ready";
        return {
          path: f.path,
          key,
          diff: pair ? `${sourceShot.got.file}|${shot.got.file}|${gain}` : "",
          wait: links.waiting(f),
        };
      }),
      paths = mode === "side" ? files.map((f) => f.path) : mode === "wipe" ? [left, on] : [on];
    return { mode, at, gain, all, cells: paths.flatMap((p) => all.filter((c) => c.path === p)) };
    // oxlint-disable-next-line react/exhaustive-deps -- waits คือผลของ links.waiting · shotVer เปลี่ยนเมื่อภาพมา
  }, [files, baseId, at, on, mode, gain, left, waits, shotVer]);

  /* ---------- ขอภาพ ไฟล์ที่ดูอยู่ก่อน ---------- */
  const lastAsk = useRef(0);
  useEffect(() => {
    if (!active || !want) return;
    const ask = () => {
      lastAsk.current = performance.now();
      const set = setOf(doc),
        first = want.all.filter((c) => c.path === on),
        rest = want.all.filter((c) => c.path !== on);
      shots.want(
        [...first, ...rest]
          .filter((c) => !c.wait)
          .map(({ key, path }) => ({
            key,
            make: async (): Promise<Made<CompareShot>> => {
              const got = await compareApi.frame(set, want.at, path);
              return { url: urlOf(got.file), got };
            },
          })),
      );
      diffs.want(
        want.all.flatMap((c) => {
          const [a = "", b = ""] = c.diff.split("|");
          if (!c.diff) return [];
          const make = async () => ({ url: urlOf(await compareApi.diff(a, b, want.gain)), got: null });
          return [{ key: c.diff, make }];
        }),
      );
    };
    const wait = lastAsk.current + HOLD_MS - performance.now();
    if (wait <= 0) return ask();
    const id = setTimeout(ask, wait);
    return () => clearTimeout(id);
    // oxlint-disable-next-line react/exhaustive-deps -- want เปลี่ยนทุกครั้งที่ doc ส่วนที่ใช้เปลี่ยน
  }, [want, active]);

  /* ---------- เลขเฟรมที่ภาพไม่ได้บอก อ่านทั้งไฟล์ครั้งแรกเป็นนาที จึงไม่ถ่วงภาพ ---------- */
  useEffect(() => {
    if (!active || !want) return;
    numbers.want(
      want.all.flatMap(({ key, path }) => {
        const shot = shots.at(key);
        if (shot?.state !== "ready" || shot.got.frame !== null) return [];
        const { pts } = shot.got;
        return [{ key, make: async () => ({ url: "", got: await compareApi.number(path, pts) }) }];
      }),
    );
  }, [want, active]);

  /* ---------- สลับขึ้นจอเมื่อครบ ---------- */
  const done = (c: Cell) => {
      // วางข้างกัน ช่องที่ยังจับเฟรมไม่เสร็จขึ้นว่ากำลังหา ไม่ถ่วงช่องอื่น
      if (c.wait) return want?.mode === "side";
      const shot = shots.at(c.key);
      if (shot?.state === "bad") return true;
      if (shot?.state !== "ready") return false;
      if (!gain || c.path === baseId) return true;
      const d = c.diff ? diffs.at(c.diff) : shots.at(want?.all.find((x) => x.path === baseId)?.key ?? "");
      return d?.state === "bad" || (!!c.diff && d?.state === "ready");
    },
    full = !!want && want.cells.length > 0 && want.cells.every(done);
  if (full && shown !== want) setShown(want);
  if (!want && shown) setShown(null);

  const shotOf = useCallback(
    (path: string): CompareShot | null => {
      const key = shown?.all.find((c) => c.path === path)?.key,
        pic = key ? shots.at(key) : null;
      if (pic?.state !== "ready") return null;
      const number = key && pic.got.frame === null ? numbers.at(key) : null;
      return number?.state === "ready" ? { ...pic.got, frame: number.got } : pic.got;
    },
    // oxlint-disable-next-line react/exhaustive-deps -- shotVer numberVer เปลี่ยนเมื่อภาพกับเลขมา
    [shown, shotVer, numberVer],
  );
  /** เวลาจริงของเฟรมต้นฉบับที่อยากดู ยังไม่มาใช้เวลาที่ขอ */
  const baseCell = want?.all.find((c) => c.path === baseId),
    baseShot = baseCell && shots.at(baseCell.key);
  return {
    shown,
    /** ยังไม่ครบ ป้ายกำลังโหลดขึ้นทับภาพเดิม */
    busy: !!want && !full,
    waiting: want?.cells.find((c) => !done(c))?.path ?? null,
    picOf,
    shotOf,
    pts: baseShot?.state === "ready" ? baseShot.got.pts : null,
    /** ภาพต้นฉบับบนจอ บอกขนาดที่ทุกไฟล์ถูกปรับให้เท่า */
    world: (base && shotOf(base.path)?.shown) ?? null,
    again: (c: Cell) => {
      if (c.diff) diffs.forget(c.diff);
      shots.forget(c.key);
    },
  };
}
export type Shots = ReturnType<typeof useShots>;
