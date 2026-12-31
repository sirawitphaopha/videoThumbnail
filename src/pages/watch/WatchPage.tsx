/* หน้าดูหนัง (BUGS ข้อ 170 ขั้น 3 · ROADMAP 28.8 28.25.1 28.27.2 28.28.5 · docs/PLAN-2026-11-29-เฟรม.md) ตัวประกอบวางส่วนต่าง ๆ
   ภาพจาก mpv อยู่ WatchFrame.tsx · เส้นเวลากับแถวปุ่ม PlayerBar.tsx · เมนูคลิกขวา WatchMenu.tsx งานของเมนู useWatchActs.ts
   จำฉากที่ชอบ useSceneKeep.ts (BUGS ข้อ 1112) · ข้ามเพลงเปิดเพลงปิด useSongs.ts (BUGS ข้อ 1185) */
import { useState } from "react";
import { useFrameSave } from "../../components/saveMenu";
import { inApp, playerApi, type PlayerInfo } from "../../lib/api";
import { useFullscreen } from "../../lib/fullscreen";
import type { GrabReq } from "../../lib/grabJob";
import { useHotkeys } from "../../lib/hotkeys";
import { hk } from "../../lib/keymap";
import { useLibrary } from "../../lib/library";
import { usePageActive, usePageActiveRef } from "../../lib/pageActive";
import { useSavedScenes } from "../../lib/savedScenes";
import { firstMs, getWatch, setRangeMode } from "../../lib/watchJob";
import { itemOf, saveFrames } from "../framegrab/grabActions";
import RangeDialog from "../framegrab/RangeDialog";
import "../../styles/watch.css";
import "../../styles/watch/scene.css";
import "../../styles/watch/poses.css";
import "../../styles/tagging/pins.css";
import "../../styles/scene/words.css";
import "../../styles/watch/quick.css";
import "../../styles/watch/song.css";
import MiPop from "./MiPop";
import { PlayerBar } from "./PlayerBar";
import { grabRange, grabWhy, keepWhy, type Side } from "./sceneMarkCalc";
import SongBar from "./SongBar";
import { songRows } from "./songCalc";
import { useNextFile } from "./nextFile";
import { setSpeed, stepSpeed, useSpeed } from "./speed";
import { refreshTracks } from "./tracks";
import { useChapters } from "./useChapters";
import { useSceneJump } from "./useFilmSpots";
import { useSceneKeep } from "./useSceneKeep";
import { useSongs } from "./useSongs";
import { useWatch } from "./useWatch";
import { useWatchActs, type WatchGo } from "./useWatchActs";
import { useWatchOpen } from "./useWatchOpen";
import { useFrameFit, useFullBar } from "./useWatchStage";
import WatchFrame from "./WatchFrame";
import WatchMenu from "./WatchMenu";
import { watchStartView } from "./WatchStart";
import WatchTop from "./WatchTop";

export type { WatchGo } from "./useWatchActs";

