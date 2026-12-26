/* คิวของ AI กับโมเดลที่ต้องใช้ ก้อนเดียวกันทุกหน้า และคำแนะนำของเรื่องที่เปิดอยู่ (BUGS ข้อ 1231) */
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  filmHintApi,
  inApp,
  type HintModelId,
  type HintModels,
  type HintQueue,
  type HintSet,
  type HintsOpen,
} from "../api";

/** ค่าที่ Rust ถืออยู่ ถามครั้งแรกแล้วฟังเหตุการณ์ · failed ถามไม่ได้เพราะอะไร */
function shared<T>(event: string, ask: () => Promise<T>) {
  let view: { now: T | null; failed: unknown } = { now: null, failed: null },
    asked = false;
  const subs = new Set<() => void>(),
    put = (now: T) => {
      view = { now, failed: null };
      subs.forEach((f) => f());
    };
  const load = async () => {
    try {
      const got = await ask();
      if (got) put(got);
    } catch (failed) {
      view = { ...view, failed };
      subs.forEach((f) => f());
    }
  };
  const sub = (f: () => void) => {
    subs.add(f);
    if (!asked) {
      asked = true;
      void load();
      if (inApp) void listen<T>(event, (e) => put(e.payload));
    }
    return () => {
      subs.delete(f);
    };
  };
  return { put, load, use: () => useSyncExternalStore(sub, () => view) };
}
const queue = shared<HintQueue>("film-hint-queue", filmHintApi.queue),
  models = shared<HintModels>("film-hint-models", filmHintApi.models);
export const useHintQueue = queue.use;
export const useHintModels = models.use;
export const reloadHints = () => Promise.all([queue.load(), models.load()]);

/** สั่งแล้วได้คิวชุดใหม่กลับมาเลย ไม่ต้องรอเหตุการณ์ */
const took = async (job: Promise<HintQueue>) => {
  const now = await job;
  queue.put(now);
  return now;
};
export const hintQueue = {
  add: (films: { path: string; movie: string | null }[], set: HintSet) => took(filmHintApi.add(films, set)),
  drop: (ids: string[]) => took(filmHintApi.drop(ids)),
  run: (on: boolean) => took(filmHintApi.run(on)),
};

/** โมเดลที่ต้องมีก่อนทำแบบนี้ · เครื่องที่ไม่มีการ์ดจอ NVIDIA ใช้ตัวฟังอีกตัว */
export function needOf({ look, hear, sounds }: HintSet, nvidia: boolean): HintModelId[] {
  return [
    ...(look ? (["joytag"] as const) : []),
    ...(hear ? ([nvidia ? "whisper" : "whisper-cpu", "anime"] as const) : []),
    ...(hear === "two" ? (["kotoba"] as const) : []),
    ...(sounds ? (["sounds"] as const) : []),
  ];
}

/** คำแนะนำของเรื่องนี้ · settle กดรับหรือกดทิ้งแล้วไม่เสนอซ้ำ เห็นผลบนจอทันที */
export function useFilmHints(path: string, movie: string | null, on: boolean) {
  const [open, setOpen] = useState<HintsOpen | null>(null),
    ask = useRef(async () => {});
  useEffect(() => {
    if (!on) return;
    let live = true;
    ask.current = async () => {
      // อ่านไม่ได้ก็ยังติดเองได้ แผงของ AI บอกเหตุผลให้
      const got = await filmHintApi.open(path, movie).catch((e) => ({ hints: null, broken: String(e) }));
      if (live && got) setOpen(got);
    };
    void ask.current();
    const off = inApp ? listen<string>("film-hints", (e) => e.payload === path && void ask.current()) : null;
    return () => {
      live = false;
      void off?.then((f) => f());
    };
  }, [path, movie, on]);
  const settle = useCallback(
    async (ids: string[], back = false) => {
      setOpen(
        (o) =>
          o && {
            ...o,
            hints: o.hints && {
              ...o.hints,
              gone: back ? o.hints.gone.filter((id) => !ids.includes(id)) : [...o.hints.gone, ...ids],
            },
          },
      );
      await filmHintApi.settle(path, movie, ids, back).catch(() => ask.current());
    },
    [path, movie],
  );
  return { hints: open?.hints ?? null, broken: open?.broken ?? null, asked: !!open, settle };
}
export type FilmHintSet = ReturnType<typeof useFilmHints>;
