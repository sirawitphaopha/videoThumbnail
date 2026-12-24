/* เล่นฉากในรายการต่อกันด้วยตัวเล่นตัวเดียวของหน้านี้ ไม่สร้างไฟล์ (BUGS ข้อ 1112 · รายงานข้อ 14.17.7)
   ฉากถัดไปอยู่เรื่องเดียวกัน เลื่อนไปทั้งที่ยังเล่นอยู่ ตัวเล่นคงภาพเดิมไว้จนภาพใหม่มา · ต่อกันพอดีไม่ต้องเลื่อน
   อยู่เรื่องอื่นต้องเปิดไฟล์ใหม่ จึงถอดภาพเฟรมแรกของฉากนั้นรอไว้ก่อน แล้วคลุมจอจนตัวเล่นพร้อม จอไม่ดำตรงรอยต่อ */
import { useEffect, useRef, useState } from "react";
import { sceneApi, thumbUrl, type SavedScene } from "../../../lib/api";
import { firstMs, getWatch, watchOpen } from "../../../lib/watchJob";
import { getSpeed } from "../../watch/speed";
import type { Stage } from "../useStage";

const POLL_MS = 50,
  /** เปิดไฟล์ใหม่ช้าสุดเท่านี้ เกินแล้วข้ามไปฉากถัดไป */
  OPEN_MS = 20_000,
  /** ตัวเล่นตอบเวลาทุก 80 มิลลิวินาที ช่วงท้ายจึงนับถอยหลังเอง */
  NEAR_MS = 200,
  COVER_H = 720;
const sleep = (ms: number) => new Promise((go) => setTimeout(go, ms));

/** ภาพเฟรมแรกของฉาก ถอดเสร็จและแปลงพร้อมวาดแล้ว · ไม่ได้ใช้หน้าปกแทน */
const covers = new Map<string, Promise<string | null>>();
function coverOf(s: SavedScene): Promise<string | null> {
  const key = `${s.id}|${s.from}`,
    had = covers.get(key);
  if (had) return had;
  const job = sceneApi
    .strip(s.file.path, [s.from], COVER_H, `join-${s.id}`)
    .catch(() => [])
    .then(async ([got]) => {
      const url = thumbUrl(got ?? s.cover?.path ?? null);
      if (!url) return null;
      const img = new Image();
      img.src = url;
      await img.decode().catch(() => {});
      return url;
    });
  covers.set(key, job);
  if (covers.size > 40) covers.delete(covers.keys().next().value!);
  return job;
}

