/* เรื่องนี้อยู่คลังไหน ชั้นวางปกติหรือคลังหนังผู้ใหญ่ · แยกจาก useShelfCounts.ts ให้หน้าอื่นใช้ด้วย (BUGS ข้อ 889) */
import { useMemo } from "react";
import { scopeOf, scopeRules } from "./adultScope";
import { useLibrary } from "./library";
import { useSettings } from "./settings";

export function useHome() {
  const { settings } = useSettings();
  const { movies } = useLibrary();
  // แยกคลังด้วยโฟลเดอร์ที่ยาวที่สุดที่ครอบไฟล์กับป้ายที่ติดเอง แทน root (BUGS ข้อ 365.1 365.5 · lib/adultScope.ts)
  const folders = settings?.folders,
    adultFolders = settings?.adultFolders,
    javScopeOverride = settings?.javScopeOverride;
  const rules = useMemo(
    () => scopeRules({ folders: folders ?? [], adultFolders, javScopeOverride }),
    [folders, adultFolders, javScopeOverride],
  );
  /** ถามด้วยเลขเรื่องหรือที่อยู่ไฟล์ก็ได้ */
  const homeOf = (movie: string | null | undefined): "shelf" | "adult" => {
    const at = movie?.toLowerCase();
    const m = at ? movies.find((x) => x.id === movie || x.path.toLowerCase() === at) : undefined;
    return m && rules.hasAdult && scopeOf(m, rules) === "adult" ? "adult" : "shelf";
  };
  return { movies, rules, homeOf };
}
