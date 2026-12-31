/* แถบใต้ภาพของหน้าดูหนัง (BUGS ข้อ 170 ขั้น 3 · 1112) เส้นเวลากับแถวปุ่ม กลุ่มปุ่มอยู่ BarParts.tsx
   โหมดเลือกช่วงอยู่ข้างเส้นเวลา (ROADMAP 28.28.5) เปิดแล้วกดเส้นเวลาได้ช่วงย้อน 1 วินาที ไปข้างหน้า 4 วินาที
   จุดเริ่มกับจุดจบของฉากตั้งได้โดยไม่ต้องเปิดโหมด ฉากที่จำไว้เป็นแถบบาง ๆ เหนือเส้น (SceneLane.tsx) */
import { useCallback, useLayoutEffect, useRef } from "react";
import type { SavedScene } from "../../lib/api";
import { scenesOf, snapTo, useSceneSt } from "../../lib/sceneJob";
import { Framerate } from "../../lib/vidFrames";
import { fileSec, firstMs, setRange } from "../../lib/watchJob";
import { useWatchPrefs } from "../../lib/watchPrefs";
import { PlayGroup, RangeGroup, RangeInfo, SceneGroup, SoundGroup } from "./BarParts";
import { SceneEdge, SceneLane } from "./SceneLane";
import type { NextFilm } from "./nextFile";
import FilmPoses from "./PoseLane";
import SceneNoteBar from "./SceneNoteBar";
import Timeline from "./Timeline";
import { pickMs } from "./useFilmSpots";
import { useChapters } from "./useChapters";
import QuickTags from "./QuickTags";
import type { SceneKeep } from "./useSceneKeep";
import type { Side } from "./sceneMarkCalc";
import type { WatchCtx } from "./useWatch";

/** อัตราเฟรมโดยประมาณระหว่างรอตารางเฟรม ใช้แปลงตำแหน่งบนเส้นเวลาเท่านั้น ไม่ขึ้นจอ */
const ROUGH_FPS = 25;
const NO_SCENES: SavedScene[] = [];