/** end เล่นครบหรือกดหยุด · left ไปที่อื่นแล้ว เลื่อนเวลาออกไป เปิดฉากหรือเรื่องอื่น ไปหน้าอื่น */
type RowOver = "end" | "left";
/** onEnter ถึงฉากไหนแล้ว ให้หน้าเลือกฉากนั้นตาม · onOver เลิกเล่นแล้ว */
export function usePlayRow(
  stage: Stage,
  active: boolean,
  list: SavedScene[],
  onEnter: (s: SavedScene) => void,
  onOver?: (why: RowOver) => void,
) {
  const { w } = stage,
    [now, setNow] = useState<string | null>(null),
    /** ภาพของฉากนี้ขึ้นแล้ว นับถอยหลังท้ายฉากได้ */
    [there, setThere] = useState(false),
    [cover, setCover] = useState<string | null>(null),
    turn = useRef(0),
    live = useRef({ stage, list, onEnter, onOver });
  // ตัวรอกับตัวจับเวลาเรียกของรอบวาดล่าสุด
  // oxlint-disable-next-line react/refs -- อ่านนอกการวาดเท่านั้น
  live.current = { stage, list, onEnter, onOver };

  const over = (why: RowOver) => {
    turn.current++;
    setNow(null);
    setCover(null);
    live.current.onOver?.(why);
  };
  const after = (id: string): SavedScene | undefined => {
    const { list } = live.current;
    return list[list.findIndex((s) => s.id === id) + 1];
  };

  const enter = async (s: SavedScene, before: SavedScene | null) => {
    const my = ++turn.current,
      { path } = s.file,
      same = getWatch().movie === path;
    setNow(s.id);
    setThere(false);
    const next = after(s.id);
    if (next && next.file.path !== path) void coverOf(next);
    if (same) {
      // ฉากที่ต่อกันพอดีเล่นต่อไปเลย ไม่มีรอยให้สะดุด
      if (!before || before.file.path !== path || before.frames[1] + 1 !== s.frames[0])
        live.current.stage.seekFrame(s.frames[0]);
    } else {
      setCover(await coverOf(s));
      if (my !== turn.current) return;
      watchOpen(path, s.movie, s.from * 1000, true);
    }
    for (const end = Date.now() + OPEN_MS; Date.now() < end;) {
      await sleep(POLL_MS);
      if (my !== turn.current) return;
      // ระหว่างรอมีคนเปิดเรื่องอื่น
      if (getWatch().movie !== path) return over("left");
      if (getWatch().mpvErr) break;
      // เปิดไฟล์ใหม่สั่งให้เล่นไว้แล้ว เล่นอยู่จึงแปลว่าเปิดเสร็จ · ready ของรอบวาดก่อนยังเป็นของไฟล์เดิม
      const opened = same ? live.current.stage.ready : getWatch().playing;
      if (!opened || (await sceneApi.seeking().catch(() => false))) continue;
      if (my !== turn.current) return;
      if (!getWatch().playing) live.current.stage.toggle();
      setCover(null);
      setThere(true);
      live.current.onEnter(s);
      return;
    }
    const more = after(s.id);
    if (more) void enter(more, null);
    else over("end");
  };

  const cur = list.find((s) => s.id === now) ?? null,
    start = cur ? firstMs(w.table, cur.from) : 0,
    end = cur ? firstMs(w.table, cur.to) : 0;
  useEffect(() => {
    if (!cur || !there) return;
    // เปิดเรื่องอื่นเอง หรือย้อนออกไปก่อนต้นฉาก เลิกเล่นต่อกัน
    if (w.movie !== cur.file.path || w.posMs < start - NEAR_MS) {
      // oxlint-disable-next-line react/set-state-in-effect -- ตอบสนองเรื่องกับเวลาที่ตัวเล่นบอก ไม่ใช่ค่าที่คิดจากหน้าจอ
      over("left");
      return;
    }
    const left = (end - w.posMs) / getSpeed();
    if (left > NEAR_MS || (!w.playing && left > 0)) return;
    const id = setTimeout(
      () => {
        const next = after(cur.id);
        if (next) void enter(next, cur);
        else {
          live.current.stage.pause();
          over("end");
        }
      },
      Math.max(0, left - 10),
    );
    return () => clearTimeout(id);
  }, [cur, there, w.movie, w.posMs, w.playing, start, end]); // eslint-disable-line react-hooks/exhaustive-deps
  // เอาฉากที่กำลังเล่นออกจากรายการ หรือไปหน้าอื่น
  const gone = !!now && (!active || !cur);
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- สั่งตัวเล่นให้เลิก ทำครั้งเดียวตอนฉากหลุดจากรายการ
    if (gone) over("left");
  }, [gone]);

  return {
    now,
    cover,
    /** เริ่มจากฉากนี้ ไม่ส่งคือฉากแรก */
    play: (s = list[0]) => {
      if (s) void enter(s, null);
    },
    stop: () => {
      live.current.stage.pause();
      over("end");
    },
    /** เลิกเพราะกำลังจะเปิดอย่างอื่น ตัวเล่นไม่ถูกยุ่ง */
    leave: () => over("left"),
  };
}
export type PlayRow = ReturnType<typeof usePlayRow>;
