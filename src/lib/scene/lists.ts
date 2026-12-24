/* รายการเล่นต่อกันที่บันทึกไว้ จำชุดล่าสุดจาก Rust ให้ทุกที่ในหน้าฉากใช้ก้อนเดียวกัน (BUGS ข้อ 1112 · รายงานข้อ 18.2.3)
   เป็นแค่ลำดับของฉาก ไม่มีไฟล์ · แก้แล้วเห็นทันที คำตอบที่ถามไว้ก่อนแก้เป็นของเก่า ไม่ใช้ */
import { listen } from "@tauri-apps/api/event";
import { useSyncExternalStore } from "react";
import { inApp, sceneApi, type SceneList } from "../api";
import { keepSame } from "../keepSame";
import { usePageActive } from "../pageActive";

/** lists null คือยังไม่ได้คำตอบ · failed ถามไม่สำเร็จ ต่างจากไม่มีรายการ */
type View = { lists: SceneList[] | null; failed: unknown };

let view: View = { lists: null, failed: null },
  edits = 0,
  listening = false;
const subs = new Set<() => void>();
const put = (next: View) => {
  view = next;
  subs.forEach((f) => f());
};

async function load() {
  const before = edits;
  try {
    const got = (await sceneApi.lists()) ?? [];
    if (before !== edits) return void load();
    const old = new Map(view.lists?.map((l) => [l.id, l]));
    put({
      lists: keepSame(
        view.lists,
        got.map((l) => keepSame(old.get(l.id), l)),
      ),
      failed: null,
    });
  } catch (e) {
    put({ ...view, failed: e });
  }
}

const sub = (f: () => void) => {
  subs.add(f);
  if (!listening && inApp) {
    listening = true;
    void listen("scenes", () => {
      if (subs.size) void load();
    });
  }
  void load();
  return () => {
    subs.delete(f);
  };
};
const quiet = () => () => {};
export function useSceneLists() {
  const got = useSyncExternalStore(usePageActive() ? sub : quiet, () => view);
  return { ...got, reload: load };
}

/** id ว่างคือบันทึกเป็นรายการใหม่ */
export async function saveList(list: SceneList): Promise<SceneList> {
  const kept = await sceneApi.saveList(list),
    now = view.lists ?? [];
  edits++;
  put({
    ...view,
    lists: now.some((l) => l.id === kept.id) ? now.map((l) => (l.id === kept.id ? kept : l)) : [kept, ...now],
  });
  return kept;
}
export async function dropList(id: string): Promise<SceneList> {
  const gone = await sceneApi.removeList(id);
  edits++;
  put({ ...view, lists: view.lists?.filter((l) => l.id !== id) ?? null });
  return gone;
}
