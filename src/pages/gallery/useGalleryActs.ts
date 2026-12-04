/* งานบนภาพของหน้าคลังภาพ ดูเต็มจอ บันทึก คัดลอก ส่งไปเป็นปก ไปดูหนังตรงเฟรม แตกเฟรมรอบภาพ เปิดโฟลเดอร์ (BUGS ข้อ 202.2)
   ใช้ตัวบันทึกกับตัวคัดลอกชุดเดียวกับหน้าเฟรม (grabActions.ts) ข้อความแจ้งผลจึงเหมือนกัน
   ภาพเต็มขนาดจริงถอดลงแคชรอบ gallery ครั้งเดียวต่อภาพ ใช้ทั้งดูเต็มจอ ส่งไปเป็นปก และบันทึก (ไม่ถอดซ้ำ) */
import { useEffect } from "react";
import { api, grabApi, nextGrabJob, thumbUrl, type Movie } from "../../lib/api";
import { useToast } from "../../components/Toasts";
import type { GrabReq } from "../../lib/grabJob";
import { copyFrame, itemOf, saveFrames } from "../framegrab/grabActions";
import { ssOf, tableOf, viewable } from "./galleryThumbs";
import type { GalItem } from "./galleryCalc";

const RUN = "gallery";
const fulls = new Map<string, Promise<string>>();

/** ภาพเต็ม PNG ขนาดจริงของภาพนี้ในแคช · ถอดไม่ได้ปฏิเสธพร้อมเหตุผล */
function fullOf(it: GalItem): Promise<string> {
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
  onCover: (movie: string, image: string) => void; refresh: (m: Movie) => void }) {
  const toast = useToast();
  useEffect(() => () => { fulls.clear(); void grabApi.clean(RUN, null).catch(() => {}); }, []);
  /** เหตุผลที่ทำงานกับไฟล์หนังไม่ได้ · null = ทำได้ */
  const goneWhy = (it: GalItem) => (it.m.missing ? "หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่" : null);
  const fail = (title: string) => (e: unknown) => toast({ kind: "bad", title, detail: String(e) });
  const gmOf = async (it: GalItem) => ({ movie: it.m.path, id: it.m.id, table: await tableOf(it.m.path) });

  /** ที่อยู่ภาพสำหรับดูเต็มจอ · ไฟล์ที่บันทึกที่เปิดได้ใช้ไฟล์นั้น ไม่งั้นถอดภาพเต็มจากหนัง */
  const bigSrc = async (it: GalItem) => (viewable(it) ? thumbUrl(it.saved!.path) : thumbUrl(await fullOf(it))) ?? "";
  const bigWhy = (it: GalItem) => (viewable(it) ? null : goneWhy(it));

  const saveWhy = (it: GalItem) => (it.saved?.exists ? "ภาพนี้บันทึกไว้แล้ว" : goneWhy(it));
  const save = async (it: GalItem) => {
    if (saveWhy(it)) return;
    try {
      const gm = await gmOf(it);
      const cache = await fullOf(it).catch(() => null);
      await saveFrames(gm, [itemOf(gm.table, it.n, cache)], toast);
      o.refresh(it.m);
    } catch (e) { fail("บันทึกเฟรมไม่สำเร็จ")(e); }
  };
  const copy = async (it: GalItem) => {
    if (goneWhy(it)) return;
    try {
      const gm = await gmOf(it);
      await copyFrame(gm, itemOf(gm.table, it.n, await fullOf(it).catch(() => null)), toast);
    } catch (e) { fail("คัดลอกภาพไม่สำเร็จ")(e); }
  };
  const cover = async (it: GalItem) => {
    if (goneWhy(it)) return;
    try { o.onCover(it.m.path, await fullOf(it)); } catch (e) { fail("ส่งไปเป็นปกไม่สำเร็จ")(e); }
  };
  const msOf = async (it: GalItem) => (it.ms >= 0 ? it.ms : (await tableOf(it.m.path)).times[it.n] ?? 0);
  const watch = async (it: GalItem) => { if (!goneWhy(it)) try { o.onWatch(it.m.path, it.m.id, await msOf(it)); } catch (e) { fail("เปิดหน้าดูหนังไม่สำเร็จ")(e); } };
  const grab = async (it: GalItem) => { if (!goneWhy(it)) try { const ms = await msOf(it); o.onGrab({ movie: it.m.path, id: it.m.id, range: null, ask: false, aroundMs: ms, view: it.n }); } catch (e) { fail("เปิดหน้าเฟรมไม่สำเร็จ")(e); } };
  const revealWhy = (it: GalItem) => (it.saved?.exists ? null : "ภาพนี้ยังไม่ได้บันทึกเป็นไฟล์");
  const reveal = (it: GalItem) => { if (it.saved?.exists) api.revealMovie(it.saved.path).catch(fail("เปิดโฟลเดอร์ไม่ได้")); };
  /** ไปหน้าเฟรมของเรื่อง ถามช่วงที่จะแตกเหมือนปุ่มแยกเฟรมบนชั้นวาง */
  const grabPage = (m: Movie) => o.onGrab({ movie: m.path, id: m.id, range: null, ask: true });
  return { goneWhy, bigSrc, bigWhy, save, saveWhy, copy, cover, watch, grab, reveal, revealWhy, grabPage };
}
export type GalleryActs = ReturnType<typeof useGalleryActs>;
