/* แท็บภาพรวมฉากทั้งเรื่องของหน้าเฟรม (BUGS ข้อ 170 ขั้น 7 · ROADMAP 28.25.3 แบบ 10.4 · 28.25.4 28.27.1)
   ตารางเฟรมแรกของทุกฉาก ภาพถอดเฉพาะที่เห็นบนจอ · กดฉากแล้วขึ้นหน้าต่างเลือกเวลาของทั้งฉาก (ยาวเกิน 10 วินาทีตัดเหลือ 10 วินาทีแรก)
   ใช้ keyframe ในตัวหนังก่อน ปุ่มหาแบบละเอียดกดแล้วรันตรงนั้น หยุดได้ */
import { useEffect, useRef, useState } from "react";
import InfoTip from "../../components/InfoTip";
import { grabApi, type VidTable } from "../../lib/api";
import type { Framerate } from "../../lib/vidFrames";
import { fileSec } from "../../lib/watchJob";
import { findScenes, scenesOf, stopScenes, useSceneSt } from "../../lib/sceneJob";
import { clock } from "./grabCalc";

const SCENE_TIP = { w: "จุดเปลี่ยนฉากมาได้สองแบบ", o: [
  ["keyframe ในตัวหนัง", "ตัวเข้ารหัสวิดีโอมักวาง keyframe ตรงจุดตัดฉาก โปรแกรมอ่านมาพร้อมเวลาของเฟรมจึงขึ้นทันที", "เร็ว ไม่ต้องรอ", "คลาดบ้าง เพราะตัวเข้ารหัสวาง keyframe ทุกไม่กี่วินาทีแม้ไม่เปลี่ยนฉาก"],
  ["หาแบบละเอียด", "ffmpeg ดูภาพทุกเฟรมแล้วหาจุดที่ภาพเปลี่ยนจริง ผลจำไว้ต่อไฟล์", "ตรงฉากจริงกว่า", "ต้องถอดภาพทั้งเรื่อง ใช้เวลาหลายนาที"],
] as [string, string, string, string][] };

export default function ScenesTab(p: { movie: string; table: VidTable; fr: Framerate; aspect: number; onPick: (n: number) => void }) {
  const ss = useSceneSt();
  const { list, precise } = scenesOf(p.table);
  void ss.ver;
  const [img, setImg] = useState<Record<number, string>>({});
  const box = useRef<HTMLDivElement | null>(null);
  const want = useRef(new Set<number>());
  const busyN = useRef(0);
  // ถอดเฉพาะช่องที่เห็นบนจอ ทีละสามงาน (ภาพของ keyframe กระโดดไปได้ทันที)
  const pump = () => {
    while (busyN.current < 3 && want.current.size) {
      const n = want.current.values().next().value as number;
      want.current.delete(n);
      busyN.current++;
      grabApi.peek(p.movie, fileSec(p.table, p.fr.timeAt(n)) + 0.001, 180).then((u) => setImg((x) => ({ ...x, [n]: u })), () => {}).finally(() => { busyN.current--; pump(); });
    }
  };
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => {
      for (const e of es) { const n = Number((e.target as HTMLElement).dataset.gscene); if (e.isIntersecting && !img[n]) want.current.add(n); else want.current.delete(n); }
      pump();
    }, { root: el, rootMargin: "200px" });
    el.querySelectorAll("[data-gscene]").forEach((c) => io.observe(c));
    return () => io.disconnect();
  }, [list.length, p.movie]); // eslint-disable-line react-hooks/exhaustive-deps
  const busy = ss.busy === p.movie;
  return (
    <div className="gscenes" data-gscenes>
      <div className="glikes-head">
        <span className="small" data-gscenes-sum>{list.length.toLocaleString("en-US")} ฉาก จาก{precise ? "การหาแบบละเอียด" : " keyframe ในตัวหนัง"}</span>
        <InfoTip title="จุดเปลี่ยนฉาก" tip={SCENE_TIP} />
        {busy ? <><span className="small" data-gscenes-busy>กำลังหา {ss.dur ? Math.round((ss.t / ss.dur) * 100) : 0}%</span><button type="button" className="btn btn-ghost btn-sm" onClick={stopScenes} data-gscenes-stop>หยุด</button></>
          : <button type="button" className="btn btn-ghost btn-sm" onClick={() => void findScenes(p.movie, p.table)} aria-disabled={!!ss.busy} title={ss.busy ? "กำลังหาของอีกเรื่องอยู่" : "ถอดภาพทั้งเรื่องเพื่อหาจุดเปลี่ยนฉากจริง ใช้เวลาหลายนาที หยุดได้"} data-gscenes-find>{precise ? "หาแบบละเอียดใหม่" : "หาแบบละเอียด"}</button>}
        {ss.err && <span className="small bad" data-gscenes-err>{ss.err}</span>}
      </div>
      <div className="ggrid" ref={box} style={{ gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))" }}>
        {list.map((n, i) => (
          <button key={n} type="button" className="gcell" onClick={() => p.onPick(n)} title="แตกเฟรมทั้งฉากนี้" data-gscene={n}>
            <span className="gimg" style={{ aspectRatio: String(p.aspect) }}>{img[n] ? <img src={img[n]} alt="" draggable={false} /> : <span className="gwait" />}</span>
            <span className="gcap"><b>ฉาก {i + 1}</b><span>{clock(p.fr.timeAt(n), false)}</span></span>
          </button>
        ))}
      </div>
    </div>
  );
}
