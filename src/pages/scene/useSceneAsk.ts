/* หน้าต่างตัดฉาก ถามก่อนลบฉากที่มีไฟล์ และลบรายการที่บันทึกไว้ (BUGS ข้อ 1112) */
import { useState } from "react";
import { useToast } from "../../components/Toasts";
import type { SavedScene, SceneList } from "../../lib/api";
import { remember } from "../../lib/scene/history";
import { dropList, saveList } from "../../lib/scene/lists";
import type { RemovedNote } from "./useScenePage";

export function useSceneAsk(items: SavedScene[], pause: () => void, onRemoved: (note: RemovedNote | null) => void) {
  const toast = useToast(),
    [cut, setCut] = useState<string | null>(null),
    [ask, setAsk] = useState<string | null>(null),
    of = (id: string | null) => items.find((s) => s.id === id) ?? null;
  return {
    /** ฉากที่เปิดหน้าต่างตัดอยู่ ตัดเสร็จแล้วได้รายชื่อไฟล์ใหม่ด้วย */
    cutting: of(cut),
    openCut: (s: SavedScene) => {
      pause();
      setCut(s.id);
    },
    closeCut: () => setCut(null),
    asking: of(ask),
    askRemove: (s: SavedScene) => setAsk(s.id),
    closeAsk: () => setAsk(null),
    removeList: async (l: SceneList) => {
      try {
        const gone = await dropList(l.id),
          back = async () => {
            await saveList(gone);
            onRemoved(null);
          };
        remember({ label: "ลบรายการ", back });
        onRemoved({ key: l.id, text: `ลบรายการ ${l.name} แล้ว` });
      } catch (e) {
        toast({ kind: "bad", title: "ลบรายการไม่ได้", detail: String(e), key: "scene-list" });
      }
    },
  };
}
