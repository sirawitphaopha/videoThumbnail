/* งานของเมนูคลิกขวากับปุ่มแตกเฟรมในหน้าดูหนัง แยกจาก WatchPage.tsx ตามตัวเฝ้าขนาดไฟล์ (BUGS ข้อ 1112 · กฎแบ่งไฟล์ ข้อ 173)
   แตกเฟรม ไปหน้าเฟรม ตั้งช่วงไว้แล้วแตกเลย ไม่งั้นถามช่วงเวลาก่อน */
import { useEffect, useRef, useState } from "react";
import { api, grabApi, nextGrabJob, type PlayerInfo } from "../../lib/api";
import type { GrabReq } from "../../lib/grabJob";
import { askRename } from "../../lib/renameAsk";
import { seekOf } from "../../lib/vidFrames";
import { getWatch, setRange, watchClose } from "../../lib/watchJob";
import { copyFrame, itemOf, saveFrames, setLike } from "../framegrab/grabActions";
import { clock, rangeAround, type Range } from "../framegrab/grabCalc";
import type { CoverImage } from "../poster/PosterPage";
import { grabRange, grabWhy, type Side } from "./sceneMarkCalc";
import { openSubFile } from "./tracks";
import type { SceneKeep } from "./useSceneKeep";
import type { SongDesk } from "./useSongs";
import type { WatchCtx } from "./useWatch";
import type { WatchAct } from "./WatchMenu";

/** เปิดหนังเรื่องนี้ในหน้าอื่นของโปรแกรม (BUGS ข้อ 177.8) · onInfo ส่งเลขเรื่องบนชั้นวางมาด้วยถ้ามี */
export type WatchGo = {
  /** ปิดหนังแล้ว เปิดมาจากชั้นวางกลับชั้นวาง (BUGS ข้อ 278) */
  onClosed?: () => void;
  onCover: (movie: string, image: CoverImage) => void;
  onAv: (path: string) => void;
  onSubPage: (path: string) => void;
  onInfo: (path: string, id: string | null) => void;
};

