/* ประโยคไหนตั้งเป็นฉากแล้ว กำลังตั้ง หรือตั้งไม่ได้เพราะอะไร (BUGS ข้อ 1112) · เลิกทำหรือลบฉากนั้นแล้วปุ่มกลับมาตั้งใหม่ได้ */
import { useMemo, useState } from "react";
import type { LineHit, SavedScene } from "../../../lib/api";
import { useSavedScenes } from "../../../lib/savedScenes";
import { lineKey } from "../../../lib/scene/lineCalc";
import { useSame } from "../useSame";
import type { ScenePg } from "../useScenePage";

const WHOLE = {};
/** ปลายฉากลงขอบเฟรม จึงเกินประโยคได้ข้างละไม่ถึงหนึ่งเฟรม เผื่อหนังเฟรมเรตต่ำสุดที่เจอ */
const FRAME_S = 0.09;
const covers = (s: SavedScene, h: LineHit) =>
  s.from <= h.from + 0.001 && h.from - s.from < FRAME_S && s.to >= h.to - 0.001 && s.to - h.to < FRAME_S;

/** รหัสฉากของแต่ละประโยค หาด้วย lineKey */
export type SceneIds = Readonly<Record<string, string>>;
/** ประโยคที่ตั้งในรอบนี้ได้ฉากไหน ตั้งแบบขยายแล้วช่วงไม่เท่าประโยค ดูจากเวลาไม่ออก */
let made: SceneIds = {};

function keptIn(hits: LineHit[], all: SavedScene[], made: SceneIds): SceneIds {
  const films = new Map<string, SavedScene[]>(),
    out: Record<string, string> = {};
  for (const s of all) films.set(s.file.path, [...(films.get(s.file.path) ?? []), s]);
  for (const h of hits) {
    const key = lineKey(h),
      mine = films.get(h.path) ?? [],
      s = mine.find((s) => s.id === made[key]) ?? mine.find((s) => covers(s, h));
    if (s) out[key] = s.id;
  }
  return out;
}

export function useKeptLines(pg: ScenePg, hits: LineHit[], snap: boolean) {
  const { items: all, reload } = useSavedScenes(WHOLE),
    [mine, setMine] = useState(made),
    kept = useMemo(() => keptIn(hits, all ?? [], mine), [hits, all, mine]),
    [busy, setBusy] = useState<readonly string[]>([]),
    [error, setError] = useState<string | null>(null);
  const keep = useSame(async (h: LineHit) => {
    const key = lineKey(h);
    if (kept[key]) return pg.showLine(h, kept[key]);
    setError(null);
    setBusy((l) => [...l, key]);
    try {
      const got = await pg.keepLine(h, snap);
      if (got) setMine((made = { ...made, [key]: got.id }));
      await reload();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy((l) => l.filter((k) => k !== key));
    }
  });
  return { kept, busy, keep, error };
}
