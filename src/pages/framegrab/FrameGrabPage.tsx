/* หน้าเฟรม แตกภาพหนังทีละเฟรม ดูเป็นตาราง ขยายดูทีละเฟรม บันทึก กดหัวใจ (BUGS ข้อ 170 ขั้น 4 ถึง 7 · ROADMAP ข้อ 28 · docs/PLAN-2026-11-29-เฟรม.md)
   ตัวประกอบ · ชุดค่า useGrab (คำขอ ตาราง ภาพเล็ก) useFullCache (ภาพเต็ม ±1 วินาที) useGrabActs (บันทึก คัดลอก หัวใจ) useGrabSubs (ซับของภาพขยาย)
   ส่วนของหน้า GrabTop FrameGrid FrameViewer LikesTab ScenesTab RangeDialog เมนู GrabParts */
import RecentGrid from "../../components/RecentGrid";
import type { CoverImage } from "../poster/PosterPage";
import { useEffect, useRef, useState } from "react";
import { inApp, pickFile, thumbUrl } from "../../lib/api";
import { usePageActive, usePageActiveRef } from "../../lib/pageActive";
import { useLibrary } from "../../lib/library";
import { useHotkeys } from "../../lib/hotkeys";
import { hk } from "../../lib/keymap";
import { getGrab, setGrab } from "../../lib/grabJob";
import { IcFile, IcFrames } from "../../components/icons";
import { dropClick } from "../../components/ui";
import FrameGrid from "./FrameGrid";
import FrameViewer from "./FrameViewer";
import LikesTab from "./LikesTab";
import ScenesTab from "./ScenesTab";
import RangeDialog from "./RangeDialog";
import { RangeSkel } from "./RangeSkel";
import { FrameMenu, GrabTop, MultiMenu, NoRange, type GrabBack } from "./GrabParts";
import { aspectOf, checkSpace, extract, useGrab } from "./useGrab";
import { useSettings } from "../../lib/settings";
import { spaceWhy } from "./grabCalc";
import { useFullCache } from "./useFullCache";
import { useGrabActs } from "./useGrabActs";
import { useSubLayer, useSubOpts } from "./useGrabSubs";
import { sceneRange } from "./grabCalc";
import { scenesOf } from "../../lib/sceneJob";
import "../../styles/framegrab.css";

