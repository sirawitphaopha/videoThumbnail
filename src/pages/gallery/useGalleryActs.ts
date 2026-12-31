/* งานบนภาพของหน้าคลังภาพ ดูเต็มจอ บันทึก คัดลอก ส่งไปเป็นปก ไปดูหนังตรงเฟรม แตกเฟรมรอบภาพ เปิดโฟลเดอร์ (BUGS ข้อ 202.2)
   ใช้ตัวบันทึกกับตัวคัดลอกชุดเดียวกับหน้าเฟรม (grabActions.ts) ข้อความแจ้งผลจึงเหมือนกัน
   ภาพเต็มขนาดจริงถอดลงแคชรอบของหน้านั้นครั้งเดียวต่อภาพ ใช้ทั้งดูเต็มจอ ส่งไปเป็นปก และบันทึก (ไม่ถอดซ้ำ)
   ฉากไปดูหนังตรงฉาก เปิดในหน้าฉาก กดหัวใจ (BUGS ข้อ 1113) */
import { useEffect } from "react";
import { useFrameSave } from "../../components/saveMenu";
import { useToast } from "../../components/Toasts";
import { api, grabApi, nextGrabJob, sceneApi, thumbUrl, type FrameImg, type Movie } from "../../lib/api";
import type { GrabReq } from "../../lib/grabJob";
import { MOST_FILES } from "../../lib/compare/timing";
import { sendCompare, sendTagging } from "../../lib/encodeBus";
import { isTagged } from "../../lib/poses/asScene";
import { likeTagged } from "../../lib/poses/likeTagged";
import { patchScene } from "../../lib/savedScenes";
import { fileSec, firstMs } from "../../lib/watchJob";
import { copyFrame, itemOf, likeWhy, saveFrames, setLike } from "../framegrab/grabActions";
import { FORMATS, formatOfPath } from "../framegrab/saveFormats";
import type { CoverImage } from "../poster/PosterPage";
import type { SceneReq } from "../scene/ScenePage";
import { isGone, type GalItem, type GalScene, type GalShot } from "./galleryCalc";
import { fileUrl, ssOf, tableOf, thumbOf, viewable } from "./galleryThumbs";

/** แคชภาพเต็มแยกตามหน้าที่ใช้ คลังภาพสองคลังกับการ์ดเฟรมที่ชอบในแผงรายละเอียดใช้รอบของตัวเอง ปิดหน้าหนึ่งไม่ล้างแคชของอีกหน้า (BUGS ข้อ 203.57) */
const runs = new Map<string, Map<string, Promise<string>>>();
const fullsOf = (run: string) => {
  let m = runs.get(run);
  if (!m) runs.set(run, (m = new Map()));
  return m;
};

/** ภาพเต็ม PNG ขนาดจริงของภาพนี้ในแคช · ถอดไม่ได้ปฏิเสธพร้อมเหตุผล */
function fullOf(it: GalShot, run: string): Promise<string> {
  const fulls = fullsOf(run),
    old = fulls.get(it.key);
  if (old) return old;
  const job = (async () => {
    let path = "";
    await grabApi.full(it.m.path, run, nextGrabJob(), await ssOf(it), it.n, 1, (m) => {
      if (m.dir && m.done) path = `${m.dir}${m.dir.includes("/") ? "/" : "\\"}${it.n}.png`;
    });
    if (!path) throw new Error("ถอดภาพเต็มไม่สำเร็จ");
    return path;
  })();
  job.catch(() => fulls.delete(it.key));
  fulls.set(it.key, job);
  return job;
}

async function msOf(it: GalShot) {
  return it.ms >= 0 ? it.ms : ((await tableOf(it.m.path)).times[it.n] ?? 0);
}
const gmOf = async (it: GalShot) => ({ movie: it.m.path, id: it.m.id, table: await tableOf(it.m.path) });

/** ชนิดไฟล์ของภาพที่บันทึกไว้ · null = ยังไม่บันทึกหรือไฟล์หาย */
const savedFmt = (it: GalShot) => (it.saved?.exists ? formatOfPath(it.saved.path) : null);
/** เหตุผลที่ทำงานกับไฟล์หนังไม่ได้ · null = ทำได้ */
const goneWhy = (it: GalItem) => (isGone(it) ? "หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่" : null);
/** เหตุผลที่บันทึกเป็นชนิดนี้ไม่ได้ · null = ได้ */
const fmtWhy = (it: GalShot, f: FrameImg["format"]) =>
  goneWhy(it) ?? (savedFmt(it) === f ? `ภาพนี้มีไฟล์ ${FORMATS.find((x) => x.value === f)?.label ?? f} อยู่แล้ว` : null);
