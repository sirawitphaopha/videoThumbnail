/* งานบนภาพของหน้าคลังภาพ ดูเต็มจอ บันทึก คัดลอก ส่งไปเป็นปก ไปดูหนังตรงเฟรม แตกเฟรมรอบภาพ เปิดโฟลเดอร์ (BUGS ข้อ 202.2)
   ใช้ตัวบันทึกกับตัวคัดลอกชุดเดียวกับหน้าเฟรม (grabActions.ts) ข้อความแจ้งผลจึงเหมือนกัน
   ภาพเต็มขนาดจริงถอดลงแคชรอบ gallery ครั้งเดียวต่อภาพ ใช้ทั้งดูเต็มจอ ส่งไปเป็นปก และบันทึก (ไม่ถอดซ้ำ) */
import type { CoverImage } from "../poster/PosterPage";
import { useEffect } from "react";
import { api, grabApi, nextGrabJob, thumbUrl, type FrameImg, type Movie } from "../../lib/api";
import { useFrameSave } from "../../components/saveMenu";
import { useToast } from "../../components/Toasts";
import type { GrabReq } from "../../lib/grabJob";
import { copyFrame, itemOf, likeWhy, saveFrames, setLike } from "../framegrab/grabActions";
import { FORMATS, formatOfPath } from "../framegrab/saveFormats";
import { ssOf, tableOf, viewable } from "./galleryThumbs";
import type { GalItem } from "./galleryCalc";

/** แคชภาพเต็มแยกตามหน้าที่ใช้ หน้าคลังภาพใช้รอบ gallery การ์ดเฟรมที่ชอบในแผงรายละเอียดใช้รอบของตัวเอง ปิดหน้าหนึ่งไม่ล้างแคชของอีกหน้า (BUGS ข้อ 203.57) */
const runs = new Map<string, Map<string, Promise<string>>>();
const fullsOf = (run: string) => { let m = runs.get(run); if (!m) { m = new Map(); runs.set(run, m); } return m; };

/** ภาพเต็ม PNG ขนาดจริงของภาพนี้ในแคช · ถอดไม่ได้ปฏิเสธพร้อมเหตุผล */
function fullOf(it: GalItem, RUN: string): Promise<string> {
  const fulls = fullsOf(RUN);
  let p = fulls.get(it.key);
  if (p) return p;
  p = (async () => {
    let path = "";
    await grabApi.full(it.m.path, RUN, nextGrabJob(), await ssOf(it), it.n, 1, (m) => {
      if (m.dir && m.done) { const sep = m.dir.includes("/") ? "/" : "\\"; path = `${m.dir}${sep}${it.n}.png`; }
    });
    if (!path) throw new Error("ถอดภาพเต็มไม่สำเร็จ");
    return path;
  })();
  p.catch(() => fulls.delete(it.key));
  fulls.set(it.key, p);
  return p;
}

