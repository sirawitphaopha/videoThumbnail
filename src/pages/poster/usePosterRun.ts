/* วิธีใส่ปก ที่ว่าง เริ่มงาน ล้างทั้งหมด · ภาพจากหนัง เช็กชื่อ ทำรูปใหม่อยู่ posterRunParts.ts
   แยกจาก PosterPage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 8) เนื้อโค้ดยกมาทั้งก้อน */
import { useEffect, useRef, useState } from "react";
import { posterApi, type StreamInfo } from "../../lib/api/index";
import { setPosterJob } from "../../lib/posterJob";
import { spaceShort, useFree } from "../../lib/drives";
import { blockedWhy, problemOf, rechoosePoster, useMovieFrame, useNameCheck, type Redo } from "./posterRunParts";
import type { Po1 } from "./posterCtx";

export function usePosterRun(c: Po1) {
  const {
    ack,
    checkOutput,
    checkSource,
    choice,
    drop,
    job,
    movie,
    moviePath,
    movies,
    original,
    output,
    poster,
    posterErr,
    run,
    setAskDelete,
    setAskMp4,
    setChoice,
    setDrop,
    setMovie,
    setMovieErr,
    setMoviePath,
    setOnce,
    setPoster,
    setPosterErr,
    setRun,
    setTyped,
    setUserCrop,
    typed,
  } = c;
  const isMkv = movie?.ext === "mkv";
  const mode = output === "mp4" ? "mp4" : isMkv ? "cover" : "wrap";
  const mp4Bad: StreamInfo[] =
    output === "mp4" && movie
      ? movie.streams.filter(
          (s) =>
            (s.mp4 === "no" && !drop.includes(s.index)) ||
            (s.mp4 === "style" && !ack.includes(s.index) && !drop.includes(s.index)),
        )
      : [];
  const mp4VideoBad = mp4Bad.some((s) => s.kind === "video" && s.mp4 === "no");
  const inLib = movies.find((m) => moviePath && m.path.toLowerCase() === moviePath.toLowerCase());
  const hasCover = !!inLib?.thumb,
    framePath = movie?.path ?? null,
    frameDur = movie?.duration ?? 0;
  const frameUrl = useMovieFrame(framePath, frameDur, hasCover);
  const newStem = typed ?? movie?.name ?? "";
  const nameProblem = useNameCheck(mode === "cover" || run.state === "working" ? null : moviePath, output, newStem);
  // ที่ว่างในโฟลเดอร์ของหนัง · สูตรเดียวกับ poster.rs เปลี่ยนรูปแนบ MKV ใช้สองเท่าของรูปบวก 16 MB ห่อเป็น MKV ใหม่ใช้ขนาดหนังบวกรูปบวก 64 MB ไม่พอเตือนข้างปุ่มก่อนกด (BUGS ข้อ 94)
  const posterFree = useFree(moviePath);
  const pBytes = choice?.render.bytes ?? 0;
  const posterShort =
    movie && choice
      ? spaceShort(
          posterFree,
          mode === "cover" ? pBytes * 2 + 16 * 1024 * 1024 : movie.size + pBytes + 64 * 1024 * 1024,
        )
      : null;
  const startLabel =
    output === "mp4"
      ? "ส่งออกเป็น MP4 พร้อมโปสเตอร์"
      : isMkv
        ? inLib?.hasCover
          ? "เปลี่ยนโปสเตอร์"
          : "ใส่โปสเตอร์ลงไฟล์นี้"
        : "ห่อเป็น MKV พร้อมโปสเตอร์";
  // rendering ประกาศก่อน blocked ปุ่มเริ่มต้องรอรูปแบบใหม่ที่เลือกบนการ์ด (AUDIT ข้อ 43 · เดิมกดเริ่มระหว่างทำรูปได้ ไฟล์ได้รูปแบบเก่า)
  const [rendering, setRendering] = useState(false);
  const blocked = blockedWhy({ movie, choice, rendering, posterErr, mp4VideoBad, nameProblem, posterShort });

  const start = async (dropNow: number[] = drop) => {
    if (!movie || !moviePath || !choice) return;
    setPosterJob({
      run: { state: "working", progress: null },
      path: moviePath,
      movie,
      mode,
      poster,
      choice,
      name: mode === "cover" ? null : newStem,
    });
    try {
      const result = await posterApi.apply({
        path: moviePath,
        output,
        checkSource,
        checkOutput,
        original: mode === "cover" ? "keep" : original,
        drop: dropNow,
        name: mode === "cover" ? undefined : newStem,
        // รูปที่จอแสดงต้องเป็นรูปที่จะเขียน (AUDIT ข้อ 79 · BUGS ข้อ 482.4)
        chosenSha: choice.render.sha ?? null,
      });
      setRun({ state: "done", result });
      if (result.mode !== "cover") {
        setMovie(null);
        setMoviePath(null);
        setTyped(null);
        setPosterJob({ path: null, movie: null, name: null });
      } else
        posterApi
          .inspect(moviePath)
          .then((m) => {
            setMovie(m);
            setPosterJob({ movie: m });
          })
          .catch(() => {});
    } catch (e) {
      setRun({ state: "failed", problem: problemOf(e) });
    }
  };
  /** ทุกทางที่เริ่มงานผ่านตัวนี้ (ปุ่มเริ่ม · ลองใหม่ · ทิ้งแทร็กแล้วทำต่อ) ให้หน้าต่างยืนยันลบ 2 ขั้นขึ้นทุกครั้งที่ตั้งลบไฟล์เดิม
      เดิมปุ่มลองใหม่กับปุ่มทิ้งแทร็กเรียก start ตรง ไฟล์เดิมลงถังขยะได้โดยไม่ถาม (ผู้ช่วยตรวจโค้ดเจอ)
      ready = ผู้เรียกรู้แล้วว่าพร้อม (ปุ่มทิ้งแทร็กข้อสุดท้าย สถานะยังไม่ทันอัปเดต blocked ยังค้างเป็นข้อนั้น) */
  const pendingDrop = useRef<number[] | null>(null);
  /** แทร็กที่เลือกทิ้งไว้ก่อนถามยืนยัน หยิบแล้วล้าง */
  const takePendingDrop = () => {
    const was = pendingDrop.current;
    pendingDrop.current = null;
    return was;
  };
  const pressStart = (dropNow: number[] = drop, ready = false) => {
    if ((blocked && !ready) || run.state === "working") return;
    if (!ready && mp4Bad.length) {
      setAskMp4("start");
      return;
    }
    if (mode !== "cover" && original === "trash") {
      pendingDrop.current = dropNow;
      setAskDelete(1);
      return;
    }
    start(dropNow);
  };
  const rechoose = (patch: Redo) => rechoosePoster(c, patch, setRendering);
  const clearAll = () => {
    if (run.state === "working") return;
    setMovie(null);
    setMoviePath(null);
    setMovieErr(null);
    setPoster(null);
    setPosterErr(null);
    setChoice(null);
    setUserCrop(false);
    setDrop([]);
    setOnce({});
    setTyped(null);
    setRun({ state: "idle" });
    posterApi.clear().catch(() => {});
  };

  const working = run.state === "working";
  const runMode = working ? job.mode : mode;
  // กำลังทำ เสร็จ ไม่สำเร็จ ต้องเห็นได้โดยไม่ต้องเลื่อนหา (สกิล save-status) · การ์ดอยู่ล่างหน้า เลื่อนมาให้เห็นเอง
  const runBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    runBox.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [run.state]);
  const pct = working && run.progress ? Math.round(run.progress.percent) : 0;
  /** สัดส่วนปกใหม่ ไม่เกิน 16 : 9 แบบเดียวกับที่ชั้นวางวาง */
  const newAr = choice ? Math.min(choice.render.width / choice.render.height, 16 / 9) : 2 / 3;
  const newExt = output === "mp4" ? ".mp4" : ".mkv";
  const newName = movie ? movie.name + newExt : "";
  return {
    isMkv,
    mode,
    mp4Bad,
    mp4VideoBad,
    inLib,
    frameUrl,
    hasCover,
    framePath,
    frameDur,
    newStem,
    nameProblem,
    posterFree,
    pBytes,
    posterShort,
    startLabel,
    blocked,
    start,
    takePendingDrop,
    pressStart,
    rendering,
    setRendering,
    rechoose,
    clearAll,
    working,
    runMode,
    runBox,
    pct,
    newAr,
    newExt,
    newName,
  };
}
