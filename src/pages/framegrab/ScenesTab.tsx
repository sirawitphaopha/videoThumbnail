/* แท็บภาพรวมฉากทั้งเรื่องของหน้าเฟรม (BUGS ข้อ 170 ขั้น 7 · ROADMAP 28.25.3 แบบ 10.4 · 28.25.4 28.27.1)
   ตารางเฟรมแรกของทุกฉาก ภาพถอดเฉพาะที่เห็นบนจอ · กดฉากแล้วขึ้นหน้าต่างเลือกเวลาของทั้งฉาก (ยาวเกิน 10 วินาทีตัดเหลือ 10 วินาทีแรก)
   ใช้ keyframe ในตัวหนังก่อน ปุ่มหาแบบละเอียดกดแล้วรันตรงนั้น หยุดได้ */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import InfoTip from "../../components/InfoTip";
import { grabApi, type VidTable } from "../../lib/api";
import type { Framerate } from "../../lib/vidFrames";
import { fileSec } from "../../lib/watchJob";
import { findScenes, scenesOf, stopScenes, useSceneSt } from "../../lib/sceneJob";
import { clock } from "./grabCalc";
import { tip } from "../../lib/tips";

const SCENE_TIP = tip("ScenesTab.SCENE_TIP");

/* ภาพฉากจำไว้นอกแท็บ ต่อหนัง ตามเลขเฟรม (BUGS ข้อ 359.2 รายงานข้อ 346.3 ข้อ 2)
   เดิมภาพอยู่ในแท็บ ไปแท็บอื่นแล้วกลับมา ขอใหม่ทุกภาพ ฝั่ง Rust (grab_peek) สั่ง ffmpeg ภาพละครั้ง
   ภาพเป็น data URL สูง 180 จุด ราว 10 ถึง 30 KB · จำรวมไม่เกินราว 48 MB สูงสุด 3 เรื่อง เกินแล้วทิ้งเรื่องที่ใช้นานสุด
   ตำแหน่งเลื่อนจำไว้ด้วย */
type SceneKeep = { img: Record<number, string>; bytes: number; scroll: number };
const sceneKeep = new Map<string, SceneKeep>();
const SCENE_KEEP_MAX = 3,
  SCENE_KEEP_BYTES = 48 * 1024 * 1024;
function sceneKeepOf(movie: string): SceneKeep {
  let k = sceneKeep.get(movie);
  if (k) {
    sceneKeep.delete(movie);
    sceneKeep.set(movie, k);
    return k;
  }
  k = { img: {}, bytes: 0, scroll: 0 };
  sceneKeep.set(movie, k);
  return k;
}
function sceneKeepTrim(now: SceneKeep) {
  let total = 0;
  for (const k of sceneKeep.values()) total += k.bytes;
  for (const [key, k] of sceneKeep) {
    if (sceneKeep.size <= 1 || (sceneKeep.size <= SCENE_KEEP_MAX && total <= SCENE_KEEP_BYTES)) break;
    if (k === now) continue;
    sceneKeep.delete(key);
    total -= k.bytes;
  }
}
if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__sceneKeep = sceneKeep;

