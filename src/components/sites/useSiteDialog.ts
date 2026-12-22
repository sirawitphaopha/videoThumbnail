/* ค่าที่เลือกกับงานของหน้าต่างเทียบข้อมูลจากทุกเว็บ (BUGS ข้อ 987.5) */
import { useEffect, useMemo, useState } from "react";
import { javApi, javSiteApi, type CoverRec, type JavMeta } from "../../lib/api";
import { useJavMeta, actressLabel } from "../../lib/javMeta";
import { applyNameReader } from "../../lib/nameReaders";
import { reloadSiteBook, useSiteBooks } from "../../lib/siteBooks";
import { MAIN_SITES, siteRow, sitesOf, type SiteField, type SiteRow } from "../../lib/siteCompare";
import { useToast } from "../Toasts";

export type Picks = Partial<Record<SiteField, string>>;
export const siteName = (m: JavMeta) =>
  m.actresses
    .map((a) => actressLabel(a))
    .filter(Boolean)
    .join(", ");

export function useSiteDialog(code: string) {
  const { map, save } = useJavMeta();
  const { books, err } = useSiteBooks();
  const toast = useToast();
  const [picks, setPicks] = useState<Picks>({});
  const [busy, setBusy] = useState<"fetch" | "save" | null>(null);
  const [site, setSite] = useState<string | null>(null);
  // รูปปกของแต่ละเว็บที่โหลดไว้ในเครื่อง · อ่านไม่ได้ตารางขึ้นว่ามีปกเฉย ๆ
  const [cover, setCover] = useState<CoverRec | null>(null);
  useEffect(() => {
    let live = true;
    javApi
      .coverList()
      .then((l) => live && setCover(l?.find((c) => c.code.toUpperCase() === code) ?? null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [code]);

  const metas = useMemo(() => Object.values(map).filter((m) => m.code.trim().toUpperCase() === code), [map, code]);
  const row: SiteRow | null = useMemo(() => {
    const [first] = metas;
    if (!first || !books) return null;
    return { ...siteRow(first, books.get(code) ?? null, siteName(first)), ids: metas.map((m) => m.movieId) };
  }, [metas, books, code]);
  // ห้าเว็บหลักขึ้นเสมอ ช่องว่างบอกว่าเว็บนั้นไม่มีเรื่องนี้ · เว็บอื่นขึ้นเฉพาะที่มี
  const sites = [...MAIN_SITES, ...sitesOf(row?.book ?? null).filter((s) => !MAIN_SITES.includes(s))];

  /** กดเว็บที่ใช้อยู่แล้วคือกลับไปค่าเดิม */
  const pick = (f: SiteField, s: string) =>
    setPicks((cur) => {
      const next = { ...cur };
      if (row?.f[f].used === s) delete next[f];
      else next[f] = s;
      return next;
    });

  const refetch = async () => {
    if (!row || busy) return;
    setBusy("fetch");
    try {
      await javApi.fetchOne(row.meta.movieId, code, true);
      await reloadSiteBook(code);
      setPicks({});
      toast({ kind: "ok", title: `ดึง ${code} ใหม่แล้ว`, detail: "ค่าในคลังยังเหมือนเดิม กดช่องที่อยากใช้แล้วบันทึก" });
    } catch (e) {
      toast({ kind: "bad", title: `ดึง ${code} ไม่สำเร็จ`, detail: String(e) });
    } finally {
      setBusy(null);
    }
  };

  /** บันทึกทุกไฟล์ของรหัสนี้ คืนว่าสำเร็จไหม */
  const apply = async (): Promise<boolean> => {
    if (!row || busy) return false;
    setBusy("save");
    try {
      for (const id of row.ids) {
        const m = await javSiteApi.pick(id, code, picks as Record<string, string>);
        // ชื่อนักแสดงผ่านตัวแปลงรุ่นที่เลือกในหน้าตั้งค่า แบบเดียวกับตอนดึง
        const actresses = picks.actresses
          ? await applyNameReader(m.actresses, undefined, () => javApi.actressProfiles())
          : m.actresses;
        await save({ ...m, actresses });
      }
      toast({ kind: "ok", title: `บันทึก ${code} แล้ว`, detail: `เปลี่ยน ${Object.keys(picks).length} ช่อง` });
      setPicks({});
      return true;
    } catch (e) {
      toast({ kind: "bad", title: `บันทึก ${code} ไม่สำเร็จ`, detail: String(e) });
      return false;
    } finally {
      setBusy(null);
    }
  };

  /** ปกของเว็บนี้ที่อยู่ในเครื่อง */
  const coverOf = (s: string) => cover?.cands?.find((c) => c.sites.includes(s))?.path ?? null;

  return { row, sites, coverOf, err, picks, pick, busy, refetch, apply, site, setSite, loading: !books && !err };
}