export default function WatchPage({ onGrab, go }: { onGrab: (r: GrabReq) => void; go: WatchGo }) {
  const active = usePageActive(),
    activeRef = usePageActiveRef();
  const pg = useWatch(active);
  const { w, fr, frame, durMs, movieRec } = pg;
  const { movies } = useLibrary();
  // ข้อบันทึกภาพตัวกลาง เลือกชนิดแล้วจำเป็นค่าตั้งก่อนบันทึก (components/saveMenu.tsx BUGS ข้อ 203.49)
  const fsave = useFrameSave();
  const [full, setFull] = useFullscreen();
  /** n เฟรมที่เห็นตอนคลิกขวา งานในเมนูใช้เฟรมนี้ ไม่ใช่เฟรมที่หนังเล่นไปถึง (ผู้ช่วยตรวจทาน ข้อ 6) */
  const [menu, setMenu] = useState<{ x: number; y: number; n: number } | null>(null);
  const [players, setPlayers] = useState<PlayerInfo[] | null>(null);
  // บทของหนังกับความเร็วการเล่นสำหรับเมนูคลิกขวา · รายละเอียดไฟล์แบบหน้าต่างซ้อน (BUGS ข้อ 177.8)
  const chs = useChapters(w.movie);
  const speed = useSpeed();
  const [infoPop, setInfoPop] = useState(false);
  const stage = useFrameFit(w.table);
  const { open, pick } = useWatchOpen(movies);
  const next = useNextFile(w.movie),
    toNext = () => {
      if (next) open(next.path, null);
    };
  const saved = useSavedScenes(w.movie ? { movie: movieRec?.id, path: w.movie } : null);
  const scene = useSceneKeep(movieRec?.id ?? null);
  const barOn = useFullBar(full, { menuOpen: !!menu, telling: !!scene.note }, active && !!w.movie, () =>
    setFull(false),
  );
  const { jump, saved: savedCount } = useSceneJump(pg, saved.items, scene);
  const songs = useSongs(pg, active, scene.say);
  /** ครบทั้งเริ่มและจบ เก็บเป็นฉากให้เลย ไม่ต้องกดอะไรอีก (BUGS ข้อ 1471) */
  const mark = (side: Side, n?: number) => {
    const half = !!getWatch().edge;
    pg.mark(side, n);
    if (half && getWatch().range) scene.keep();
  };
  const { gm, ask, setAsk, grab, act, outside, close } = useWatchActs({
    pg,
    mark,
    go,
    onGrab,
    scene,
    songs,
    pick,
    leaveFull: () => setFull(false),
    showInfo: () => setInfoPop(true),
  });

  // คลิกขวาไม่หยุดหนัง เลขเฟรมที่คลิกจำไว้ใน menu.n คำสั่งในเมนูทำกับเฟรมนั้น (BUGS ข้อ 175.47 "คลิกขวาเเล้วหนังหยุดทำไมมมม")
  const openMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!w.movie) return;
    setMenu({ x: e.clientX, y: e.clientY, n: gm ? frame : -1 });
    refreshTracks();
    if (!players)
      playerApi
        .list()
        .then((l) => setPlayers(l.players))
        .catch(() => setPlayers([]));
  };

  useHotkeys(
    [
      hk("watch.play", () => pg.toggle()),
      hk("watch.next", () => pg.step(1)),
      hk("watch.prev", () => pg.step(-1)),
      // ข้ามทีละกี่วินาทีตามค่าตั้งการเล่นวิดีโอ (BUGS ข้อ 256.1 เดิมตายตัว 10 วินาที)
      hk("watch.fwd", () => pg.skip(1)),
      hk("watch.back", () => pg.skip(-1)),
      hk("watch.key-next", () => pg.toKey(1)),
      hk("watch.key-prev", () => pg.toKey(-1)),
      hk("watch.faster", () => setSpeed(stepSpeed(speed, 1))),
      hk("watch.slower", () => setSpeed(stepSpeed(speed, -1))),
      hk("watch.speed-reset", () => setSpeed(1)),
      hk("watch.next-file", toNext),
      // กดค้างไว้นับครั้งเดียว ไม่งั้นรอบซ้ำตั้งจุดของฉากถัดไปต่อทันที
      hk("watch.mark-in", (e) => !e.repeat && mark("a")),
      hk("watch.mark-out", (e) => !e.repeat && mark("b")),
      // กดค้างไว้นับครั้งเดียว ไม่งั้นรอบซ้ำขึ้นว่ายังไม่ได้ตั้งจุด ทับแถบที่มีปุ่มเลิกทำ
      hk("watch.scene-keep", (e) => {
        if (!e.repeat) scene.keep();
      }),
      hk("watch.range", () => setRangeMode(!getWatch().rangeMode)),
      hk("watch.grab", () => grab()),
      hk("watch.full", () => setFull(!full)),
      hk("watch.scene-next", () => jump(1)),
      hk("watch.scene-prev", () => jump(-1)),
    ],
    activeRef,
  );

  if (!w.movie) return watchStartView({ movies, onOpen: open, onPick: pick });
  const movie = w.movie,
    table = w.table,
    name = movie.split(/[\\/]/).pop() ?? movie;
  return (
    <div className={"wp" + (full ? " wfull" : "") + (barOn ? " wbar-on" : "")} data-watch data-watchmovie={name}>
      {active && !full && (
        <WatchTop w={w} name={name} movie={movieRec} onOutside={() => outside(null)} onPick={pick} onClose={close} />
      )}
      <WatchFrame
        pg={pg}
        frame={stage.frame}
        bind={stage.bind}
        fit={stage.fit}
        menuOpen={!!menu}
        onMenu={openMenu}
        onFull={() => setFull(!full)}
      >
        {/* MediaInfo ทับครึ่งขวาของภาพหนัง หนังเล่นต่อระหว่างอ่าน (BUGS ข้อ 177.13) */}
        {infoPop && <MiPop path={movie} frame={stage.frame.current} onClose={() => setInfoPop(false)} />}
      </WatchFrame>
      <div className="wsc-notes">
        <SongBar desk={songs} />
      </div>
      {durMs > 0 && (
        <PlayerBar
          pg={pg}
          scenes={saved.items}
          savedCount={savedCount}
          onJump={jump}
          onMark={mark}
          full={full}
          onFull={() => setFull(!full)}
          onGrab={() => grab()}
          scene={scene}
          next={next}
          onNext={toNext}
        />
      )}
      {ask && table && fr && (
        <RangeDialog
          movie={movie}
          table={table}
          fr={fr}
          init={ask}
          cut={false}
          onGo={(range) => {
            setAsk(null);
            onGrab({ movie, id: w.id, range, ask: false });
          }}
          onClose={() => setAsk(null)}
        />
      )}
      {menu && (
        <WatchMenu
          x={menu.x}
          y={menu.y}
          title={name}
          id={w.id}
          onShelf={!!movieRec}
          liked={!!movieRec?.likes?.some((l) => l.n === menu.n)}
          ready={pg.ready || !inApp}
          players={players}
          full={full}
          tracks={w.tracks}
          bounds={stage.frame.current?.getBoundingClientRect() ?? null}
          chapters={table ? chs.map((c) => ({ ms: firstMs(table, c.start - table.start), title: c.title })) : []}
          scene={{
            list: saved,
            startMs: firstMs(table, 0),
            marked: !!(w.range || w.edge || w.picked),
            keepWhy: keepWhy(w, frame),
            grabWhy: grabWhy(fr, grabRange(fr, w)),
          }}
          songs={songRows(songs.songs, songs.lines, !!table)}
          saveFi={fsave.fi}
          onSaveAs={(f, q) => {
            const at = menu.n;
            if (gm && at >= 0)
              void fsave
                .prepare(gm.movie, gm.id, f, q)
                .then(() => saveFrames(gm, [itemOf(gm.table, at)], scene.tell, undefined, f));
          }}
          posMs={w.posMs}
          playing={w.playing}
          speed={speed}
          onChapter={(ms) => pg.seekMs(ms)}
          onAct={(a) => act(a, menu.n)}
          onPlayer={outside}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
