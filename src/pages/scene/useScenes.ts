/* รายการฉากของเรื่องที่เปิด กับงานแก้ เพิ่ม ลบ (BUGS ข้อ 1112)
   แก้แล้วเห็นบนจอทันที บันทึกตามหลัง · บันทึกไม่ลงคืนค่าเดิมและบอกเหตุผล · ลงแล้วจำค่าเดิมไว้ให้เลิกทำ */
import { useCallback, useMemo, useRef, useState } from "react";
import { useToast } from "../../components/Toasts";
import { useLoss } from "../../components/useLoss";
import { sceneApi, type SavedScene, type SceneChange, type SceneNew } from "../../lib/api";
import { dropScene, patchScene, useSavedScenes, type ScenesOf } from "../../lib/savedScenes";
import { remember, undoLast } from "../../lib/scene/history";
import { beforeOf, withChange } from "./sceneCalc";

/** to null คือกำลังลบ */
type Pending = { key: number; id: string; to: SceneChange | null };
/** ผลล่าสุดที่บอกบนแถบล่าง */
export type SaveNote = { at: number; text: string };

export function useScenes(of: ScenesOf | null) {
  const { items: raw, broken, aged, failed, reload } = useSavedScenes(of),
    toast = useToast(),
    [pending, setPending] = useState<Pending[]>([]),
    [note, setNote] = useState<SaveNote | null>(null),
    keys = useRef(0),
    // ทีละคำสั่งตามลำดับที่กด คำสั่งหลังไม่แซงคำสั่งก่อน
    queue = useRef<Promise<unknown>>(Promise.resolve());

  useLoss("ฉากที่จำไว้เป็นฉบับสำรอง", aged, "scene-aged");
  const items = useMemo(() => {
    if (!raw || !pending.length) return raw;
    const of = (id: string) => pending.filter((p) => p.id === id);
    return raw
      .filter((s) => !of(s.id).some((p) => !p.to))
      .map((s) => of(s.id).reduce((x, p) => (p.to ? withChange(x, p.to) : x), s));
  }, [raw, pending]);

  /** ทำงานหนึ่งอย่าง ระหว่างรอจอแสดงผลที่จะได้ · bad หัวแถบแจ้งตอนไม่สำเร็จ */
  const run = useCallback(
    async <T>(id: string, to: SceneChange | null, bad: string, work: () => Promise<T>): Promise<T | null> => {
      const key = ++keys.current;
      setPending((l) => [...l, { key, id, to }]);
      const job = queue.current.then(work);
      queue.current = job.catch(() => {});
      try {
        return await job;
      } catch (e) {
        toast({ kind: "bad", title: bad, detail: String(e), key: "scene-save" });
        return null;
      } finally {
        setPending((l) => l.filter((p) => p.key !== key));
      }
    },
    [toast],
  );
  const done = useCallback((text: string) => setNote({ at: Date.now(), text }), []);

  const change = useCallback(
    async (
      s: SavedScene,
      to: SceneChange,
      label: string,
      also?: { go: () => Promise<unknown>; back: () => Promise<unknown> },
    ) => {
      const before = beforeOf(s, to),
        got = await run(s.id, to, "บันทึกฉากไม่ได้ คืนค่าเดิมให้แล้ว", async () => {
          const next = await sceneApi.set(s.id, to);
          patchScene(next);
          return next;
        });
      if (!got) return;
      await also?.go();
      remember({
        label,
        back: async () => {
          patchScene(await sceneApi.set(s.id, before));
          await also?.back();
        },
      });
      done("บันทึกแล้ว");
    },
    [run, done],
  );

  const add = useCallback(
    async (scene: SceneNew): Promise<SavedScene | null> => {
      const got = await run("", {}, "จำฉากไม่ได้", () => sceneApi.add(scene));
      if (!got) return null;
      if (raw?.some((s) => s.id === got.id)) {
        toast({ kind: "info", title: "ช่วงนี้จำไว้แล้ว เลือกฉากนั้นให้", key: "scene-same", ms: 4000 });
        return got;
      }
      remember({ label: "จำฉากใหม่", back: () => sceneApi.remove([got.id]) });
      done("จำฉากแล้ว");
      return got;
    },
    [run, done, raw, toast],
  );

  const remove = useCallback(
    async (s: SavedScene, onBack: () => void, trash: boolean) => {
      const gone = await run(s.id, null, "ลบฉากไม่ได้ ฉากยังอยู่ครบ", async () => {
        const list = await sceneApi.remove([s.id], trash);
        dropScene(s.id);
        return list;
      });
      if (!gone) return null;
      remember({
        label: "ลบฉาก",
        back: async () => {
          await sceneApi.restore(gone.items);
          onBack();
        },
      });
      done("ลบฉากแล้ว");
      return gone.binned;
    },
    [run, done],
  );

  /** หนังของฉากนี้คือไฟล์นี้ */
  const chooseFilm = useCallback(
    async (s: SavedScene, path: string) => {
      const got = await run(s.id, {}, "เลือกไฟล์หนังให้ฉากไม่ได้", () => sceneApi.chooseFilm(s.id, path));
      if (!got) return;
      patchScene(got);
      done("ต่อฉากกับหนังแล้ว");
    },
    [run, done],
  );

  const undo = useCallback(async () => {
    try {
      const step = await undoLast();
      if (step) done(`เลิกทำ${step.label}แล้ว`);
    } catch (e) {
      toast({ kind: "bad", title: "เลิกทำไม่สำเร็จ ลองอีกครั้ง", detail: String(e), key: "scene-save" });
    }
  }, [done, toast]);

  return {
    items,
    broken,
    failed,
    reload,
    saving: pending.length > 0,
    note,
    change,
    add,
    remove,
    chooseFilm,
    undo,
    done,
  };
}
export type SceneSet = ReturnType<typeof useScenes>;
