/* จอเล่นกับเส้นเวลาใต้แผนที่ภาพ (BUGS ข้อ 1229) · ยืมตัวเล่นของหน้าดูหนังผ่าน useStage แบบเดียวกับหน้าฉาก
   คืนก้อนหน้าตาเดียวกับที่ชิ้นของหน้าฉากรับ (scene/linePg.ts) ขั้น 4 เติม range กับ setRange ที่นี่ */
import { useEffect, useMemo, useRef } from "react";
import { useSceneSt, scenesOf } from "../../lib/sceneJob";
import type { Spot } from "../../lib/tagging/spot";
import { fileSec, firstMs, watchOpen } from "../../lib/watchJob";
import type { PlayPg, StagePg, WholePg } from "../scene/linePg";
import { has } from "../scene/sceneCalc";
import { useStage } from "../scene/useStage";
import { useFollow, useView } from "../scene/useView";
import { getSpeed, setSpeed } from "../watch/speed";

/** หนังที่เปิดในหน้านี้ movie เลขเรื่องบนชั้น */
export type OpenFilm = { path: string; movie: string | null; title: string };

/** เปิดจอเล่นแล้วเส้นเวลาเห็นกว้างเท่านี้ ภาพรวมทั้งเรื่องดูจากแผนที่ */
const NEAR_SEC = 300;
const none = () => {};

export function useDock(film: OpenFilm, active: boolean, spot: Spot) {
  const stage = useStage(active),
    { w, fr, frame } = stage,
    ready = !!fr && stage.count > 0 && w.movie === film.path,
    // ตารางเฟรมยังไม่มา ใช้จำนวนคร่าว ๆ ไปก่อน
    count = Math.max(1, ready ? stage.count : Math.round((stage.durMs / 1000) * 24)),
    view = useView(count),
    ver = useSceneSt().ver,
    // oxlint-disable-next-line react/exhaustive-deps -- ver เปลี่ยนเมื่อหาจุดเปลี่ยนภาพแบบละเอียดเสร็จ
    cuts = useMemo(() => scenesOf(w.table).list, [w.table, ver]),
    begun = useRef(false);
  useFollow(view, frame, stage.aim !== null);

  /** เส้นเวลาเห็น sec วินาทีรอบเฟรมนี้ */
  const around = (at: number, sec: number) => {
    const half = (sec / 2) * (fr?.value ?? 24);
    view.set({ a: at - half, b: at + half });
  };
  useEffect(() => {
    if (!ready || begun.current) return;
    begun.current = true;
    around(frame, NEAR_SEC);
  });
  const sec = ready && fr ? fileSec(w.table, fr.timeAt(frame)) : w.posMs / 1000;
  // เผื่อครึ่งมิลลิวินาที เวลาในไฟล์กับเวลาในตารางเฟรมปัดเศษไม่เท่ากัน ช่องที่กดต้องเป็นช่องที่ขึ้น
  useEffect(() => spot.set(sec + 0.0015), [spot, sec]);
  useEffect(() => () => spot.set(null), [spot]);

  /** ไปเวลานี้ เล่นอยู่ก็เล่นต่อจากตรงนั้น */
  const goTo = (t: number) => {
    if (!ready || !fr) return watchOpen(film.path, film.movie, t * 1000, false, true);
    const at = Math.min(stage.count - 1, fr.frameAt(Math.floor(firstMs(w.table, t)), "start"));
    if (!has(view.now(), at)) view.centre(at);
    void stage.land(at);
  };

  // ออกจากหน้าหรือปิดจอเล่น หน้าดูหนังได้ความเร็วเดิมของมัน ไม่ค้างที่ 16 เท่าหรือเงียบ
  useEffect(() => {
    if (!active) return;
    const was = getSpeed();
    return () => {
      if (getSpeed() !== was) setSpeed(was);
    };
  }, [active]);

  const subject = useMemo(() => ({ movie: film.movie, path: film.path, title: film.title }), [film]),
    pg: WholePg & StagePg & PlayPg = {
      active,
      stage,
      subject,
      gone: false,
      ready,
      count,
      view,
      cuts,
      items: [],
      cur: null,
      range: null,
      draft: null,
      setRange: none,
      open: none,
      toggle: stage.toggle,
      playing: w.playing,
      row: { cover: null },
    };
  return { pg, goTo, around: (sec: number) => around(frame, sec) };
}
