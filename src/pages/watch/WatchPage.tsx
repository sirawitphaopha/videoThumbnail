/* หน้าดูหนัง ตัวเล่นแบบคร่าว ๆ (BUGS ข้อ 170 ขั้น 3 · ROADMAP 28.8 28.25.1 28.27.2 28.28.5 · docs/PLAN-2026-11-29-เฟรม.md)
   ภาพจาก mpv (หน้าต่างลูกวางทับกล่อง data-vframe) · แถบปุ่ม เส้นเวลา โหมดเลือกช่วง · คลิกขวาบนภาพ ตั้งจุด แตกเฟรม บันทึก คัดลอก หัวใจ
   แตกเฟรม ไปหน้าเฟรม ถ้าเปิดโหมดเลือกช่วงและมีช่วงแล้วแตกเลย ไม่งั้นหน้าเฟรมถามช่วงเวลาอีกครั้ง */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { api, inApp, pickFile, playerApi, thumbUrl, type PlayerInfo } from "../../lib/api";
import { usePageActive, usePageActiveRef } from "../../lib/pageActive";
import { useLibrary } from "../../lib/library";
import { useFullscreen } from "../../lib/fullscreen";
import { useHotkeys } from "../../lib/hotkeys";
import { hk } from "../../lib/keymap";
import { useToast } from "../../components/Toasts";
import { IcFile, IbPlay, IcWatch } from "../../components/icons";
import { getWatch, setRangeMode, watchClose, watchOpen, watchRetry } from "../../lib/watchJob";
import type { GrabReq } from "../../lib/grabJob";
import { copyFrame, itemOf, saveFrames, setLike } from "../framegrab/grabActions";
import { PlayerBar } from "./PlayerBar";
import WatchMenu, { type WatchAct } from "./WatchMenu";
import { askRename } from "../../lib/renameAsk";
import { watchStartView } from "./WatchStart";
import { useWatch } from "./useWatch";
import { scenesOf, sceneStep } from "../../lib/sceneJob";
import "../../styles/watch.css";

/** อัตราส่วนภาพที่แสดง จาก DAR ของไฟล์ ไม่มีใช้กว้างหารสูง */
const aspectOf = (dar: string, w: number, h: number) => { const m = /^(\d+):(\d+)$/.exec(dar); const v = m ? Number(m[1]) / Number(m[2]) : 0; return v > 0.2 && v < 5 ? v : w / Math.max(1, h) || 16 / 9; };

