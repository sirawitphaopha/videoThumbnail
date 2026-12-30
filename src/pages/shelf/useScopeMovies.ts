/* เรื่องของคลังที่เปิดอยู่ แยกหนังปกติกับหนังผู้ใหญ่ · แยกจาก ShelfPage.tsx (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน */
import { useMemo } from "react";
import { scopeOf, scopeRules } from "../../lib/adultScope";
import type { Movie } from "../../lib/api";
import { useCoverRefresh } from "../../lib/coverRefresh";
import { useSettings } from "../../lib/settings";

export function useScopeMovies(adult: boolean, allMovies: Movie[]) {
  const { settings } = useSettings();
  const scopeFolders = useMemo(
    () => (adult ? (settings?.adultFolders ?? []) : (settings?.folders ?? [])).map((f) => f.toLowerCase()),
    [adult, settings?.adultFolders, settings?.folders],
  );
  // แยกคลังด้วยโฟลเดอร์ที่ยาวที่สุดที่ครอบไฟล์กับป้ายที่ติดเองจากเมนูคลิกขวา (BUGS ข้อ 365.1 365.5 · lib/adultScope.ts)
  // เดิมเทียบ root โฟลเดอร์หนังผู้ใหญ่ที่อยู่ข้างในโฟลเดอร์ปกติ หนังผู้ใหญ่ไปขึ้นชั้นวางปกติ
  const regularFolders = settings?.folders,
    adultFolders = settings?.adultFolders,
    javScopeOverride = settings?.javScopeOverride;
  const rules = useMemo(
    () => scopeRules({ folders: regularFolders ?? [], adultFolders, javScopeOverride }),
    [regularFolders, adultFolders, javScopeOverride],
  );
  const movies = useMemo(() => {
    const want = adult ? "adult" : "regular";
    return allMovies.filter((m) => scopeOf(m, rules) === want);
  }, [allMovies, rules, adult]);
  useCoverRefresh(adult, movies);
  /** เรื่องนี้อยู่คลังที่เปิดอยู่ไหม */
  const mine = (m: Movie) => scopeOf(m, rules) === (adult ? "adult" : "regular");
  return { scopeFolders, movies, mine };
}
