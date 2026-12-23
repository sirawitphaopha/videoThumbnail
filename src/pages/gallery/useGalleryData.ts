/* ข้อมูลของคลังภาพหนึ่งคลัง หัวใจ ภาพที่บันทึก และฉากของเรื่องในคลังนั้น (BUGS ข้อ 202.2 · 1113)
   🔴 ค่าตั้งยังไม่มา ยังไม่รู้ว่าเรื่องไหนคลังไหน ถือว่ายังไม่พร้อมและไม่คืนชิ้นไหนเลย ภาพผู้ใหญ่จึงไม่แวบในคลังปกติ */
import { useMemo, useState } from "react";
import { scopeOf, scopeRules } from "../../lib/adultScope";
import { useLibrary } from "../../lib/library";
import { useSavedScenes } from "../../lib/savedScenes";
import { useSettings } from "../../lib/settings";
import type { GalItem } from "./galleryCalc";
import { scenesAt, shelfOf } from "./galleryHome";
import { shotsBehind, shotsFailed, shotsOf, shotsRead, useSavedShots } from "./savedShots";

const EVERY = {};
const NONE: never[] = [];

export function useGalleryData(active: boolean, adult: boolean) {
  const { movies, loaded } = useLibrary(),
    { settings } = useSettings(),
    scenes = useSavedScenes(EVERY),
    home = adult ? "adult" : "regular";
  const { folders, adultFolders, javScopeOverride } = settings ?? {};
  const rules = useMemo(
    () => (folders ? scopeRules({ folders, adultFolders, javScopeOverride }) : null),
    [folders, adultFolders, javScopeOverride],
  );
  const have = useMemo(
    () =>
      rules ? movies.filter((m) => (m.likes?.length || m.framesSaved?.length) && scopeOf(m, rules) === home) : NONE,
    [movies, rules, home],
  );
  const shots = useSavedShots(have, active),
    asked = !!(scenes.items || scenes.broken || scenes.failed),
    known = loaded && !!rules && asked,
    all = known && have.every(shotsRead);
  // เคยอ่านครบแล้ว มีเรื่องใหม่เพิ่งกดหัวใจ ไม่กลับไปโครงจางทั้งหน้า หัวใจขึ้นก่อนภาพที่บันทึกตามมา
  const [full, setFull] = useState(false);
  if (all && have.length && !full) setFull(true);
  const ready = all || (known && full && have.some(shotsRead));
  const items = useMemo<GalItem[]>(
    () =>
      ready && rules
        ? [...have.flatMap(shotsOf), ...scenesAt(home, scenes.items ?? NONE, shelfOf(movies), rules)]
        : NONE,
    [ready, rules, have, home, movies, scenes.items, shots], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return {
    items,
    ready,
    /** รหัสภาพนี้เป็นของเรื่องในอีกคลัง · รหัสขึ้นต้นด้วยที่อยู่ไฟล์หนัง (lib/galleryJump.ts) */
    elsewhere: (key: string) =>
      !!rules && movies.some((m) => key.startsWith(`${m.path}|`) && scopeOf(m, rules) !== home),
    /** เรื่องของรหัสภาพนี้ยังอ่านไม่ถึงภาพล่าสุด อีกเดี๋ยวจึงรู้ว่ามีภาพนี้ไหม */
    coming: (key: string) => have.some((m) => key.startsWith(`${m.path}|`) && shotsBehind(m)),
    /** เรื่องที่อ่านรายการภาพไม่สำเร็จ */
    failed: ready ? have.filter(shotsFailed).length : 0,
    /** อ่านฉากที่จำไว้ไม่ได้ */
    noScenes: !!(scenes.broken || (scenes.failed && !scenes.items)),
  };
}
