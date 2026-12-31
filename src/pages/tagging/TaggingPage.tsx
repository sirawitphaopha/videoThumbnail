/* หน้าติดแท็กฉาก เมนูย่อยของคลังหนังผู้ใหญ่ (BUGS ข้อ 1229 · แผน docs/PLAN-2026-12-26-ลงมือแท็กฉาก.md ขั้น 3 กับ 4)
   ดูทีละเรื่อง เลือกจากรายชื่อหรือส่งมาจากหน้าอื่น · ไฟล์หนังอ่านอย่างเดียว ไม่เปิดหนังผู้ใหญ่ขึ้นจอเอง (BUGS ข้อ 1148) */
import { useEffect, useState } from "react";
import "../../styles/watch.css";
import "../../styles/scene.css";
import "../../styles/tagging.css";
import type { TagReq } from "../../lib/encodeBus";
import { usePageActive } from "../../lib/pageActive";
import { SeatCtx } from "../../lib/watchJob";
import AnimWindow, { type AnimReq } from "../scene/anim/AnimWindow";
import { useAnimWarm } from "../scene/anim/warmAnim";
import FilmBoard, { type Start } from "./FilmBoard";
import PickFilm, { type PickSt } from "./PickFilm";
import type { OpenFilm } from "./useDock";
import { useHintFails } from "./useHintSay";

/** ชื่อไฟล์ไม่มีนามสกุล เท่ากับชื่อบนชั้น */
const stem = (path: string) => (path.split(/[\\/]/).pop() ?? path).replace(/\.[^.]+$/, "");

type PageProps = { req: TagReq | null; onConsumed: () => void; onShelf: () => void; onGallery: () => void };
export default function TaggingPage({ req, onConsumed, onShelf, onGallery }: PageProps) {
  const active = usePageActive(),
    [film, setFilm] = useState<OpenFilm | null>(null),
    /** หน้าอื่นสั่งให้เปิดจอเล่นที่เวลานี้ คำสั่งใหม่เป็นชิ้นใหม่ */
    [start, setStart] = useState<Start | null>(null),
    [anim, setAnim] = useState<AnimReq | null>(null),
    [st, setSt] = useState<PickSt>({ tab: "films", query: "", show: "all" });
  useHintFails();
  useAnimWarm(active && !!film);
  useEffect(() => {
    if (!active || !req) return;
    // oxlint-disable-next-line react/set-state-in-effect -- รับคำสั่งจากหน้าอื่นครั้งเดียว
    setFilm({ path: req.path, movie: req.movie, title: stem(req.path) });
    setStart(req.at === undefined ? null : { t: req.at });
    onConsumed();
  }, [active, req, onConsumed]);
  // เข้ามาจากเมนูซ้าย โฟกัสค้างที่ปุ่มเมนู กด Space แล้วไปกดเมนูซ้ำแทนที่จะเล่นหนัง
  useEffect(() => {
    if (active) (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("[data-nav]")?.blur();
  }, [active]);
  return film ? (
    <SeatCtx.Provider value="tagging">
      <FilmBoard
        key={film.path}
        film={film}
        start={start}
        onOther={() => setFilm(null)}
        onAnim={({ from, to, poster, tile }) => setAnim({ ...film, from, to, poster, tile, scene: "" })}
      />
      {anim && (
        <AnimWindow
          req={anim}
          onClose={() => setAnim(null)}
          onGallery={() => {
            setAnim(null);
            onGallery();
          }}
        />
      )}
    </SeatCtx.Provider>
  ) : (
    <PickFilm
      st={st}
      onSt={setSt}
      onPick={(f) => {
        setStart(null);
        setFilm(f);
      }}
      onShelf={onShelf}
    />
  );
}