export default function FrameGrabPage(p: {
  onWatch: (movie: string, id: string | null, ms: number) => void;
  onCover: (movie: string, image: CoverImage) => void;
  onSettings: () => void;
  /** ปุ่มกลับหน้าที่ส่งหนังมา (BUGS ข้อ 888.1) */ back?: GrabBack;
  forCover?: boolean;
}) {
  const active = usePageActive(),
    activeRef = usePageActiveRef();
  const pg = useGrab();
  const { g, fr, count } = pg;
  const { movies } = useLibrary();
  const rec = g.id
    ? (movies.find((m) => m.id === g.id) ?? null)
    : g.movie
      ? (movies.find((m) => m.path.toLowerCase() === g.movie!.toLowerCase()) ?? null)
      : null;
  const cache = useFullCache(g.movie, g.table, fr, g.view, active);
  const subOpts = useSubOpts(g.movie, rec);
  const subOpt = subOpts.find((o) => o.id === g.subTrack) ?? null;
  const delay = subOpt && !subOpt.inMovie ? (rec?.pairs?.find((x) => x.path === subOpt.path)?.delay ?? 0) : 0;
  const [ovSize, setOvSize] = useState({ w: 0, h: 0 });
  const sub = useSubLayer(subOpt, g.movie, g.table, g.view, ovSize.w, ovSize.h, delay);
  const acts = useGrabActs(pg, rec, cache.files, subOpt, delay, { onWatch: p.onWatch, onCover: p.onCover });
  const [menu, setMenu] = useState<{
    kind: "grabFrame" | "likes" | "grabMulti";
    x: number;
    y: number;
    n: number;
  } | null>(null);
  const aspect = g.table ? aspectOf(g.table) : 16 / 9;
  // เปลี่ยนชื่อหนังจากที่ไหนก็ตาม (แผงขวาของชั้นวาง หน้าต่างชื่อซ้ำ) หน้านี้ตามชื่อใหม่ (BUGS ข้อ 170.5 ①)
  useEffect(() => {
    if (rec && g.movie && rec.path !== g.movie) setGrab({ movie: rec.path });
  }, [rec?.path]); // eslint-disable-line react-hooks/exhaustive-deps
  // ย้ายโฟลเดอร์แคชในหน้าตั้งค่าแล้วกลับมา เช็กที่ว่างใหม่ (BUGS ข้อ 170.5 ③)
  const { settings } = useSettings();
  useEffect(() => {
    if (active && g.table) void checkSpace();
  }, [active, settings?.frameImg?.cacheDir, g.table]);
  const noSpace = spaceWhy(g.space);

  // ลากไฟล์จาก Explorer มาวาง
  const openRef = useRef(pg.openMovie);
  useEffect(() => {
    openRef.current = pg.openMovie;
  });
  useEffect(() => {
    if (!inApp) return;
    let off: (() => void) | undefined,
      live = true;
    import("@tauri-apps/api/webview")
      .then(({ getCurrentWebview }) =>
        getCurrentWebview().onDragDropEvent((e) => {
          if (!activeRef.current) return;
          if (e.payload.type === "drop" && e.payload.paths[0]) openRef.current(e.payload.paths[0], null);
        }),
      )
      .then((u) => {
        if (live) off = u;
        else u();
      });
    return () => {
      live = false;
      off?.();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const view = (n: number | null) => setGrab({ view: n });
  const step = (d: 1 | -1) => {
    const v = getGrab().view;
    if (v == null) return;
    const n = v + d;
    if (n >= 0 && n < count) view(n);
  };
  const viewing = g.view != null;
  const withSub = viewing && !!subOpt;
  useHotkeys(
    [
      // ตอนอยู่ในส่วนเลือกช่วง ลูกศรเป็นของคีย์ลัดเลื่อนช่วง (range.next range.prev) คีย์ภาพขยายไม่รับไปก่อน (BUGS ข้อ 179.25)
      ...(g.ask ? [] : [hk("grab.next", () => step(1)), hk("grab.prev", () => step(-1))]),
      hk("grab.like", () => {
        const v = getGrab().view;
        if (v != null) acts.toggleLike(v);
        else if (getGrab().sel.length) acts.like(getGrab().sel, true);
      }),
      hk("grab.save", () => {
        const v = getGrab().view;
        void acts.save(v != null ? [v] : getGrab().sel, v != null && !!subOpt);
      }),
      hk("grab.copy", () => {
        const v = getGrab().view;
        if (v != null) void acts.copy(v, !!subOpt);
        else if (getGrab().sel.length === 1) void acts.copy(getGrab().sel[0]);
      }),
      hk("grab.select-all", () => {
        const r = getGrab().range;
        if (r && getGrab().view == null)
          setGrab({
            sel: Array.from({ length: r.b - r.a + 1 }, (_, i) => r.a + i).filter(
              (n) => (n - r.a) % getGrab().div === 0,
            ),
          });
      }),
      hk("grab.subs", () => {
        if (getGrab().view != null && subOpts.length) setGrab({ subTrack: getGrab().subTrack ? null : subOpts[0].id });
      }),
    ],
    activeRef,
  );

  const openAsk = () => {
    if (g.table && fr)
      setGrab({
        ask: { range: g.range ?? { a: 0, b: Math.min(count - 1, Math.round(fr.value * 5) - 1) }, cut: false },
      });
  };
  const pickScene = (n: number) => {
    if (!g.table || !fr) return;
    const s = sceneRange(fr, count, scenesOf(g.table).list, n);
    setGrab({ ask: { range: s.r, cut: s.cut, full: s.full } });
  };

  if (!g.movie)
    return (
      <div className="gp gstart" data-grab data-grabstart>
        <div
          className="drop"
          style={{ minHeight: 180 }}
          onClick={dropClick(() => void pickFile("movie").then((x) => x && pg.openMovie(x, null)))}
          data-gdrop
        >
          {/* ลำดับและความสูงเดียวกับหน้าเริ่มดูหนัง หัวข้อ หรือ ปุ่ม แล้วคำอธิบาย (BUGS ข้อ 175.58 "มันสูงไม่เท่ากัน ปุ่มอัปโหลดก็ไม่ตำแหน่งเดียวกัน") */}
          <IcFrames size={28} />
          <b style={{ color: "var(--txt2)" }}>ลากไฟล์หนังมาวางตรงนี้</b>
          <span>หรือ</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void pickFile("movie").then((x) => x && pg.openMovie(x, null))}
          >
            <IcFile size={15} />
            เลือกไฟล์จากเครื่อง
          </button>
          <span className="small">
            เลือกช่วงเวลาไม่เกิน 10 วินาที แล้วโปรแกรมแตกทุกเฟรมในช่วงนั้นให้ดูเป็นตาราง กดภาพเพื่อขยายดู บันทึกเฟรมที่ชอบ หรือกดหัวใจเก็บไว้
          </span>
        </div>
        {movies.length > 0 && (
          <>
            <div className="small">หรือเลือกจากชั้นวาง</div>
            <RecentGrid>
              {movies
                .filter((m) => !m.missing)
                .slice(0, 8)
                .map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="dd"
                    onClick={() => pg.openMovie(m.path, m.id)}
                    data-gshelf={m.name}
                  >
                    {/* ปกเล็กหรือไอคอนหน้าชื่อแบบรายการของหน้าดูหนัง (BUGS ข้อ 175.65 "หน้าชื่อหนังทำไมไม่มี icon") */}
                    <span className="wrow-name">
                      {(m.thumb ?? m.linked?.[0]?.thumb) ? (
                        <img src={thumbUrl((m.thumb ?? m.linked?.[0]?.thumb)!) ?? ""} alt="" className="wthumb" />
                      ) : (
                        <i className="rnote">
                          <IcFrames size={14} />
                        </i>
                      )}
                      <span className="recent-nm">{m.name}</span>
                    </span>
                    {(m.likes?.length ?? 0) > 0 && <span className="small">หัวใจ {m.likes!.length}</span>}
                  </button>
                ))}
            </RecentGrid>
          </>
        )}
      </div>
    );
  const likes = rec?.likes?.length ?? 0;
  const vn = g.view;
  return (
    <div className="gp" data-grab data-grabmovie={g.movie.split(/[\\/]/).pop()}>
      <GrabTop pg={pg} acts={acts} likes={likes} onAsk={openAsk} back={p.back} />
      <div className="gbody">
        {g.load === "busy" && !g.ask && !g.askNext && (
          <div className="small gnote" data-gload>
            กำลังอ่านเวลาของทุกเฟรม…
          </div>
        )}
        {g.load === "err" && (
          <div className="small gnote bad" data-gerr>
            อ่านเวลาของเฟรมไม่ได้ {g.err}
          </div>
        )}
        {g.thumbErr && (
          <div className="small gnote bad" data-gthumberr>
            แตกเฟรมไม่สำเร็จ {g.thumbErr}
          </div>
        )}
        {noSpace && (
          <div className="small gnote bad gspace-note" data-gspace>
            <span>{noSpace}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={p.onSettings} data-gspace-move>
              ย้ายโฟลเดอร์แคช
            </button>
          </div>
        )}
        {/* เลือกช่วงขึ้นแทนเนื้อหาของแท็บ เต็มพื้นที่ (BUGS ข้อ 179) */}
        {/* ยังอ่านเวลาเฟรมไม่เสร็จ ขึ้นโครงจางรูปเดียวกับหน้าเลือกช่วง ไม่ปล่อยหน้าโล่ง (BUGS ข้อ 184) */}
        {(g.ask || g.askNext) && !g.table && g.load === "busy" && <RangeSkel />}
        {g.ask && g.table && fr && (
          <RangeDialog
            inline
            coverFirst={p.forCover}
            onCover={(img) => {
              setGrab({ ask: null });
              p.onCover(g.movie!, img);
            }}
            movie={g.movie}
            table={g.table}
            fr={fr}
            init={g.ask.range}
            cut={g.ask.cut}
            full={g.ask.full}
            blockWhy={noSpace}
            onGo={(r) => void extract(r)}
            onClose={() => setGrab({ ask: null })}
          />
        )}
        {/* แผงยังไม่ได้เลือกช่วงขึ้นตั้งแต่ตอนเริ่มอ่านเวลาเฟรม ปุ่มเลือกช่วงจางพร้อมบอกว่ากำลังอ่าน (BUGS ข้อ 184) */}
        {!g.ask &&
          !(g.askNext && g.load === "busy") &&
          g.tab === "grid" &&
          (g.range && fr ? (
            <FrameGrid
              range={g.range}
              div={g.div}
              size={g.size}
              thumbs={g.thumbs}
              aspect={aspect}
              fr={fr}
              sel={g.sel}
              liked={acts.likedSet}
              saved={acts.savedSet}
              busy={g.thumbBusy}
              onOpen={(n) => view(n)}
              onMenu={(e, n) =>
                setMenu({
                  kind: g.sel.length > 1 && g.sel.includes(n) ? "grabMulti" : "grabFrame",
                  x: e.clientX,
                  y: e.clientY,
                  n,
                })
              }
            />
          ) : (
            <NoRange ready={!!g.table} onAsk={openAsk} onWatch={acts.watchHere} />
          ))}
        {!g.ask && g.tab === "likes" && (
          <LikesTab
            key={g.movie}
            movie={g.movie}
            rec={rec}
            table={g.table}
            saved={acts.saved}
            aspect={aspect}
            onOpen={(it) => view(it.n)}
            onMenu={(e, it) => setMenu({ kind: "likes", x: e.clientX, y: e.clientY, n: it.n })}
            onSaveAll={(its) => void acts.save(its.map((x) => x.n))}
          />
        )}
        {!g.ask && g.tab === "scenes" && g.table && fr && (
          <ScenesTab movie={g.movie} table={g.table} fr={fr} aspect={aspect} onPick={pickScene} />
        )}
        {vn != null && fr && g.table && (
          <FrameViewer
            n={vn}
            fr={fr}
            aspect={aspect}
            natW={g.table.w}
            natH={g.table.h}
            thumb={g.thumbs[vn] ?? null}
            full={cache.files[vn] ?? null}
            left={cache.left}
            fail={cache.fail}
            liked={acts.likedSet.has(vn)}
            saved={acts.isSaved(vn, !!subOpt)}
            likeWhy={acts.likeWhy}
            fmt={acts.fmt}
            subOpts={subOpts}
            subId={g.subTrack}
            overlay={sub.overlay?.url ?? null}
            subErr={sub.err}
            first={0}
            last={count - 1}
            onStep={step}
            onClose={() => view(null)}
            onSub={(id) => setGrab({ subTrack: id })}
            onSave={() => void acts.save([vn], withSub)}
            onCopy={() => void acts.copy(vn, withSub)}
            onCover={() => acts.cover(vn)}
            onLike={() => acts.toggleLike(vn)}
            onMenu={(e) => setMenu({ kind: "grabFrame", x: e.clientX, y: e.clientY, n: vn })}
            onSize={(w, h) => setOvSize({ w, h })}
          />
        )}
      </div>
      {menu &&
        fr &&
        (menu.kind === "grabMulti" ? (
          <MultiMenu x={menu.x} y={menu.y} ns={g.sel} acts={acts} onClose={() => setMenu(null)} />
        ) : (
          <FrameMenu
            menu={menu.kind}
            x={menu.x}
            y={menu.y}
            n={menu.n}
            fr={fr}
            acts={acts}
            viewing={vn === menu.n}
            withSub={withSub}
            onOpen={() => view(menu.n)}
            onClose={() => setMenu(null)}
          />
        ))}
    </div>
  );
}
