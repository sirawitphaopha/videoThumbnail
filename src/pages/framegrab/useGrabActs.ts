/* งานบนภาพของหน้าเฟรม บันทึก คัดลอก หัวใจ ส่งไปเป็นปก ดูหนังตรงเฟรม เปิดโฟลเดอร์ (BUGS ข้อ 170 ขั้น 5 6) */
import { useEffect, useState } from "react";
import { api, grabApi, type Movie, type SavedOut } from "../../lib/api";
import { useToast } from "../../components/Toasts";
import { useSettings } from "../../lib/settings";
import { getGrab, setGrab } from "../../lib/grabJob";
import { copyFrame, itemOf, likeWhy, saveFrames, setLike } from "./grabActions";
import { subForSave, type SubOpt } from "./useGrabSubs";
import type { GrabCtx } from "./useGrab";

export function useGrabActs(pg: GrabCtx, rec: Movie | null, files: Record<number, string>, subOpt: SubOpt | null, delay: number,
  o: { onWatch: (movie: string, id: string | null, ms: number) => void; onCover: (movie: string, image: string) => void }) {
  const { g } = pg;
  const toast = useToast();
  const { settings } = useSettings();
  const fmt = (settings?.frameImg?.format ?? "png").toUpperCase().replace("TIFF", "TIFF");
  const [saved, setSaved] = useState<SavedOut[]>([]);
  // คำตอบที่มาถึงตอนเปลี่ยนเรื่องไปแล้วไม่ใช้ (ผู้ช่วยตรวจทาน ข้อ 11)
  const refresh = () => { const mv = g.movie; if (mv) grabApi.saved(mv, g.id).then((l) => { if (getGrab().movie === mv) setSaved(l); }, () => { if (getGrab().movie === mv) setSaved([]); }); };
  useEffect(refresh, [g.movie, g.id, rec?.framesSaved?.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const savedSet = new Set(saved.filter((s) => s.exists).map((s) => s.n));
  const likedSet = new Set((rec?.likes ?? []).map((l) => l.n));
  const gm = g.movie && g.table ? { movie: g.movie, id: g.id, table: g.table } : null;

  /** บันทึกเฟรมเหล่านี้ · เปิดซับในภาพขยายอยู่ ส่งซับไปด้วย */
  const save = async (ns: number[], withSub = false) => {
    if (!gm || !ns.length) return;
    const sub = withSub ? await subForSave(subOpt, gm.table, ns, delay).catch(() => null) : null;
    const items = ns.map((n, i) => ({ ...itemOf(gm.table, n, files[n] ?? null), ov: sub?.ov[i] ?? null }));
    await saveFrames(gm, items, toast, sub ? { doc: sub.doc, bg: sub.bg } : undefined);
    refresh();
  };
  const copy = async (n: number, withSub = false) => {
    if (!gm) return;
    const sub = withSub ? await subForSave(subOpt, gm.table, [n], delay).catch(() => null) : null;
    await copyFrame(gm, { ...itemOf(gm.table, n, files[n] ?? null), ov: sub?.ov[0] ?? null }, toast, sub ? { doc: sub.doc, bg: sub.bg } : undefined);
  };
  const like = (ns: number[], on: boolean) => { if (gm) void setLike(g.id, ns.map((n) => ({ n, ms: gm.table.times[n] ?? 0 })), on, toast); };
  const toggleLike = (n: number) => like([n], !likedSet.has(n));
  /** ใช้เฟรมเป็นปก ต้องมีภาพเต็มในแคชก่อน (ไฟล์ PNG ขนาดจริง) */
  const coverWhy = (n: number) => (files[n] ? null : "รอภาพเต็มของเฟรมนี้โหลดเสร็จก่อน");
  const cover = (n: number) => { if (g.movie && files[n]) o.onCover(g.movie, files[n]); };
  const watch = (n: number) => { if (gm) o.onWatch(gm.movie, gm.id, gm.table.times[n] ?? 0); };
  const reveal = async () => { if (!g.movie) return; const d = await grabApi.dir(g.movie).catch(() => ""); const s = saved.find((x) => x.exists); (s ? api.revealMovie(s.path) : api.revealMovie(g.movie)).catch(() => toast({ kind: "warn", title: "เปิดโฟลเดอร์ไม่ได้", detail: d ? `ยังไม่มีภาพในโฟลเดอร์ ${d}` : undefined })); };
  const clearSel = () => setGrab({ sel: [] });
  return { fmt, saved, savedSet, likedSet, save, copy, like, toggleLike, cover, coverWhy, watch, reveal, clearSel, likeWhy: likeWhy(g.id), refresh, sel: () => getGrab().sel };
}
export type GrabActs = ReturnType<typeof useGrabActs>;
