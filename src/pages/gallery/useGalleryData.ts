/* ข้อมูลของคลังภาพหนึ่งคลัง หัวใจ ภาพที่บันทึก และฉากของเรื่องในคลังนั้น (BUGS ข้อ 202.2 · 1113)
   🔴 ค่าตั้งยังไม่มา ยังไม่รู้ว่าเรื่องไหนคลังไหน ถือว่ายังไม่พร้อมและไม่คืนชิ้นไหนเลย ภาพผู้ใหญ่จึงไม่แวบในคลังปกติ */
import { useMemo, useState } from "react";
import { scopeOf, scopeRules, type Scope } from "../../lib/adultScope";
import { useTaggedFilms } from "../../lib/filmTags";
import { useLibrary } from "../../lib/library";
import { withTagged } from "../../lib/poses/asScene";
import { useSavedScenes } from "../../lib/savedScenes";
import { useSettings } from "../../lib/settings";
import type { GalItem } from "./galleryCalc";
import { scenesAt, shelfOf } from "./galleryHome";
import { shotsBehind, shotsFailed, shotsOf, shotsRead, useSavedShots } from "./savedShots";
import { useOrigins } from "./useOrigins";

const EVERY = {};
const NONE: never[] = [];

/** เรื่องของคลังนี้ · mine ทุกเรื่อง have เฉพาะเรื่องที่มีภาพ */
function useFilms(home: Scope) {
  const { movies, loaded } = useLibrary(),
    { settings } = useSettings();
  const { folders, adultFolders, javScopeOverride } = settings ?? {};
  const rules = useMemo(
    () => (folders ? scopeRules({ folders, adultFolders, javScopeOverride }) : null),
    [folders, adultFolders, javScopeOverride],
  );
  const mine = useMemo(() => (rules ? movies.filter((m) => scopeOf(m, rules) === home) : NONE), [movies, rules, home]);
  return {
    movies,
    loaded,
    rules,
    mine,
    have: useMemo(() => mine.filter((m) => m.likes?.length || m.framesSaved?.length), [mine]),
  };
}

export function useGalleryData(active: boolean, adult: boolean) {
  const home = adult ? "adult" : "regular",
    { movies, loaded, rules, mine, have } = useFilms(home),
    scenes = useSavedScenes(EVERY),
    // อ่านไม่ได้หรือยังไม่มา ขึ้นเท่าที่มี ของเดิมไม่ต้องรอ
    { films } = useTaggedFilms(),
    // ช่วงที่เก็บเป็นฉากและติดแท็กไว้ด้วย ขึ้นภาพเดียว (BUGS ข้อ 1478)
    kept = useMemo(() => withTagged(scenes.items ?? NONE, (adult && films) || NONE), [scenes.items, adult, films]);
  const shots = useSavedShots(have, active),
    asked = !!(scenes.items || scenes.broken || scenes.failed),
    known = loaded && !!rules && asked,
    all = known && have.every(shotsRead);
  // เคยอ่านครบแล้ว มีเรื่องใหม่เพิ่งกดหัวใจ ไม่กลับไปโครงจางทั้งหน้า หัวใจขึ้นก่อนภาพที่บันทึกตามมา
  const [full, setFull] = useState(false);
  if (all && have.length && !full) setFull(true);
  const ready = all || (known && full && have.some(shotsRead));
  const marked = useOrigins(have, mine, scenes.items, adult);
  const items = useMemo<GalItem[]>(
    () => (ready && rules ? [...marked(shotsOf), ...scenesAt(home, kept, shelfOf(movies), rules)] : NONE),
    [ready, rules, marked, home, movies, kept, shots], // eslint-disable-line react-hooks/exhaustive-deps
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