export function PlayerBar({
  pg,
  scenes,
  savedCount,
  onJump,
  onMark,
  full,
  onFull,
  onGrab,
  scene,
  next,
  onNext,
}: {
  pg: WatchCtx;
  /** ฉากที่จำไว้ของเรื่องนี้ ยังไม่ได้คำตอบเป็น null */
  scenes: SavedScene[] | null;
  /** เก็บไว้กี่ช่วง · onJump ไปช่วงถัดไปหรือก่อนหน้า */
  savedCount: number;
  onJump: (d: 1 | -1) => void;
  onMark: (side: Side) => void;
  full: boolean;
  onFull: () => void;
  onGrab: () => void;
  scene: SceneKeep;
  next: NextFilm | null | undefined;
  onNext: () => void;
}) {
  const { w, durMs, seekMs } = pg;
  // hook ต้องเรียกก่อนบรรทัดออกก่อน (ผู้ช่วยตรวจทาน ข้อ 16)
  void useSceneSt().ver;
  const chs = useChapters(w.movie),
    { sceneMarks } = useWatchPrefs();
  // แถบฉากวาดใหม่เฉพาะตอนรายการเปลี่ยน จึงรับตัวไปเวลาที่ไม่เปลี่ยนทุกครั้งที่หนังเดิน
  const goNow = (from: number, to?: number) => {
    pickMs(pg.fr, from, to);
    seekMs(from);
  };
  const seekNow = useRef(goNow);
  useLayoutEffect(() => {
    seekNow.current = goNow;
  });
  const goTo = useCallback((from: number, to?: number) => seekNow.current(from, to), []);
  const t = w.table;
  // ตารางเฟรมยังไม่มา ใช้อัตราเฟรมโดยประมาณให้เส้นเวลาเลื่อนได้ก่อน ปุ่มที่ต้องใช้เลขเฟรมจริงรอตาราง (BUGS ข้อ 682.2)
  const count = t ? pg.count : Math.max(1, Math.round((durMs / 1000) * ROUGH_FPS));
  const fr = pg.fr ?? Framerate.fps(ROUGH_FPS, count);
  if (!fr || !w.movie) return null;
  const noTable = t ? undefined : w.load === "err" ? "ใช้ปุ่มนี้กับเรื่องนี้ไม่ได้" : "ยังไม่พร้อม รอสักครู่";
  // เวลาบทจาก ffprobe เป็นเวลาจริงในไฟล์ แปลงเป็นเวลานับจากเฟรมแรกของเส้นเวลา (BUGS ข้อ 177.3)
  const chapters = chs.map((c) => ({ ms: firstMs(t, t ? c.start - t.start : c.start), title: c.title }));
  // จุดเปลี่ยนฉาก keyframe ในหนังก่อน แบบละเอียดถ้าหาไว้แล้ว (ROADMAP 28.25.3 28.25.4) · ส่งทุกจุด เส้นเวลาเว้นขีดที่ชิดกันเอง
  // (BUGS ข้อ 175.100 "ทำไมหนังเราไม่มีเเถบคีย์เฟรมแบบนี้" เดิมเกิน 1,500 จุดไม่วาดเลย หนังยาวสองชั่วโมงไม่มีขีด)
  const cuts = t ? scenesOf(t) : { list: [], precise: false };
  return (
    <div className={"wbar" + (sceneMarks ? " wsc-on" : "")} data-wbar data-overmpv={full ? "" : undefined}>
      <Timeline
        movie={w.movie}
        fr={fr}
        count={count}
        durMs={durMs}
        loadBar
        posMs={w.posMs}
        toFile={(ms) => fileSec(t, ms)}
        keys={t?.keys ?? []}
        rough={!t}
        ticks={cuts.list}
        chapters={chapters}
        likes={pg.movieRec?.likes?.map((l) => l.n)}
        snap={(n) => snapTo(cuts.list, n, Math.round(fr.value / 2))}
        range={w.range}
        rangeMode={w.rangeMode && !!t}
        anyLength={!w.rangeMode}
        onSeek={seekMs}
        onRange={setRange}
        label="ตำแหน่งในหนัง"
        // กรอบภาพตัวอย่างกว้างเท่าภาพจริง เดิมใช้ 16:9 หนังจอกว้างโดนย่อมีขอบดำ (BUGS ข้อ 175.70)
        aspect={t?.w && t.h ? t.w / t.h : undefined}
      >
        {sceneMarks && <SceneLane scenes={scenes ?? NO_SCENES} startMs={firstMs(t, 0)} durMs={durMs} onGo={goTo} />}
        {sceneMarks && (
          <FilmPoses key={w.movie} path={w.movie} movie={w.id} startMs={firstMs(t, 0)} durMs={durMs} onGo={goTo} />
        )}
        {w.edge && <SceneEdge edge={w.edge} fr={fr} posMs={w.posMs} durMs={durMs} />}
      </Timeline>
      <div className="wrow">
        <PlayGroup
          pg={pg}
          durMs={durMs}
          noTable={noTable}
          precise={cuts.precise}
          saved={savedCount}
          onJump={onJump}
          next={next}
          onNext={onNext}
        />
        <div className="wfill">
          {scene.note ? (
            <SceneNoteBar key={scene.note.key} note={scene.note} onClose={scene.hush} />
          ) : (
            <RangeInfo w={w} fr={fr} />
          )}
        </div>
        <SceneGroup w={w} noTable={noTable} onMark={onMark} onDrop={pg.unmark} />
        <QuickTags key={`q ${w.movie}`} pg={pg} scenes={scenes} scene={scene} noTable={noTable} />
        <RangeGroup w={w} fr={fr} noTable={noTable} onGrab={onGrab} />
        <SoundGroup volume={w.volume} full={full} onFull={onFull} />
      </div>
    </div>
  );
}