export default function ScenesTab(p: {
  movie: string;
  table: VidTable;
  fr: Framerate;
  aspect: number;
  onPick: (n: number) => void;
}) {
  const ss = useSceneSt();
  const { list, precise } = scenesOf(p.table);
  void ss.ver;
  const keep = useMemo(() => sceneKeepOf(p.movie), [p.movie]);
  const [img, setImg] = useState<Record<number, string>>(() => keep.img);
  const [shown, setShown] = useState(p.movie);
  if (shown !== p.movie) {
    setShown(p.movie);
    setImg(keep.img);
  }
  const box = useRef<HTMLDivElement | null>(null);
  const want = useRef(new Set<number>());
  const asked = useRef(new Set<number>());
  const busyN = useRef(0);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  // ถอดเฉพาะช่องที่เห็นบนจอ ทีละสามงาน (ภาพของ keyframe กระโดดไปได้ทันที) · ภาพที่มีในที่จำแล้วไม่ขอ
  const pump = () => {
    while (busyN.current < 3 && want.current.size) {
      const n = want.current.values().next().value as number;
      want.current.delete(n);
      if (keep.img[n] || asked.current.has(n)) continue;
      asked.current.add(n);
      busyN.current++;
      const k = keep;
      grabApi
        .peek(p.movie, fileSec(p.table, p.fr.timeAt(n)) + 0.001, 180)
        .then(
          (u) => {
            // ภาพที่ได้หลังออกจากแท็บยังลงที่จำ กลับมาไม่ต้องขออีก
            k.img = { ...k.img, [n]: u };
            k.bytes += u.length + 64;
            sceneKeepTrim(k);
            if (live.current && k === keep) setImg(k.img);
          },
          () => {},
        )
        .finally(() => {
          asked.current.delete(n);
          busyN.current--;
          if (live.current) pump();
        });
    }
  };
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // เดิมเช็กภาพที่มีจาก img ที่จับไว้ตอนสร้างตัวดู ภาพที่ได้ทีหลังเลื่อนออกแล้วเลื่อนกลับถูกขอซ้ำ · ตอนนี้เช็กที่จำกลางใน pump
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          const n = Number((e.target as HTMLElement).dataset.gscene);
          if (e.isIntersecting && !keep.img[n]) want.current.add(n);
          else want.current.delete(n);
        }
        pump();
      },
      { root: el, rootMargin: "200px" },
    );
    el.querySelectorAll("[data-gscene]").forEach((c) => io.observe(c));
    return () => io.disconnect();
  }, [list.length, keep]); // eslint-disable-line react-hooks/exhaustive-deps
  // ตำแหน่งเลื่อน จำตอนเลื่อน คืนตอนกลับมา
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.scrollTop = keep.scroll;
    const on = () => {
      keep.scroll = el.scrollTop;
    };
    el.addEventListener("scroll", on, { passive: true });
    return () => el.removeEventListener("scroll", on);
  }, [keep]);
  const busy = ss.busy === p.movie;
  return (
    <div className="gscenes" data-gscenes>
      <div className="glikes-head">
        <span className="small" data-gscenes-sum>
          {list.length.toLocaleString("en-US")} ฉาก จาก{precise ? "การหาแบบละเอียด" : " keyframe ในตัวหนัง"}
        </span>
        <InfoTip title="จุดเปลี่ยนฉาก" tip={SCENE_TIP} />
        {busy ? (
          <>
            <span className="small" data-gscenes-busy>
              กำลังหา {ss.dur ? Math.round((ss.t / ss.dur) * 100) : 0}%
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={stopScenes} data-gscenes-stop>
              หยุด
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void findScenes(p.movie, p.table)}
            aria-disabled={!!ss.busy}
            title={ss.busy ? "กำลังหาของอีกเรื่องอยู่" : "ถอดภาพทั้งเรื่องเพื่อหาจุดเปลี่ยนฉากจริง ใช้เวลาหลายนาที หยุดได้"}
            data-gscenes-find
          >
            {precise ? "หาแบบละเอียดใหม่" : "หาแบบละเอียด"}
          </button>
        )}
        {ss.err && (
          <span className="small bad" data-gscenes-err>
            {ss.err}
          </span>
        )}
      </div>
      <div className="ggrid" ref={box} style={{ gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))" }}>
        {list.map((n, i) => (
          <button
            key={n}
            type="button"
            className="gcell"
            onClick={() => p.onPick(n)}
            title="แตกเฟรมทั้งฉากนี้"
            data-gscene={n}
          >
            <span className="gimg" style={{ aspectRatio: String(p.aspect) }}>
              {img[n] ? <img src={img[n]} alt="" draggable={false} /> : <span className="gwait" />}
            </span>
            <span className="gcap">
              <b>ฉาก {i + 1}</b>
              <span>{clock(p.fr.timeAt(n), false)}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