const revealWhy = (it: GalShot) => (it.saved?.exists ? null : it.saved ? "ไฟล์ที่บันทึกไว้หายไปแล้ว" : "ภาพนี้ยังไม่ได้บันทึกเป็นไฟล์");

export type GalleryGo = {
  onWatch: (movie: string, id: string | null, ms: number) => void;
  onGrab: (r: GrabReq) => void;
  onCover: (movie: string, image: CoverImage) => void;
  /** เปิดในหน้าฉาก · การ์ดเฟรมที่ชอบไม่มีฉาก จึงไม่ส่ง */
  onScene?: (r: SceneReq) => void;
};

export function useGalleryActs(o: GalleryGo & { refresh: (m: Movie) => void }, run = "gallery") {
  const toast = useToast();
  // ค่าตั้งภาพเฟรมกับตัวเตรียมค่าตั้งก่อนบันทึก ตัวกลาง components/saveMenu.tsx (BUGS ข้อ 203.49)
  const { fi, prepare } = useFrameSave();
  useEffect(
    () => () => {
      fullsOf(run).clear();
      void grabApi.clean(run, null).catch(() => {});
    },
    [run],
  );
  const fail = (title: string) => (e: unknown) => toast({ kind: "bad", title, detail: String(e) });
  /** ทำงานที่ต้องใช้ไฟล์หนัง ไม่สำเร็จขึ้นแถบแดง */
  const attempt = async (it: GalItem, title: string, work: () => Promise<unknown>) => {
    if (goneWhy(it)) return;
    try {
      await work();
    } catch (e) {
      fail(title)(e);
    }
  };

  /** ที่อยู่ภาพสำหรับดูเต็มจอ · ไฟล์ที่บันทึกที่เปิดได้ใช้ไฟล์นั้น ไม่งั้นถอดภาพเต็มจากหนัง · ฉากได้ภาพเคลื่อนไหววนไป */
  const bigSrc = async (it: GalItem) => {
    // ฉากเล่นจากไฟล์หนัง ภาพนี้ใช้ตอนหาไฟล์หนังไม่เจอ
    if (it.kind === "scene") return thumbOf(it) ?? "";
    return fileUrl(it) ?? thumbUrl(await fullOf(it, run)) ?? "";
  };
  const bigWhy = (it: GalItem) => {
    if (it.kind === "scene") return thumbOf(it) ? null : goneWhy(it);
    return viewable(it) ? null : goneWhy(it);
  };

  // บันทึกแบบละเอียดเหมือนส่วนเลือกช่วงของหน้าเฟรม เลือกชนิดไฟล์ JPG เลือกคุณภาพ ภาพที่บันทึกแล้วบันทึกซ้ำเป็นชนิดอื่นได้ (BUGS ข้อ 203.36 203.45)
  /** บันทึกเป็นชนิดที่เลือก จำชนิดกับคุณภาพเป็นค่าตั้งก่อน (ตัวบันทึกฝั่งโปรแกรมอ่านคุณภาพจากค่าตั้ง) แบบ RestPeek saveAs */
  const saveAs = async (it: GalShot, format: FrameImg["format"], q?: number) => {
    if (fmtWhy(it, format)) return;
    await attempt(it, "บันทึกเฟรมไม่สำเร็จ", async () => {
      await prepare(it.m.path, it.m.id, format, q);
      const gm = await gmOf(it),
        cache = await fullOf(it, run).catch(() => null);
      await saveFrames(gm, [itemOf(gm.table, it.n, cache)], toast, undefined, format);
      o.refresh(it.m);
    });
  };
  const save = (it: GalShot) =>
    saveAs(it, fmtWhy(it, fi.format) ? (FORMATS.find((x) => !fmtWhy(it, x.value))?.value ?? fi.format) : fi.format);
  /** กดหรือเลิกหัวใจ ตัวเดียวกับหน้าเฟรม (ข้อ 203.36 "ให้มีปุ่มกดหัวใจออก") */
  const like = async (it: GalShot, on: boolean) => {
    try {
      await setLike(it.m.id, [{ n: it.n, ms: await msOf(it) }], on, toast);
    } catch (e) {
      fail("กดหัวใจไม่สำเร็จ")(e);
    }
  };
  const copy = (it: GalShot) =>
    attempt(it, "คัดลอกภาพไม่สำเร็จ", async () => {
      const gm = await gmOf(it);
      await copyFrame(gm, itemOf(gm.table, it.n, await fullOf(it, run).catch(() => null)), toast);
    });
  // ไปหน้าใส่โปสเตอร์ทันที ภาพเต็มที่ยังถอดอยู่ส่งไปให้หน้านั้นรอ (BUGS ข้อ 203.61)
  const cover = async (it: GalShot) => {
    if (!goneWhy(it)) o.onCover(it.m.path, fullOf(it, run));
  };
  const watch = (it: GalShot) =>
    attempt(it, "เปิดหน้าดูหนังไม่สำเร็จ", async () => o.onWatch(it.m.path, it.m.id, await msOf(it)));
  const grab = (it: GalShot) =>
    attempt(it, "เปิดหน้าเฟรมไม่สำเร็จ", async () =>
      o.onGrab({ movie: it.m.path, id: it.m.id, range: null, ask: false, aroundMs: await msOf(it), view: it.n }),
    );
  /** เทียบเฟรมนี้กับไฟล์อื่นของเรื่องเดียวกัน · เก็บภาพจากหลายไฟล์ไว้แล้วเปิดด้วยไฟล์พวกนั้น ไม่งั้นไฟล์ที่แปลงแล้วขึ้นให้เอง */
  const compare = (it: GalShot) =>
    attempt(it, "เปิดหน้าเทียบเฟรมไม่สำเร็จ", async () => {
      const same = it.mark?.same?.films.slice(0, MOST_FILES),
        films = same ?? [{ path: it.m.path, id: it.m.id, ms: await msOf(it) }],
        [first] = films;
      // เวลาเป็นของไฟล์แรก หน้าเทียบหาของไฟล์อื่นให้เอง
      sendCompare({
        files: films.map(({ path, id }) => ({ path, id })),
        at: fileSec(await tableOf(first!.path), first!.ms),
      });
    });
  const reveal = (it: GalShot) => {
    if (it.saved?.exists) api.revealMovie(it.saved.path).catch(fail("เปิดโฟลเดอร์ไม่ได้"));
  };
  /** ไปหน้าเฟรมของเรื่อง ถามช่วงที่จะแตกเหมือนปุ่มแยกเฟรมบนชั้นวาง */
  const grabPage = (movie: string, id: string) => o.onGrab({ movie, id, range: null, ask: true });

  const watchScene = (it: GalScene) =>
    attempt(it, "เปิดหน้าดูหนังไม่สำเร็จ", async () => {
      // ไม่มีตารางเฟรมไปที่เวลาในไฟล์ตรง ๆ คลาดไม่กี่เฟรม ดีกว่าไม่ไป
      const table = await tableOf(it.m.path).catch(() => null);
      o.onWatch(it.m.path, it.m.id ?? null, Math.max(0, firstMs(table, it.scene.from)));
    });
  const toScene = (it: GalScene, anim: boolean) =>
    o.onScene?.({ path: it.m.path, id: it.m.id, scene: it.scene.id, anim });
  /** ช่วงท่ากับหมุดไม่ได้อยู่ในหน้าฉาก แก้ที่หน้าติดแท็ก (BUGS ข้อ 1232) */
  const openScene = (it: GalScene) =>
    isTagged(it.scene)
      ? sendTagging({ path: it.m.path, movie: it.m.id ?? null, at: it.scene.from })
      : toScene(it, false);
  /** หน้าต่างทำภาพเคลื่อนไหวอยู่ในหน้าฉาก เปิดต่อให้เลย (ชั้น 2.3) */
  const makeAnim = (it: GalScene) => toScene(it, true);
  const likeScene = async (it: GalScene, on: boolean) => {
    try {
      if (isTagged(it.scene)) await likeTagged(it.scene, on);
      else patchScene(await sceneApi.set(it.scene.id, { liked: on }));
    } catch (e) {
      fail("กดหัวใจไม่สำเร็จ")(e);
    }
  };

  return {
    goneWhy,
    bigSrc,
    bigWhy,
    save,
    saveAs,
    saveWhy: goneWhy,
    fmtWhy,
    fi,
    like,
    likeOff: (it: GalShot) => likeWhy(it.m.id),
    copy,
    cover,
    watch,
    grab,
    reveal,
    revealWhy,
    grabPage,
    compare,
    watchScene,
    openScene,
    makeAnim,
    likeScene,
  };
}
export type GalleryActs = ReturnType<typeof useGalleryActs>;