export function useWatchActs({
  pg,
  go,
  onGrab,
  scene,
  mark,
  songs,
  pick,
  leaveFull,
  showInfo,
}: {
  pg: WatchCtx;
  go: WatchGo;
  onGrab: (r: GrabReq) => void;
  scene: SceneKeep;
  /** ตั้งจุดฉากที่เฟรมนี้ ครบสองจุดแล้วเก็บให้เลย */
  mark: (side: Side, n?: number) => void;
  songs: SongDesk;
  pick: () => void;
  leaveFull: () => void;
  showInfo: () => void;
}) {
  const { w, fr, frame } = pg,
    toast = scene.tell;
  /** ช่วงที่หน้าต่างเลือกช่วงเปิดขึ้นมาถาม */
  const [ask, setAsk] = useState<Range | null>(null);
  const gm = w.movie && w.table ? { movie: w.movie, id: w.id, table: w.table } : null;
  /** แคชภาพเต็มของปุ่มส่งไปเป็นปก รอบเดียวต่อเรื่อง · เปลี่ยนเรื่องหรือออกจากหน้าล้างทิ้ง (AUDIT 2026-12-12 ข้อ 49) */
  const coverRun = useRef("");
  useEffect(() => {
    const run = `wc${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
    coverRun.current = run;
    return () => {
      void grabApi.clean(run, null).catch(() => 0);
    };
  }, [w.movie]);

  /** แตกเฟรม · cut แตกทั้งฉากที่เฟรมนี้อยู่ · ตั้งช่วงไว้แล้วแตกเลย ไม่งั้นถามช่วงเวลา (28.28.5)
      at เฟรมที่คลิกขวา หนังเล่นต่อระหว่างเปิดเมนู ช่วงต้องอยู่รอบเฟรมที่คลิก ไม่ใช่ตำแหน่งที่เล่นไปถึงแล้ว (BUGS ข้อ 175.47) */
  const grab = (cut = false, at = frame) => {
    if (!w.movie) return;
    const range = grabRange(fr, getWatch()),
      why = cut ? null : grabWhy(fr, range);
    if (why) return scene.say({ kind: "info", text: why });
    pg.pause();
    if (cut) return onGrab({ movie: w.movie, id: w.id, range: null, ask: true, scene: at });
    const aroundMs = at === frame || !fr ? w.posMs : fr.timeAt(at);
    // ยังไม่มีช่วง ขึ้นหน้าต่างเลือกช่วงในหน้าดูหนังเลย หนังหยุดแล้ว กดแตกเฟรมในหน้าต่างค่อยไปหน้าเฟรม
    // (BUGS ข้อ 175.55 "กดแตกเฟรมหน้าดูหนัง ก็ให้มันขึ้น popup เเตกเฟรมตรงนี้เลย เเละหนังจะหยุดเอง" · เดิมไปหน้าเฟรมก่อนแล้วค่อยถาม)
    if (!range && fr && w.table) return setAsk(rangeAround(fr, pg.count, aroundMs));
    onGrab({ movie: w.movie, id: w.id, range, ask: !range, aroundMs });
  };
  const close = () => {
    watchClose();
    go.onClosed?.();
  };
  const addSub = async () => {
    const err = await openSubFile();
    if (err) toast({ kind: "bad", title: "เปิดไฟล์ซับไม่สำเร็จ", detail: err });
  };
  /** ถอดภาพเต็ม PNG ของเฟรมนั้นแบบส่วนเลือกช่วง (RestPeek toCover) ไปหน้าใส่โปสเตอร์ทันที หน้านั้นรอภาพเอง (BUGS ข้อ 267) */
  const toCover = (gm: { movie: string; table: Parameters<typeof seekOf>[0] }, at: number) => {
    const shoot = async () => {
      let file: string | null = null;
      // รอบเดียวต่อหน้า ล้างภาพของครั้งก่อนก่อนถอดใหม่ (AUDIT 2026-12-12 ข้อ 49 · เดิมสร้างโฟลเดอร์ใหม่ทุกครั้ง ค้างจนปิดโปรแกรม)
      await grabApi.clean(coverRun.current, null).catch(() => 0);
      await grabApi.full(gm.movie, coverRun.current, nextGrabJob(), seekOf(gm.table, at), at, 1, (m) => {
        if (m.dir && m.done) file = `${m.dir}${m.dir.includes("/") ? "/" : "\\"}${at}.png`;
      });
      if (!file) throw new Error("ลองอีกครั้ง");
      return file as string;
    };
    const job = shoot();
    job.catch(() => {});
    go.onCover(gm.movie, job);
  };

  /** ข้อที่ไม่ใช้เลขเฟรม ใช้ได้ตั้งแต่เริ่มเล่น ไม่ต้องรอตารางเฟรม (BUGS ข้อ 682.2) */
  const anytime = (path: string): Partial<Record<WatchAct, () => void>> => ({
    openOther: pick,
    closeMovie: close,
    subFile: () => void addSub(),
    rename: () => void askRename(path),
    exitFull: leaveFull,
    infoPage: () => go.onInfo(path, w.id),
    infoPop: showInfo,
    av: () => go.onAv(path),
    subPage: () => go.onSubPage(path),
    clearMarks: () => setRange(null),
    keepScene: scene.keep,
    songOp: () => songs.open("op"),
    songEd: () => songs.open("ed"),
    songAgain: songs.again,
  });
  const onFrame = (gm: { movie: string; id: string | null; table: NonNullable<typeof w.table> }, at: number) => ({
    markIn: () => mark("a", at),
    markOut: () => mark("b", at),
    grab: () => grab(false, at),
    grabScene: () => grab(true, at),
    save: () => void saveFrames(gm, [itemOf(gm.table, at)], toast),
    copy: () => void copyFrame(gm, itemOf(gm.table, at), toast),
    cover: () => toCover(gm, at),
    like: () => {
      const liked = pg.movieRec?.likes?.some((l) => l.n === at);
      const ms = gm.table.times[at] ?? 0;
      // หัวใจจดเงียบ ๆ แล้วเมนูปิดไป ไม่รู้ว่ากดติดไหม (BUGS ข้อ 1262 "ควรขึ้นบอกอะไรหน้อยมั้ย ว่ากดเเล้ว")
      void setLike(w.id, [{ n: at, ms }], !liked, toast).then((ok) => {
        if (ok)
          scene.say({ kind: "ok", text: liked ? "เลิกหัวใจเฟรมนี้แล้ว" : "กดหัวใจเฟรมนี้แล้ว", detail: `เวลา ${clock(ms)}` });
      });
    },
  });
  /** at เฟรมที่คลิกขวา ติดลบคือเมนูเปิดก่อนตารางเฟรมมา */
  const act = (a: WatchAct, at: number) => {
    if (!w.movie) return;
    const now = anytime(w.movie)[a];
    if (now) return now();
    // ไม่รู้เลขเฟรมที่คลิก ให้คลิกขวาใหม่ ไม่ทำกับเฟรมผิด
    if (!gm || at < 0)
      return toast({
        kind: "info",
        title: gm ? "คลิกขวาที่ภาพอีกครั้ง" : "ข้อนี้ยังไม่พร้อม ลองอีกครั้งในอีกสักครู่",
      });
    const jobs: Partial<Record<WatchAct, () => void>> = onFrame(gm, at);
    jobs[a]?.();
  };
  const outside = (pl: PlayerInfo | null) => {
    if (!w.movie) return;
    pg.pause();
    (pl ? api.playMovieWith(w.movie, pl.path) : api.playMovie(w.movie)).catch((e) =>
      toast({ kind: "bad", title: "เปิดโปรแกรมเล่นไม่ได้", detail: String(e) }),
    );
  };
  return { gm, ask, setAsk, grab, act, outside, close };
}