export function useGalleryActs(o: { onWatch: (movie: string, id: string | null, ms: number) => void; onGrab: (r: GrabReq) => void;
  onCover: (movie: string, image: CoverImage) => void; refresh: (m: Movie) => void }, RUN = "gallery") {
  const toast = useToast();
  // ค่าตั้งภาพเฟรมกับตัวเตรียมค่าตั้งก่อนบันทึก ตัวกลาง components/saveMenu.tsx (BUGS ข้อ 203.49)
  const { fi, prepare } = useFrameSave();
  useEffect(() => () => { fullsOf(RUN).clear(); void grabApi.clean(RUN, null).catch(() => {}); }, [RUN]);
  /** เหตุผลที่ทำงานกับไฟล์หนังไม่ได้ · null = ทำได้ */
  const goneWhy = (it: GalItem) => (it.m.missing ? "หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่" : null);
  const fail = (title: string) => (e: unknown) => toast({ kind: "bad", title, detail: String(e) });
  const gmOf = async (it: GalItem) => ({ movie: it.m.path, id: it.m.id, table: await tableOf(it.m.path) });

  /** ที่อยู่ภาพสำหรับดูเต็มจอ · ไฟล์ที่บันทึกที่เปิดได้ใช้ไฟล์นั้น ไม่งั้นถอดภาพเต็มจากหนัง */
  const bigSrc = async (it: GalItem) => (viewable(it) ? thumbUrl(it.saved!.path) : thumbUrl(await fullOf(it, RUN))) ?? "";
  const bigWhy = (it: GalItem) => (viewable(it) ? null : goneWhy(it));

  // บันทึกแบบละเอียดเหมือนส่วนเลือกช่วงของหน้าเฟรม เลือกชนิดไฟล์ JPG เลือกคุณภาพ ภาพที่บันทึกแล้วบันทึกซ้ำเป็นชนิดอื่นได้ (BUGS ข้อ 203.36 203.45)
  /** ชนิดไฟล์ของภาพที่บันทึกไว้ · null = ยังไม่บันทึกหรือไฟล์หาย */
  const savedFmt = (it: GalItem) => (it.saved?.exists ? formatOfPath(it.saved.path) : null);
  /** เหตุผลที่บันทึกเป็นชนิดนี้ไม่ได้ · null = ได้ */
  const fmtWhy = (it: GalItem, f: FrameImg["format"]) => goneWhy(it) ?? (savedFmt(it) === f ? `ภาพนี้มีไฟล์ ${FORMATS.find((x) => x.value === f)?.label ?? f} อยู่แล้ว` : null);
  const saveWhy = (it: GalItem) => goneWhy(it);
  /** บันทึกเป็นชนิดที่เลือก จำชนิดกับคุณภาพเป็นค่าตั้งก่อน (ตัวบันทึกฝั่งโปรแกรมอ่านคุณภาพจากค่าตั้ง) แบบ RestPeek saveAs */
  const saveAs = async (it: GalItem, format: FrameImg["format"], q?: number) => {
    if (fmtWhy(it, format)) return;
    try {
      await prepare(it.m.path, it.m.id, format, q);
      const gm = await gmOf(it);
      const cache = await fullOf(it, RUN).catch(() => null);
      await saveFrames(gm, [itemOf(gm.table, it.n, cache)], toast, undefined, format);
      o.refresh(it.m);
    } catch (e) { fail("บันทึกเฟรมไม่สำเร็จ")(e); }
  };
  const save = (it: GalItem) => saveAs(it, fmtWhy(it, fi.format) ? (FORMATS.find((x) => !fmtWhy(it, x.value))?.value ?? fi.format) : fi.format);
  /** กดหรือเลิกหัวใจ ตัวเดียวกับหน้าเฟรม (ข้อ 203.36 "ให้มีปุ่มกดหัวใจออก") */
  const like = async (it: GalItem, on: boolean) => { try { await setLike(it.m.id, [{ n: it.n, ms: await msOf(it) }], on, toast); } catch (e) { fail("กดหัวใจไม่สำเร็จ")(e); } };
  const likeOff = (it: GalItem) => likeWhy(it.m.id);
  const copy = async (it: GalItem) => {
    if (goneWhy(it)) return;
    try {
      const gm = await gmOf(it);
      await copyFrame(gm, itemOf(gm.table, it.n, await fullOf(it, RUN).catch(() => null)), toast);
    } catch (e) { fail("คัดลอกภาพไม่สำเร็จ")(e); }
  };
  const cover = async (it: GalItem) => {
    if (goneWhy(it)) return;
    // ไปหน้าใส่โปสเตอร์ทันที ภาพเต็มที่ยังถอดอยู่ส่งไปให้หน้านั้นรอ (BUGS ข้อ 203.61)
    o.onCover(it.m.path, fullOf(it, RUN));
  };
  async function msOf(it: GalItem) { return it.ms >= 0 ? it.ms : (await tableOf(it.m.path)).times[it.n] ?? 0; }
  const watch = async (it: GalItem) => { if (!goneWhy(it)) try { o.onWatch(it.m.path, it.m.id, await msOf(it)); } catch (e) { fail("เปิดหน้าดูหนังไม่สำเร็จ")(e); } };
  const grab = async (it: GalItem) => { if (!goneWhy(it)) try { const ms = await msOf(it); o.onGrab({ movie: it.m.path, id: it.m.id, range: null, ask: false, aroundMs: ms, view: it.n }); } catch (e) { fail("เปิดหน้าเฟรมไม่สำเร็จ")(e); } };
  const revealWhy = (it: GalItem) => (it.saved?.exists ? null : "ภาพนี้ยังไม่ได้บันทึกเป็นไฟล์");
  const reveal = (it: GalItem) => { if (it.saved?.exists) api.revealMovie(it.saved.path).catch(fail("เปิดโฟลเดอร์ไม่ได้")); };
  /** ไปหน้าเฟรมของเรื่อง ถามช่วงที่จะแตกเหมือนปุ่มแยกเฟรมบนชั้นวาง */
  const grabPage = (m: Movie) => o.onGrab({ movie: m.path, id: m.id, range: null, ask: true });
  return { goneWhy, bigSrc, bigWhy, save, saveAs, saveWhy, savedFmt, fmtWhy, fi, like, likeOff, copy, cover, watch, grab, reveal, revealWhy, grabPage };
}
export type GalleryActs = ReturnType<typeof useGalleryActs>;
