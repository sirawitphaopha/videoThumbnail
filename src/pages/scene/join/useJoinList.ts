/* ฉากที่เลือกไว้รวม ลำดับ รอยต่อ ชื่อ และรายการที่บันทึกไว้ (BUGS ข้อ 1112 · รายงานข้อ 14.13.4 18.2.3)
   ติ๊กได้ข้ามเรื่อง เปิดเรื่องอื่นแล้วที่ติ๊กไว้ยังอยู่ · เปิดจากรายการที่บันทึก แก้แล้วบันทึกทับเอง ที่ติ๊กไว้ไม่ถูกยุ่ง */
import { useMemo, useRef, useState } from "react";
import { useToast } from "../../../components/Toasts";
import type { SavedScene, SceneList, SceneSeam } from "../../../lib/api";
import { safeName } from "../../../lib/scene/animSpec";
import { joinName, seamsOf } from "../../../lib/scene/joinCalc";
import { saveList } from "../../../lib/scene/lists";
import { useAmong } from "./useAmong";

const NO_SEAMS: SceneSeam[] = [];
/** ลำดับกับรอยต่อก่อนแก้ */
type Before = { ids: string[]; seams: SceneSeam[] };

/** items ฉากของเรื่องที่เปิดอยู่ มีค่าที่เพิ่งแก้แล้ว */
export function useJoinList(items: SavedScene[]) {
  const toast = useToast(),
    [ticked, setTicked] = useState<string[]>([]),
    [open, setOpen] = useState(false),
    [list, setList] = useState<SceneList | null>(null),
    [loose, setLoose] = useState<SceneSeam[]>(NO_SEAMS),
    [typed, setTyped] = useState<string | null>(null),
    [saving, setSaving] = useState(false),
    /** แก้รายการแล้วบันทึกไม่ลง ที่เห็นบนจอยังไม่ใช่ที่เก็บไว้ */
    [unsaved, setUnsaved] = useState(false),
    [past, setPast] = useState<Before[]>([]),
    wide = open || ticked.length > 0,
    { scenes, waiting } = useAmong(list ? list.scenes : ticked, items, wide),
    /** ติ๊กไว้กี่ฉากที่ยังอยู่ รวมเรื่องอื่น */
    { scenes: picked } = useAmong(ticked, items, wide),
    ids = useMemo(() => scenes.map((s) => s.id), [scenes]),
    seams = seamsOf(list ? list.joins : loose, scenes.length),
    name = typed ?? list?.name ?? (scenes.length ? joinName(scenes.map((s) => s.title)) : "");

  /** บันทึกรายการที่เปิดอยู่ทับของเดิม ทีละคำสั่งตามลำดับที่แก้ */
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const keepList = (next: SceneList) => {
    setList(next);
    setSaving(true);
    const job = queue.current.then(() => saveList(next));
    queue.current = job.catch(() => {});
    void job
      .then(
        () => setUnsaved(false),
        (e: unknown) => {
          setUnsaved(true);
          toast({ kind: "bad", title: "บันทึกรายการไม่ได้", detail: String(e), key: "scene-list" });
        },
      )
      .finally(() => setSaving(false));
  };
  const put = ({ ids: next, seams: at }: Before) => {
    const joins = seamsOf(at, next.length);
    if (list) keepList({ ...list, scenes: next, joins });
    else {
      setTicked(next);
      setLoose(joins);
    }
  };
  const edit = (next: Partial<Before>) => {
    const before = { ids, seams };
    setPast([...past.slice(-40), before]);
    put({ ...before, ...next });
  };
  const show = (l: SceneList | null) => {
    setPast([]);
    setTyped(null);
    setUnsaved(false);
    setList(l);
    setOpen(true);
  };

  return {
    open,
    list,
    ticked,
    picked,
    scenes,
    ids,
    waiting,
    seams,
    name,
    saving,
    unsaved,
    tick: (id: string) => setTicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id])),
    untick: (id: string) => setTicked((l) => l.filter((x) => x !== id)),
    untickAll: () => {
      setTicked([]);
      setLoose(NO_SEAMS);
    },
    show,
    close: () => {
      setOpen(false);
      setList(null);
    },
    edit,
    /** คืนลำดับกับรอยต่อก่อนหน้า ไม่มีคืน false */
    undo: () => {
      const before = past.at(-1);
      if (!before) return false;
      setPast(past.slice(0, -1));
      put(before);
      return true;
    },
    setName: setTyped,
    /** พิมพ์ชื่อเสร็จแล้ว รายการที่บันทึกไว้ได้ชื่อใหม่ด้วย · ลบจนว่างได้ชื่อเดิมคืน */
    nameDone: () => {
      const clean = typed?.trim();
      if (!clean) setTyped(null);
      else if (list && clean !== list.name) keepList({ ...list, name: clean });
    },
    /** เก็บเป็นรายการใหม่ หลังจากนี้แก้แล้วบันทึกทับรายการนี้ · รายการเดิมที่บันทึกไม่ลงคือลองอีกครั้ง */
    keep: async () => {
      if (list) return keepList(list);
      setSaving(true);
      try {
        const kept = await saveList({
          id: "",
          name: safeName(name),
          made: 0,
          scenes: ids,
          joins: seams,
        });
        setList(kept);
        setTyped(null);
        setTicked([]);
        setLoose(NO_SEAMS);
      } catch (e) {
        toast({ kind: "bad", title: "บันทึกรายการไม่ได้", detail: String(e), key: "scene-list" });
      } finally {
        setSaving(false);
      }
    },
  };
}
export type JoinList = ReturnType<typeof useJoinList>;

const NONE: SavedScene[] = [];
/** ที่ติ๊กไว้กับแผงรวมแยกตามคลัง เปิดเรื่องของอีกคลังแล้วไม่เห็นกัน กลับมาแล้วยังอยู่ (BUGS ข้อ 1148) */
export function useSideJoins(items: SavedScene[], adult: boolean): JoinList {
  const plain = useJoinList(adult ? NONE : items),
    grown = useJoinList(adult ? items : NONE);
  return adult ? grown : plain;
}
