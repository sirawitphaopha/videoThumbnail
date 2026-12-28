/* ค่ากับงานของหน้าต่างทำภาพเคลื่อนไหวทั้งบาน (BUGS ข้อ 1113)
   ค่าที่ตั้งไว้เก็บตามที่ผู้ใช้ตั้ง · ค่าที่ส่งไปทำ (spec) ลดให้อยู่ในเพดานของหนังกับชนิดนั้นแล้ว สลับชนิดกลับมาจึงได้ค่าเดิมครบ */
import { useEffect, useState } from "react";
import type { AnimKind, AnimSpec } from "../../../lib/api/anim";
import {
  firstFiles,
  firstLook,
  firstName,
  fitted,
  loadAnim,
  naturalOf,
  offOf,
  parted,
  saveAnim,
  safeName,
  tooLong,
} from "../../../lib/scene/animSpec";
import { fileSec, firstMs } from "../../../lib/watchJob";
import { restPics } from "../../../lib/scene/pics";
import LIMITS from "../../../lib/scene/animLimits.json";
import { useClipDir } from "../make/useClipDir";
import { useAnimMake } from "./useAnimMake";
import { useAnimMovie } from "./useAnimMovie";
import { useAnimStill } from "./useAnimStill";
import { useAnimTry } from "./useAnimTry";

/** ช่วงของหนังที่จะทำ วินาทีแบบ fileSec · to ไม่ส่งคือยาวเท่าค่าตั้งต้น · movie เลขเรื่องบนชั้น ไม่อยู่บนชั้นเป็น null · scene ชื่อฉาก */
export type AnimReq = {
  path: string;
  title: string;
  movie: string | null;
  from: number;
  to?: number;
  scene?: string;
  /** ภาพเล็กของต้นช่วงที่มีอยู่แล้ว ขึ้นทันทีก่อนภาพชัดมา (BUGS ข้อ 1358) */
  poster?: string | null;
  /** ไม่มีภาพเล็กของแถบเวลา ใช้ภาพของแผนที่ (lib/tagging/tiles.ts) */
  tile?: React.CSSProperties | null;
};
/** ตัวอย่างยาวเท่านี้ก่อน ผู้ใช้เลือกยาวขึ้นได้ (BUGS ข้อ 1359) */
export const SAMPLE = 3;

/** เลขของหน้าต่างแต่ละบาน งานของบานที่ปิดไปแล้วจึงไม่ปนกับบานใหม่ · เป็นเลขล้วน Rust ใช้ตั้งชื่อไฟล์ชั่วคราวได้ */
let opened = 0;

export function useAnim(req: AnimReq) {
  const [uid] = useState(() => ++opened),
    [late, setLate] = useState(false),
    movie = useAnimMovie(req.path, late),
    { film, fr, table } = movie,
    [memory] = useState(loadAnim),
    [kind, setKind] = useState(memory.kind),
    [files, setFiles] = useState(memory.files),
    [look, setLook] = useState(() => firstLook(req.from, req.to ?? req.from + LIMITS.seconds.usual)),
    [sample, setSample] = useState(SAMPLE),
    dir = useClipDir(req.path),
    /** ชื่อที่ผู้ใช้พิมพ์เอง ยังไม่พิมพ์ใช้ชื่อที่ตั้งให้พอดีกับที่เก็บ */
    [typed, setTyped] = useState<string | null>(null),
    name = typed ?? firstName(req.title, req.from, req.scene ?? "", dir);
  const asked: AnimSpec = { kind, ...look, ...files[kind] },
    spec = fitted(asked, film),
    long = tooLong(spec),
    trial = useAnimTry(req.path, movie.waiting || long ? null : spec, sample, `anim-try-${uid}`),
    still = useAnimStill(req.path, req.from, `anim-still-${uid}`),
    making = useAnimMake(req.path, `anim-make-${uid}`);

  // ทำภาพอยู่ คิวภาพของแถบเวลากับแผนที่ข้างหลังพักก่อน ไม่แย่งอ่านไดรฟ์
  const reading = !long && (!trial.shown || trial.busy || making.making);
  useEffect(() => (reading ? restPics() : undefined), [reading]);
  if (!late && (trial.shown || trial.error)) setLate(true);
  const change = (patch: Partial<AnimSpec>) => {
    const { file, look: seen } = parted(patch);
    making.forget();
    if (Object.keys(seen).length) setLook((l) => ({ ...l, ...seen }));
    if (Object.keys(file).length) setFiles((all) => ({ ...all, [kind]: { ...all[kind], ...file } }));
  };
  const choose = (k: AnimKind) => {
    if (k === kind) return;
    making.forget();
    setKind(k);
  };
  // ยังไม่ได้แก้อะไรไม่ต้องจำ ค่าตั้งต้นที่ปรับในรุ่นหน้าจึงยังมีผล
  useEffect(() => {
    if (kind !== memory.kind || files !== memory.files) saveAnim(kind, files);
  }, [kind, files, memory]);

  /** เวลาของขอบเฟรม และเฟรมของเวลานั้น ใช้ได้เมื่อมีตารางเวลาเฟรม */
  const frames = fr && {
    first: fr.frameAt(firstMs(table, look.from)),
    /** เฟรมถัดจากเฟรมสุดท้าย */
    end: Math.min(movie.count, fr.frameAt(firstMs(table, look.to))),
    count: movie.count,
    secondAt: (n: number) => fileSec(table, fr.timeAt(n)),
    near: (sec: number) => {
      const ms = firstMs(table, sec),
        n = fr.frameAt(ms);
      return ms - fr.timeAt(n) > fr.timeAt(n + 1) - ms ? n + 1 : n;
    },
  };
  /** ช่วง [a, b) เป็นเลขเฟรม สั้นสุดหนึ่งเฟรม อยู่ในเรื่องเสมอ */
  const setRange = (a: number, b: number) => {
    if (!frames) return;
    const first = Math.min(Math.max(a, 0), frames.count - 1),
      end = Math.min(Math.max(b, first + 1), frames.count);
    change({ from: frames.secondAt(first), to: frames.secondAt(end) });
  };
  /** ให้ช่วงยาวเท่านี้โดยจุดเริ่มอยู่ที่เดิม */
  const setLength = (seconds: number) => {
    if (frames) setRange(frames.first, frames.near(look.from + seconds));
    else change({ to: look.from + seconds });
  };

  const cleanName = safeName(name),
    blocked = long ?? (cleanName ? null : "ตั้งชื่อไฟล์ก่อนจึงบันทึกได้");
  return {
    req,
    movie,
    kind,
    choose,
    asked,
    spec,
    off: offOf(spec),
    change,
    /** ค่าของไฟล์กลับเป็นค่าตั้งต้นของชนิดนี้ */
    resetFile: () => change(firstFiles()[kind]),
    frames,
    setRange,
    setLength,
    natural: film && naturalOf(spec, film),
    long,
    name,
    setName: (v: string) => {
      making.forget();
      setTyped(v);
    },
    trial,
    /** ตัวอย่างบนจอยาวกี่วินาที */
    sample,
    setSample,
    still,
    making,
    blocked,
    save: () => {
      if (!blocked) void making.make(spec, cleanName);
    },
  };
}
export type AnimPg = ReturnType<typeof useAnim>;
