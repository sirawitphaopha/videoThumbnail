/* งานบนภาพของหน้าเฟรม บันทึก คัดลอก หัวใจ ส่งไปเป็นปก ดูหนังตรงเฟรม เปิดโฟลเดอร์ (BUGS ข้อ 170 ขั้น 5 6) */
import type { CoverImage } from "../poster/PosterPage";
import { useEffect, useState } from "react";
import { api, grabApi, type ColorInfo, type Movie, type SavedOut } from "../../lib/api";
import { colorOf, hdrKey, richDecide } from "../../lib/hdrAsk";
import { useToast } from "../../components/Toasts";
import { useSettings } from "../../lib/settings";
import { useOnChange } from "../../lib/useOnChange";
import { getGrab, setGrab } from "../../lib/grabJob";
import { getWatch } from "../../lib/watchJob";
import { askRename } from "../../lib/renameAsk";
import { copyFrame, itemOf, likeWhy, saveFrames, setLike } from "./grabActions";
import { subForSave, type SubOpt } from "./useGrabSubs";
import { useFrameSave, type SaveFormat } from "../../components/saveMenu";
import { FORMATS, formatOfPath } from "./saveFormats";
import type { GrabCtx } from "./useGrab";

export function useGrabActs(
  pg: GrabCtx,
  rec: Movie | null,
  files: Record<number, string>,
  subOpt: SubOpt | null,
  delay: number,
  o: {
    onWatch: (movie: string, id: string | null, ms: number) => void;
    onCover: (movie: string, image: CoverImage) => void;
  },
) {
  const { g } = pg;
  const toast = useToast();
  const { settings } = useSettings();
  // หนัง HDR ที่ตอบให้เปลี่ยนเป็น HEIC ปุ่มบันทึกบอก HEIC (BUGS ข้อ 170.5 ④)
  const [color, setColor] = useState<ColorInfo | null>(null);
  useOnChange([g.movie], () => setColor(null));
  useEffect(() => {
    const mv = g.movie;
    if (mv)
      void colorOf(mv).then((c) => {
        if (getGrab().movie === mv) setColor(c);
      });
  }, [g.movie]);
  const format = settings?.frameImg?.format ?? "png";
  const plan = g.movie
    ? richDecide(
        color,
        format,
        settings?.frameImg?.hdrPick?.[hdrKey(g.movie, g.id)],
        settings?.frameImg?.png16 !== false,
      )
    : "ask";
  const fmt = (plan !== "ask" && plan.format ? plan.format : format).toUpperCase();
  const [saved, setSaved] = useState<SavedOut[]>([]);
  // คำตอบที่มาถึงตอนเปลี่ยนเรื่องไปแล้วไม่ใช้ (ผู้ช่วยตรวจทาน ข้อ 11)
  const refresh = () => {
    const mv = g.movie;
    if (mv)
      grabApi.saved(mv, g.id).then(
        (l) => {
          if (getGrab().movie === mv) setSaved(l);
        },
        () => {
          if (getGrab().movie === mv) setSaved([]);
        },
      );
  };
  useEffect(refresh, [g.movie, g.id, rec?.framesSaved?.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const savedSet = new Set(saved.filter((s) => s.exists).map((s) => s.n));
  /** บันทึกแบบนี้ไว้แล้วไหม · ภาพไม่มีซับกับภาพพร้อมซับนับแยกกัน (BUGS ข้อ 170.5 ②) */
  const isSaved = (n: number, withSub = false) =>
    saved.some((s) => s.exists && s.n === n && (withSub ? s.tag.startsWith("sub") : !s.tag));
  const likedSet = new Set((rec?.likes ?? []).map((l) => l.n));
  const gm = g.movie && g.table ? { movie: g.movie, id: g.id, table: g.table } : null;

  // เลือกชนิดไฟล์จากข้อบันทึกภาพตัวกลาง จำเป็นค่าตั้งก่อนบันทึก (components/saveMenu.tsx BUGS ข้อ 203.49)
  const fsave = useFrameSave();
  /** ชนิดที่บันทึกไว้แล้วของเฟรมนี้ กดซ้ำชนิดเดิมไม่ได้ ชนิดอื่นบันทึกซ้ำได้ (แบบหน้าคลังภาพ ข้อ 203.45) */
  const fmtWhy = (n: number, withSub: boolean, f: SaveFormat) =>
    saved.some(
      (s) => s.exists && s.n === n && (withSub ? s.tag.startsWith("sub") : !s.tag) && formatOfPath(s.path) === f,
    )
      ? `ภาพนี้มีไฟล์ ${FORMATS.find((x) => x.value === f)?.label ?? f} อยู่แล้ว`
      : null;
  /** บันทึกเฟรมเหล่านี้ · เปิดซับในภาพขยายอยู่ ส่งซับไปด้วย · format เลือกจากเมนู ไม่ส่ง = ตามค่าตั้ง */
  const save = async (ns: number[], withSub = false, format?: SaveFormat, q?: number) => {
    if (!gm || !ns.length) return;
    if (format) await fsave.prepare(gm.movie, gm.id, format, q);
    const sub = withSub ? await subForSave(subOpt, gm.table, ns, delay).catch(() => null) : null;
    const items = ns.map((n, i) => ({ ...itemOf(gm.table, n, files[n] ?? null), ov: sub?.ov[i] ?? null }));
    await saveFrames(gm, items, toast, sub ? { doc: sub.doc, bg: sub.bg, mark: sub.mark } : undefined, format);
    refresh();
  };
  const copy = async (n: number, withSub = false) => {
    if (!gm) return;
    const sub = withSub ? await subForSave(subOpt, gm.table, [n], delay).catch(() => null) : null;
    await copyFrame(
      gm,
      { ...itemOf(gm.table, n, files[n] ?? null), ov: sub?.ov[0] ?? null },
      toast,
      sub ? { doc: sub.doc, bg: sub.bg, mark: sub.mark } : undefined,
    );
  };
  const like = (ns: number[], on: boolean) => {
    if (gm)
      void setLike(
        g.id,
        ns.map((n) => ({ n, ms: gm.table.times[n] ?? 0 })),
        on,
        toast,
      );
  };
  const toggleLike = (n: number) => like([n], !likedSet.has(n));
  /** ใช้เฟรมเป็นปก ต้องมีภาพเต็มในแคชก่อน (ไฟล์ PNG ขนาดจริง) */
  const coverWhy = (n: number) => (files[n] ? null : "รอภาพเต็มของเฟรมนี้โหลดเสร็จก่อน");
  const cover = (n: number) => {
    if (g.movie && files[n]) o.onCover(g.movie, files[n]);
  };
  const watch = (n: number) => {
    if (gm) o.onWatch(gm.movie, gm.id, gm.table.times[n] ?? 0);
  };
  /** ปุ่มดูหนังตรงนี้ · มีช่วงไปที่จุดเริ่มของช่วง ยังไม่เลือกช่วงไปที่ตำแหน่งที่ดูค้างไว้ในหน้าดูหนัง (เรื่องเดียวกัน) ไม่งั้นต้นเรื่อง
      เดิมยังไม่เลือกช่วงแล้วปุ่มกดไม่ได้ กดยกเลิกหน้าต่างเลือกช่วงแล้วไม่มีทางไปดูหนัง (BUGS ข้อ 175.7) */
  const watchHere = () => {
    if (!g.movie) return;
    if (g.range && gm) {
      watch(g.range.a);
      return;
    }
    const w = getWatch();
    o.onWatch(g.movie, g.id, w.movie === g.movie ? w.posMs : 0);
  };
  const reveal = async () => {
    if (!g.movie) return;
    const d = await grabApi.dir(g.movie).catch(() => "");
    const s = saved.find((x) => x.exists);
    (s ? api.revealMovie(s.path) : api.revealMovie(g.movie)).catch(() =>
      toast({ kind: "warn", title: "เปิดโฟลเดอร์ไม่ได้", detail: d ? `ยังไม่มีภาพในโฟลเดอร์ ${d}` : undefined }),
    );
  };
  const clearSel = () => setGrab({ sel: [] });
  /** เปลี่ยนชื่อหนัง (คลิกขวา) · ไฟล์ที่ไม่อยู่บนชั้นวางเปลี่ยนในโปรแกรมไม่ได้ (BUGS ข้อ 170.5 ①) */
  const renameWhy = rec ? null : "ไฟล์นี้ไม่อยู่บนชั้นวาง จึงเปลี่ยนชื่อในโปรแกรมไม่ได้";
  const rename = () => {
    if (rec) askRename(rec.path);
  };
  return {
    fmt,
    fi: fsave.fi,
    fmtWhy,
    color,
    saved,
    savedSet,
    isSaved,
    renameWhy,
    rename,
    likedSet,
    save,
    copy,
    like,
    toggleLike,
    cover,
    coverWhy,
    watch,
    watchHere,
    reveal,
    clearSel,
    likeWhy: likeWhy(g.id),
    refresh,
    sel: () => getGrab().sel,
  };
}
export type GrabActs = ReturnType<typeof useGrabActs>;
