/* หน้าดูหนัง ตัวเล่นแบบคร่าว ๆ (BUGS ข้อ 170 ขั้น 3 · ROADMAP 28.8 28.25.1 28.27.2 28.28.5 · docs/PLAN-2026-11-29-เฟรม.md)
   ภาพจาก mpv (หน้าต่างลูกวางทับกล่อง data-vframe) · แถบปุ่ม เส้นเวลา โหมดเลือกช่วง · คลิกขวาบนภาพ ตั้งจุด แตกเฟรม บันทึก คัดลอก หัวใจ
   แตกเฟรม ไปหน้าเฟรม ถ้าเปิดโหมดเลือกช่วงและมีช่วงแล้วแตกเลย ไม่งั้นหน้าเฟรมถามช่วงเวลาอีกครั้ง */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { nudgeMpv } from "../../lib/mpvView";
import { brokenText } from "../../lib/status";
import { createPortal } from "react-dom";
import RangeDialog from "../framegrab/RangeDialog";
import { rangeAround, type Range } from "../framegrab/grabCalc";
import { api, grabApi, inApp, nextGrabJob, pickFile, playerApi, thumbUrl, type PlayerInfo } from "../../lib/api";
import { seekOf } from "../../lib/vidFrames";
import type { CoverImage } from "../poster/PosterPage";
import { usePageActive, usePageActiveRef } from "../../lib/pageActive";
import { useLibrary } from "../../lib/library";
import { useFullscreen } from "../../lib/fullscreen";
import { useHotkeys } from "../../lib/hotkeys";
import { hk } from "../../lib/keymap";
import { useToast } from "../../components/Toasts";
import { IcClose, IcFile, IbPlay, IcWatch } from "../../components/icons";
import { getWatch, setRangeMode, watchClose, watchOpen, watchRetry } from "../../lib/watchJob";
import type { GrabReq } from "../../lib/grabJob";
import { copyFrame, itemOf, saveFrames, setLike } from "../framegrab/grabActions";
import { PlayerBar } from "./PlayerBar";
import WatchMenu, { type WatchAct } from "./WatchMenu";
import { openSubFile, refreshTracks } from "./tracks";
import { useFrameSave } from "../../components/saveMenu";
import { askRename } from "../../lib/renameAsk";
import { watchStartView } from "./WatchStart";
import { useWatch } from "./useWatch";
import { scenesOf, sceneStep } from "../../lib/sceneJob";
import "../../styles/watch.css";
import { useChapters } from "./useChapters";
import { useSpeed } from "./speed";
import { firstMs } from "../../lib/watchJob";
import MiPop from "./MiPop";
import { getWatchPrefs } from "../../lib/watchPrefs";

/** อัตราส่วนภาพที่แสดง จาก DAR ของไฟล์ ไม่มีใช้กว้างหารสูง */
/** ของที่กางค้างอยู่ เมนูคลิกขวา ดรอปดาวน์ กล่อง ⓘ · มีอยู่ตอนกดเมาส์ลงบนภาพหนัง คลิกนั้นไม่หยุดหนัง (BUGS ข้อ 177.7) */
// นับเฉพาะของที่แสดงบนจอ ตัวอย่างเมนูในหน้าตั้งค่าใช้คลาส mm ฝังในหน้าตลอดแม้ซ่อน เดิมคลิกซ้ายบนภาพจึงไม่หยุดหนังเลย (BUGS ข้อ 285 พี่กันถาม "ทำไมเรากดคลิกซ้ายที่หนัง เเล้วมันไม่หยุดให้นะ")
const POPS = ".mm, .menu, [role=menu], [role=listbox], .infotip";
const aspectOf =(dar: string, w: number, h: number) => { const m = /^(\d+):(\d+)$/.exec(dar); const v = m ? Number(m[1]) / Number(m[2]) : 0; return v > 0.2 && v < 5 ? v : w / Math.max(1, h) || 16 / 9; };

