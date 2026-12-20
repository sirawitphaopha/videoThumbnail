/* ข้อมูลของหน้าตรวจทานปก ทะเบียนปก เลขค่าย รูปที่โหลดไว้เอง และยืนยันทีละหลายปก · แยกจาก SetAdultCovers.tsx (BUGS ข้อ 741) */
import { useCallback, useEffect, useState } from "react";
import { chosenPath, javApi, pickFolder, type CoverRec, type PrefixRow } from "../../lib/api";
import { useSettings } from "../../lib/settings";
import { canPair } from "./coverState";
import type { LocalCover } from "./coverParts";
import type { SetOpen } from "./setCtx";

export function useCoverReview(open: boolean, toast: SetOpen["toast"]) {
  const [recs, setRecs] = useState<CoverRec[] | null>(null);
  const [rows, setRows] = useState<PrefixRow[] | null>(null);
  // รูปที่โหลดไว้เองในโฟลเดอร์ที่ตั้ง ตามรหัสเรื่อง (BUGS ข้อ 411)
  const { settings, update } = useSettings();
  const coverFolders = settings?.javCoverFolders ?? [];
  const [local, setLocal] = useState<Record<string, LocalCover[]>>({});
  const loadLocal = useCallback(() => {
    void javApi.localCovers().then(setLocal, () => setLocal({}));
  }, []);
  const addFolder = async () => {
    const f = await pickFolder("เลือกโฟลเดอร์ที่โหลดรูปปกไว้ เช่น โฟลเดอร์ดาวน์โหลด");
    if (!f || coverFolders.some((x) => x.toLowerCase() === f.toLowerCase())) return;
    if (await update({ javCoverFolders: [...coverFolders, f] })) loadLocal();
  };
  const removeFolder = async (f: string) => {
    if (await update({ javCoverFolders: coverFolders.filter((x) => x !== f) })) loadLocal();
  };
  const reload = useCallback(() => {
    loadLocal();
    // ทะเบียนปกอ่านไม่ได้ บอกตรง ๆ แถบแดงไม่หายเอง ไม่ขึ้นเป็นรายการว่างเงียบ ๆ (AUDIT-2026-12-12 ข้อ 10)
    void javApi.coverList().then(setRecs, (e) => {
      setRecs([]);
      toast({ kind: "bad", title: "อ่านทะเบียนปกไม่ได้", detail: String(e) });
    });
    void javApi.prefixList().then(setRows, () => setRows([]));
  }, [loadLocal, toast]);
  useEffect(() => {
    if (open) reload();
  }, [open, reload]);

  // เรื่องที่ดึงไว้ก่อนมีระบบสันกล่อง ฝั่งเครื่องไล่หาเบื้องหลัง ถามซ้ำจนครบ เติมแค่สัน ไม่ทับของที่เพิ่งแก้ (BUGS ข้อ 761)
  const noSpine = (recs ?? []).filter((r) => chosenPath(r) && (!r.spineDone || r.cands?.some((c) => !c.look))).length;
  useEffect(() => {
    if (!open || !noSpine) return;
    const t = setTimeout(() => {
      void javApi.coverList().then(
        (got) => {
          const by = new Map(got.map((r) => [r.code, r] as const));
          setRecs((prev) =>
            (prev ?? []).map((r) => {
              const g = by.get(r.code);
              return g?.spineDone && g.at === r.at && g.chosen === r.chosen && g.x === r.x
                ? { ...r, spine: g.spine, spineDone: true, cands: g.cands }
                : r;
            }),
          );
        },
        () => {},
      );
    }, 3000);
    return () => clearTimeout(t);
  }, [open, noSpine]);

  const sure = (recs ?? []).filter((r) => !r.linked && canPair(r));
  const confirmSure = async () => {
    let ok = 0;
    for (const r of sure) {
      try {
        await javApi.coverUpdate(r.code, { confirmed: true });
        await javApi.coverLink(r.code);
        ok++;
      } catch {
        /* ค้างไว้ให้ตรวจเอง */
      }
    }
    toast({ kind: ok === sure.length ? "ok" : "warn", title: `จับคู่แล้ว ${ok} จาก ${sure.length} ปก` });
    reload();
  };
  const change = (n: CoverRec) => setRecs((prev) => (prev ?? []).map((x) => (x.code === n.code ? n : x)));
  return { recs, rows, local, coverFolders, sure, addFolder, removeFolder, reload, confirmSure, change };
}