export default function WatchPage({ onGrab }: { onGrab: (r: GrabReq) => void }) {
  const active = usePageActive(), activeRef = usePageActiveRef();
  const pg = useWatch(active);
  const { w, fr, frame, durMs } = pg;
  const { movies } = useLibrary();
  const toast = useToast();
  const [full, setFull] = useFullscreen();
  /** n เฟรมที่เห็นตอนคลิกขวา งานในเมนูใช้เฟรมนี้ ไม่ใช่เฟรมที่หนังเล่นไปถึง (ผู้ช่วยตรวจทาน ข้อ 6) */
  const [menu, setMenu] = useState<{ x: number; y: number; n: number } | null>(null);
  const [players, setPlayers] = useState<PlayerInfo[] | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [fit, setFit] = useState({ w: 0, h: 0 });

  // กล่องภาพพอดีกรอบตามอัตราส่วนของหนัง
  const aspect = w.table ? aspectOf(w.table.dar, w.table.w, w.table.h) : 16 / 9;
  useLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); const bw = Math.min(r.width, r.height * aspect); setFit({ w: Math.floor(bw), h: Math.floor(bw / aspect) }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect, !!w.movie]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (path: string, id: string | null) => { watchOpen(path, id ?? movies.find((m) => m.path.toLowerCase() === path.toLowerCase())?.id ?? null); };
  const pick = async () => { const p = await pickFile("movie"); if (p) open(p, null); };
  // ลากไฟล์จาก Explorer มาวาง เฉพาะตอนหน้านี้เปิดอยู่
  const openRef = useRef(open); openRef.current = open;
  useEffect(() => {
    if (!inApp) return;
    let off: (() => void) | undefined, live = true;
    import("@tauri-apps/api/webview").then(({ getCurrentWebview }) => getCurrentWebview().onDragDropEvent((e) => {
      if (!activeRef.current) return;
      if (e.payload.type === "drop" && e.payload.paths[0]) openRef.current(e.payload.paths[0], null);
    })).then((u) => { if (live) off = u; else u(); });
    return () => { live = false; off?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const gm = w.movie && w.table ? { movie: w.movie, id: w.id, table: w.table } : null;
  /** แตกเฟรม · scene แตกทั้งฉากที่เฟรมนี้อยู่ · มีช่วงในโหมดเลือกช่วงแตกเลย ไม่งั้นหน้าเฟรมถามช่วงเวลา (28.28.5) */
  const grab = (scene = false) => {
    if (!w.movie) return;
    pg.pause();
    const r = getWatch().rangeMode ? getWatch().range : null;
    onGrab(scene ? { movie: w.movie, id: w.id, range: null, ask: true, scene: frame } : { movie: w.movie, id: w.id, range: r, ask: !r, aroundMs: w.posMs });
  };
  const act = (a: WatchAct, at = frame) => {
    if (!gm) return;
    if (a === "markIn") pg.mark("a", at);
    else if (a === "markOut") pg.mark("b", at);
    else if (a === "grab") grab();
    else if (a === "grabScene") grab(true);
    else if (a === "save") void saveFrames(gm, [itemOf(gm.table, at)], toast);
    else if (a === "copy") void copyFrame(gm, itemOf(gm.table, at), toast);
    else if (a === "rename") askRename(gm.movie);
    else if (a === "like") void setLike(w.id, [{ n: at, ms: gm.table.times[at] ?? 0 }], !pg.movieRec?.likes?.some((l) => l.n === at), toast);
  };
  const outside = (pl: PlayerInfo | null) => {
    if (!w.movie) return;
    pg.pause();
    (pl ? api.playMovieWith(w.movie, pl.path) : api.playMovie(w.movie)).catch((e) => toast({ kind: "bad", title: "เปิดโปรแกรมเล่นไม่ได้", detail: String(e) }));
  };
  const openMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!gm) return;
    pg.pause();
    setMenu({ x: e.clientX, y: e.clientY, n: frame });
    if (!players) playerApi.list().then((l) => setPlayers(l.players)).catch(() => setPlayers([]));
  };

  const sceneJump = (d: 1 | -1) => { if (!w.table) return; const n = sceneStep(scenesOf(w.table).list, frame, d); if (n != null) pg.seekFrame(n); };
  useHotkeys([
    hk("watch.play", () => pg.toggle()), hk("watch.next", () => pg.step(1)), hk("watch.prev", () => pg.step(-1)),
    hk("watch.fwd", () => pg.seekMs(w.posMs + 10_000)), hk("watch.back", () => pg.seekMs(w.posMs - 10_000)),
    hk("watch.mark-in", () => pg.mark("a")), hk("watch.mark-out", () => pg.mark("b")),
    hk("watch.range", () => setRangeMode(!getWatch().rangeMode)), hk("watch.grab", () => grab()), hk("watch.full", () => setFull(!full)),
    hk("watch.scene-next", () => sceneJump(1)), hk("watch.scene-prev", () => sceneJump(-1)),
  ], activeRef);

  if (!w.movie) return watchStartView({ movies, onOpen: open, onPick: () => void pick() });
  const name = (w.movie.split(/[\\/]/).pop() ?? w.movie);
  const th = pg.movieRec ? pg.movieRec.thumb ?? pg.movieRec.linked?.[0]?.thumb ?? null : null;
  const imgSrc = w.still ? thumbUrl(w.still) : pg.simImg;
  return (
    <div className={"wp" + (full ? " wfull" : "")} data-watch data-watchmovie={name}>
      <div className="wtop">
        <div className="fchip">
          {th ? <img className="fthumb" src={thumbUrl(th) ?? ""} alt="" /> : <div className="fnote"><IcWatch size={22} /></div>}
          <div style={{ minWidth: 0 }}>
            <div className="nm" title={w.movie}>{name.replace(/\.[^.]+$/, "")}<span className="ext">{name.match(/\.[^.]+$/)?.[0] ?? ""}</span></div>
            <div className="meta" data-wmeta>{w.table ? `${w.table.w} × ${w.table.h} ${w.table.fps ? `${w.table.fps.toFixed(3).replace(/\.?0+$/, "")} เฟรมต่อวินาที` : ""}` : w.load === "err" ? "อ่านเวลาของเฟรมไม่ได้" : "กำลังอ่านเวลาของทุกเฟรม…"}</div>
          </div>
        </div>
        <span className="wspace" />
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => outside(null)} title="เปิดด้วยโปรแกรมเล่นที่ตั้งไว้ในหน้าตั้งค่าหัวข้อเปิดเล่นหนัง คลิกขวาบนภาพเลือกโปรแกรมอื่นได้" data-woutside><IbPlay size={15} />ดูในโปรแกรมข้างนอก</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void pick()} data-wopen><IcFile size={15} />เปิดไฟล์อื่น</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={watchClose} title="ปิดหนังเรื่องนี้ กลับหน้าเลือกเรื่อง" data-wclose>ปิดหนัง</button>
      </div>
      <div className="wframe" ref={frameRef} data-vframe onContextMenu={openMenu}>
        <div className="wbox" ref={pg.box} style={{ width: fit.w, height: fit.h }} data-wbox>
          {imgSrc && <img src={imgSrc} alt="" className="wstill" data-mpvstill={w.still ? "1" : undefined} />}
        </div>
        {w.load === "busy" && <div className="wwait" data-wwait>กำลังอ่านเวลาของทุกเฟรม {w.dur ? `${Math.round((w.readTo / w.dur) * 100)}%` : ""}</div>}
        {w.load === "err" && <div className="wwait bad" data-werr>{w.err} <button type="button" className="btn btn-ghost btn-sm" onClick={watchRetry}>ลองใหม่</button></div>}
        {w.mpvErr && <div className="wwait bad" data-wmpverr>เปิดหนังด้วย mpv ไม่ได้ {w.mpvErr}</div>}
      </div>
      {fr && durMs > 0 && <PlayerBar pg={pg} full={full} onFull={() => setFull(!full)} onGrab={() => grab()} />}
      {menu && <WatchMenu x={menu.x} y={menu.y} title={name} id={w.id} onShelf={!!pg.movieRec} liked={!!pg.movieRec?.likes?.some((l) => l.n === menu.n)} ready={pg.ready || !inApp} players={players} onAct={(a) => act(a, menu.n)} onPlayer={outside} onClose={() => setMenu(null)} />}
    </div>
  );
}