/** เปิดหนังเรื่องนี้ในหน้าอื่นของโปรแกรม (BUGS ข้อ 177.8) · onInfo ส่งเลขเรื่องบนชั้นวางมาด้วยถ้ามี */
export type WatchGo = { /** ปิดหนังแล้ว เปิดมาจากชั้นวางกลับชั้นวาง (BUGS ข้อ 278) */ onClosed?: () => void; onCover: (movie: string, image: CoverImage) => void; onAv: (path: string) => void; onSubPage: (path: string) => void; onInfo: (path: string, id: string | null) => void };

export default function WatchPage({ onGrab, go }: { onGrab: (r: GrabReq) => void; go: WatchGo }) {
  const active = usePageActive(), activeRef = usePageActiveRef();
  const pg = useWatch(active);
  const { w, fr, frame, durMs } = pg;
  const { movies } = useLibrary();
  const toast = useToast();
  // ข้อบันทึกภาพตัวกลาง เลือกชนิดแล้วจำเป็นค่าตั้งก่อนบันทึก (components/saveMenu.tsx BUGS ข้อ 203.49)
  const fsave = useFrameSave();
  const [full, setFull] = useFullscreen();
  /** ช่องเสียบบนแถบชื่อโปรแกรม (TitleBar.tsx data-ttl-slot) */
  const [ttl, setTtl] = useState<HTMLElement | null>(null);
  useEffect(() => { setTtl(document.querySelector<HTMLElement>("[data-ttl-slot]")); }, []);
  // เต็มจอแล้วแถบล่างซ่อน เมาส์ถึงขอบล่างแถบขึ้นทับบนภาพ ภาพไม่ย่อ ออกจากแถบแล้วหายทันที แบบ MPC-HC (BUGS ข้อ 701)
  // เปิดเมนูหรือดรอปดาวน์ค้างอยู่แถบไม่ซ่อน (BUGS ข้อ 175.52 "ฟูลสกรีนบ้านเธอมีเเถบข้างล่าง มันควรหายไปไหม")
  const [barOn, setBarOn] = useState(false);
  const menuOpen = useRef(false);
  useEffect(() => {
    if (!full) { setBarOn(false); return; }
    const busy = () => !!document.querySelector("[data-watch] .wbar :is([role=listbox], [role=menu], .infotip)");
    const mv = (e: MouseEvent) => {
      // กดปุ่มเมาส์ค้างอยู่ คือกำลังลากเส้นเวลาหรือความดัง แถบอยู่จนปล่อย
      if (e.buttons) return;
      // เมนูคลิกขวาเปิดอยู่ กำลังเลือกในเมนู ข้อล่างสุดอยู่ชิดขอบจอ แถบไม่ขึ้น (BUGS ข้อ 701.2)
      // ดูจากค่าของหน้านี้เอง หน้าตั้งค่ามีเมนูตัวอย่างป้ายเดียวกัน เคยทำให้แถบไม่ขึ้นเลย (BUGS ข้อ 710)
      if (menuOpen.current) { setBarOn(false); return; }
      // แถบขึ้นตอนเมาส์ลึกเข้ามา 60 จุด หายตอนพ้นขอบบนของแถบจริง สองเส้นห่างกัน เมาส์ขยับช้า ๆ ตรงขอบแถบไม่กระพริบ (BUGS ข้อ 701.1)
      const h = document.querySelector<HTMLElement>("[data-watch] .wbar")?.offsetHeight ?? 0;
      setBarOn(e.clientY >= innerHeight - Math.max(60, h) || busy());
    };
    const out = (e: MouseEvent) => { if (!e.relatedTarget && !e.buttons && !busy()) setBarOn(false); };
    window.addEventListener("mousemove", mv);
    document.addEventListener("mouseout", out);
    return () => { window.removeEventListener("mousemove", mv); document.removeEventListener("mouseout", out); };
  }, [full]);
  // แถบขึ้นหรือหาย เจาะหรือปิดช่องในภาพของ mpv ก่อนจอวาด แถบกับภาพจึงเปลี่ยนพร้อมกัน
  useLayoutEffect(() => { nudgeMpv(); }, [full, barOn]);
  // ปิดหนังหรือออกจากหน้านี้ทั้งที่เต็มจออยู่ ออกจากเต็มจอด้วย ไม่งั้นเมนูซ้ายกับแถบชื่อหายไปทั้งโปรแกรม (BUGS ข้อ 702)
  const fullHere = useRef(false);
  useEffect(() => {
    if (full && active && w.movie) { fullHere.current = true; return; }
    if (full && fullHere.current) setFull(false);
    fullHere.current = false;
  }, [full, active, w.movie]); // eslint-disable-line react-hooks/exhaustive-deps
  /** n เฟรมที่เห็นตอนคลิกขวา งานในเมนูใช้เฟรมนี้ ไม่ใช่เฟรมที่หนังเล่นไปถึง (ผู้ช่วยตรวจทาน ข้อ 6) */
  const [menu, setMenu] = useState<{ x: number; y: number; n: number } | null>(null);
  menuOpen.current = !!menu;
  const [players, setPlayers] = useState<PlayerInfo[] | null>(null);
  // บทของหนังกับความเร็วการเล่นสำหรับเมนูคลิกขวา · รายละเอียดไฟล์แบบหน้าต่างซ้อน (BUGS ข้อ 177.8)
  const chs = useChapters(w.movie);
  const speed = useSpeed();
  const [infoPop, setInfoPop] = useState(false);
  const frameRef = useRef<HTMLDivElement | null>(null);
  /** ตอนกดเมาส์ลงบนภาพหนัง มีเมนูคลิกขวาหรือของที่กางค้างอยู่ไหม (BUGS ข้อ 177.7) */
  const popAtDown = useRef(false);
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

  // เลือกหนังในหน้านี้ (เปิดล่าสุด จากชั้นวาง ลากไฟล์มาวาง เลือกไฟล์) เล่นทันที ไม่ต้องกดเล่นซ้ำ (BUGS ข้อ 695)
  const open = (path: string, id: string | null) => { watchOpen(path, id ?? movies.find((m) => m.path.toLowerCase() === path.toLowerCase())?.id ?? null, 0, true); };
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
  /** แคชภาพเต็มของปุ่มส่งไปเป็นปก รอบเดียวต่อหน้า · เปลี่ยนเรื่องหรือออกจากหน้าล้างทิ้ง (AUDIT 2026-12-12 ข้อ 49) */
  const coverRun = useRef(`wc${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`);
  useEffect(() => { const run = coverRun.current; return () => { void grabApi.clean(run, null).catch(() => 0); }; }, [w.movie]);
  /** แตกเฟรม · scene แตกทั้งฉากที่เฟรมนี้อยู่ · มีช่วงในโหมดเลือกช่วงแตกเลย ไม่งั้นหน้าเฟรมถามช่วงเวลา (28.28.5) */
  // at เฟรมที่คลิกขวา หนังเล่นต่อระหว่างเปิดเมนู ช่วงต้องอยู่รอบเฟรมที่คลิก ไม่ใช่ตำแหน่งที่เล่นไปถึงแล้ว (BUGS ข้อ 175.47)
  const grab = (scene = false, at = frame) => {
    if (!w.movie) return;
    pg.pause();
    const r = getWatch().rangeMode ? getWatch().range : null;
    // ยังไม่มีช่วง ขึ้นหน้าต่างเลือกช่วงในหน้าดูหนังเลย หนังหยุดแล้ว กดแตกเฟรมในหน้าต่างค่อยไปหน้าเฟรม
    // (BUGS ข้อ 175.55 "กดแตกเฟรมหน้าดูหนัง ก็ให้มันขึ้น popup เเตกเฟรมตรงนี้เลย เเละหนังจะหยุดเอง" · เดิมไปหน้าเฟรมก่อนแล้วค่อยถาม)
    if (!scene && !r && fr && w.table) { setAsk(rangeAround(fr, pg.count, at === frame ? w.posMs : fr.timeAt(at))); return; }
    onGrab(scene ? { movie: w.movie, id: w.id, range: null, ask: true, scene: at } : { movie: w.movie, id: w.id, range: r, ask: !r, aroundMs: at === frame || !fr ? w.posMs : fr.timeAt(at) });
  };
  const [ask, setAsk] = useState<Range | null>(null);
  const act = (a: WatchAct, at = frame) => {
    if (!w.movie) return;
    const path = w.movie;
    // ข้อที่ไม่ใช้เลขเฟรม ใช้ได้ตั้งแต่เริ่มเล่น ไม่ต้องรอตารางเฟรม (BUGS ข้อ 682.2)
    if (a === "openOther") return void pick();
    if (a === "closeMovie") { watchClose(); go.onClosed?.(); return; }
    if (a === "subFile") return void openSubFile().then((err) => { if (err) toast({ kind: "bad", title: "เปิดไฟล์ซับไม่สำเร็จ", detail: err }); });
    if (a === "rename") return void askRename(path);
    if (a === "exitFull") return setFull(false);
    if (a === "infoPage") return go.onInfo(path, w.id);
    if (a === "infoPop") return setInfoPop(true);
    if (a === "av") return go.onAv(path);
    if (a === "subPage") return go.onSubPage(path);
    // เมนูเปิดก่อนตารางมา ไม่รู้เลขเฟรมที่คลิก (at ติดลบ) ให้คลิกขวาใหม่ ไม่ทำกับเฟรมผิด
    if (!gm || at < 0) { toast({ kind: "info", title: gm ? "คลิกขวาที่ภาพอีกครั้ง" : "ข้อนี้ยังไม่พร้อม ลองอีกครั้งในอีกสักครู่", key: "watch-wait-table", ms: 3000 }); return; }
    if (a === "markIn") pg.mark("a", at);
    else if (a === "markOut") pg.mark("b", at);
    else if (a === "grab") grab(false, at);
    else if (a === "grabScene") grab(true, at);
    else if (a === "save") void saveFrames(gm, [itemOf(gm.table, at)], toast);
    else if (a === "copy") void copyFrame(gm, itemOf(gm.table, at), toast);
    // ส่งไปเป็นปก ถอดภาพเต็ม PNG ของเฟรมนั้นแบบส่วนเลือกช่วง (RestPeek toCover) ไปหน้าใส่โปสเตอร์ทันที หน้านั้นรอภาพเอง (BUGS ข้อ 267)
    else if (a === "cover") {
      let file: string | null = null;
      // รอบเดียวต่อหน้า ล้างภาพของครั้งก่อนก่อนถอดใหม่ (AUDIT 2026-12-12 ข้อ 49 · เดิมสร้างโฟลเดอร์ใหม่ทุกครั้ง ค้างจนปิดโปรแกรม)
      const job = grabApi.clean(coverRun.current, null).catch(() => 0)
        .then(() => grabApi.full(gm.movie, coverRun.current, nextGrabJob(), seekOf(gm.table, at), at, 1, (m) => { if (m.dir && m.done) file = `${m.dir}${m.dir.includes("/") ? "/" : "\\"}${at}.png`; }))
        .then(() => { if (!file) throw new Error("ลองอีกครั้ง"); return file; });
      job.catch(() => {});
      go.onCover(gm.movie, job);
    }
    else if (a === "like") void setLike(w.id, [{ n: at, ms: gm.table.times[at] ?? 0 }], !pg.movieRec?.likes?.some((l) => l.n === at), toast);
  };
  const outside = (pl: PlayerInfo | null) => {
    if (!w.movie) return;
    pg.pause();
    (pl ? api.playMovieWith(w.movie, pl.path) : api.playMovie(w.movie)).catch((e) => toast({ kind: "bad", title: "เปิดโปรแกรมเล่นไม่ได้", detail: String(e) }));
  };
  // คลิกขวาไม่หยุดหนัง เลขเฟรมที่คลิกจำไว้ใน menu.n คำสั่งในเมนูทำกับเฟรมนั้น (BUGS ข้อ 175.47 "คลิกขวาเเล้วหนังหยุดทำไมมมม")
  const openMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!w.movie) return;
    setMenu({ x: e.clientX, y: e.clientY, n: gm ? frame : -1 });
    refreshTracks();
    if (!players) playerApi.list().then((l) => setPlayers(l.players)).catch(() => setPlayers([]));
  };

  const sceneJump = (d: 1 | -1) => { if (!w.table) return; const n = sceneStep(scenesOf(w.table).list, frame, d); if (n != null) pg.seekFrame(n); };
  useHotkeys([
    hk("watch.play", () => pg.toggle()), hk("watch.next", () => pg.step(1)), hk("watch.prev", () => pg.step(-1)),
    // ข้ามทีละกี่วินาทีตามค่าตั้งการเล่นวิดีโอ (BUGS ข้อ 256.1 เดิมตายตัว 10 วินาที)
    hk("watch.fwd", () => pg.seekMs(w.posMs + getWatchPrefs().seekSec * 1000)), hk("watch.back", () => pg.seekMs(w.posMs - getWatchPrefs().seekSec * 1000)),
    hk("watch.mark-in", () => pg.mark("a")), hk("watch.mark-out", () => pg.mark("b")),
    hk("watch.range", () => setRangeMode(!getWatch().rangeMode)), hk("watch.grab", () => grab()), hk("watch.full", () => setFull(!full)),
    hk("watch.scene-next", () => sceneJump(1)), hk("watch.scene-prev", () => sceneJump(-1)),
  ], activeRef);

  if (!w.movie) return watchStartView({ movies, onOpen: open, onPick: () => void pick() });
  const name = (w.movie.split(/[\\/]/).pop() ?? w.movie);
  const th = pg.movieRec ? pg.movieRec.thumb ?? pg.movieRec.linked?.[0]?.thumb ?? null : null;
  const imgSrc = w.still ? thumbUrl(w.still) : pg.simImg;
  const topBar = (
    <div className="wtop wtop-bar" data-wtopbar>
      <div className="fchip">
        {th ? <img className="fthumb" src={thumbUrl(th) ?? ""} alt="" /> : <div className="fnote"><IcWatch size={22} /></div>}
        <div style={{ minWidth: 0 }}>
          <div className="nm" title={w.movie}>{name.replace(/\.[^.]+$/, "")}<span className="ext">{name.match(/\.[^.]+$/)?.[0] ?? ""}</span></div>
          <div className="meta" data-wmeta>{w.table ? `${w.table.w} × ${w.table.h} ${w.table.fps ? `${w.table.fps.toFixed(3).replace(/\.?0+$/, "")} เฟรมต่อวินาที` : ""}` : w.load === "err" ? "ใช้ปุ่มทีละเฟรมกับเรื่องนี้ไม่ได้" : ""}</div>
        </div>
      </div>
      <span className="wspace" />
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => outside(null)} title="เปิดด้วยโปรแกรมเล่นที่ตั้งไว้ในหน้าตั้งค่าหัวข้อเปิดเล่นหนัง คลิกขวาบนภาพเลือกโปรแกรมอื่นได้" data-woutside><IbPlay size={15} />ดูในโปรแกรมข้างนอก</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void pick()} data-wopen><IcFile size={15} />เปิดไฟล์อื่น</button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => { watchClose(); go.onClosed?.(); }} title="ปิดหนังเรื่องนี้ กลับหน้าเลือกเรื่อง" data-wclose><IcClose size={15} />ปิดหนัง</button>
    </div>
  );
  return (
    <div className={"wp" + (full ? " wfull" : "") + (full && barOn ? " wbar-on" : "")} data-watch data-watchmovie={name}>
      {/* ชื่อหนังกับปุ่มดูข้างนอก เปิดไฟล์อื่น ปิดหนัง ขึ้นไปอยู่บนแถบชื่อโปรแกรม ไม่กินแถวของตัวเอง (BUGS ข้อ 175.79 "เอาทั้งหมด ไปอยู่บนบาร์") */}
      {active && ttl && !full && createPortal(topBar, ttl)}
      {/* คลิกซ้ายที่ภาพหนังหยุดหรือเล่นสลับกัน ปุ่มหรือของที่กดได้ในกรอบไม่นับ (BUGS ข้อ 175.50 "เอาเมาส์คลิกที่จอก็คือการหยุดเเละเล่น") */}
      {/* กดเมาส์ลงตอนเมนูคลิกขวาหรือของที่กางค้างอยู่ คลิกนั้นแค่ปิดเมนู หนังเล่นต่อ เมนูปิดตัวเองตอนกดลงก่อนตัวคลิกทำงาน จึงจำไว้ตั้งแต่ตอนกดลง
          (BUGS ข้อ 177.7 "ตั้งเงื่อนไขว่าคลิกซ้ายที่จอเเล้วหยุดจะต้องไม่มี popup คลิกขวา") */}
      <div className="wframe" ref={frameRef} data-vframe onContextMenu={openMenu}
        onMouseDownCapture={() => { popAtDown.current = !!menu || [...document.querySelectorAll(POPS)].some((el) => el.getClientRects().length > 0); }}
        onClick={(e) => { if (e.button !== 0 || !w.movie || popAtDown.current || (e.target as HTMLElement).closest("button, a, input, [role=menu], [role=listbox]")) return;
          // คลิกครั้งที่สองของดับเบิลคลิก คืนสถานะเล่นหยุดที่คลิกแรกสลับไป แล้วเข้าหรือออกเต็มจอ แบบ MPC-HC (BUGS ข้อ 696)
          if (e.detail > 2) return;
          pg.toggle();
          if (e.detail === 2) setFull(!full);
        }}>
        {/* MediaInfo ทับครึ่งขวาของภาพหนัง (BUGS ข้อ 177.13) */}
        {infoPop && w.movie && <MiPop path={w.movie} frame={frameRef.current} onClose={() => setInfoPop(false)} />}
        <div className="wbox" ref={pg.box} style={{ width: fit.w, height: fit.h }} data-wbox>
          {imgSrc && <img src={imgSrc} alt="" className="wstill" data-mpvstill={w.still ? "1" : undefined} />}
        </div>
        {/* เวลาของเฟรมอ่านอยู่เบื้องหลัง หนังเล่นไม่ต้องรอ ห้ามขึ้นข้อความเรื่องอ่านเฟรมในหน้านี้ทุกจุด (BUGS ข้อ 695.1 พี่กัน "ไม่เอาคำว่าอ่านเฟรมขึ้น") */}
        {w.load === "err" && !pg.movieRec?.error && <div className="wwait bad" data-werr>{w.err} <button type="button" className="btn btn-ghost btn-sm" onClick={watchRetry}>ลองใหม่</button></div>}
        {/* ไฟล์ที่ตัวอ่านโฟลเดอร์รู้แล้วว่าเสีย บอกทันที ไม่รอตัวเล่นลอง 10 วินาที (BUGS ข้อ 706) */}
        {pg.movieRec?.error && !w.playing ? <div className="wwait bad" data-wbroken>{brokenText(pg.movieRec)}</div>
          : w.mpvErr && <div className="wwait bad" data-wmpverr>เปิดหนังด้วย mpv ไม่ได้ {w.mpvErr}</div>}
      </div>
      {durMs > 0 && <PlayerBar pg={pg} full={full} onFull={() => setFull(!full)} onGrab={() => grab()} />}
      {ask && w.movie && w.table && fr && <RangeDialog movie={w.movie} table={w.table} fr={fr} init={ask} cut={false}
        onGo={(x) => { setAsk(null); onGrab({ movie: w.movie!, id: w.id, range: x, ask: false }); }} onClose={() => setAsk(null)} />}
      {menu && <WatchMenu x={menu.x} y={menu.y} title={name} id={w.id} onShelf={!!pg.movieRec} liked={!!pg.movieRec?.likes?.some((l) => l.n === menu.n)} ready={pg.ready || !inApp} players={players} full={full} tracks={w.tracks} bounds={frameRef.current?.getBoundingClientRect() ?? null}
        chapters={w.table ? chs.map((c) => ({ ms: firstMs(w.table!, c.start - w.table!.start), title: c.title })) : []} saveFi={fsave.fi} onSaveAs={(f, q) => { const at = menu.n; if (gm && at >= 0) void fsave.prepare(gm.movie, gm.id, f, q).then(() => saveFrames(gm, [itemOf(gm.table, at)], toast, undefined, f)); }}
        posMs={w.posMs} playing={w.playing} speed={speed} onChapter={(ms) => pg.seekMs(ms)} onAct={(a) => act(a, menu.n)} onPlayer={outside} onClose={() => setMenu(null)} />}
      {/* รายละเอียดไฟล์เปิดซ้อนบนหน้าดูหนัง หนังหยุดระหว่างอ่าน (BUGS ข้อ 177.8 พี่กัน "ให้อ่านเลย เเต่จะขัดหนังหน่อย") */}
    </div>
  );
}
