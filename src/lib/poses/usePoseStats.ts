/* สถิติท่าของคลังหนังผู้ใหญ่ ทุกหน้าใช้ก้อนเดียวกัน คิดใหม่เมื่อแท็กหรือฉากเปลี่ยน (BUGS ข้อ 1232) */
import type { SavedScene, TaggedFilm } from "../api";
import { useTaggedFilms } from "../filmTags";
import { useSavedScenes } from "../savedScenes";
import { poseStats, type PoseStats } from "./poseStats";

const EVERY = {},
  NONE: never[] = [];
let last: { films: TaggedFilm[]; scenes: SavedScene[]; stats: PoseStats } | null = null;
function statsOf(films: TaggedFilm[], scenes: SavedScene[]) {
  if (last?.films !== films || last.scenes !== scenes)
    last = {
      films,
      scenes,
      stats: poseStats(
        films.filter((f) => f.adult),
        scenes,
      ),
    };
  return last.stats;
}

/** ทุกหน้าส่งรายการก้อนเดียวกัน จึงคิดครั้งเดียว · stats null คือยังอ่านไม่เสร็จ · failed อ่านไม่ได้เพราะอะไร */
export function usePoseStats() {
  const tagged = useTaggedFilms(),
    scenes = useSavedScenes(EVERY),
    // ฉากที่จำเองอ่านไม่ได้ ยังนับจากแท็กบนเวลาได้ บอกผ่าน partial
    known = !!(scenes.items || scenes.broken || scenes.failed);
  return {
    stats: tagged.films && known ? statsOf(tagged.films, scenes.items ?? NONE) : null,
    partial: !!(scenes.broken || (scenes.failed && !scenes.items)),
    failed: tagged.films ? null : tagged.failed,
    reload: tagged.reload,
  };
}
