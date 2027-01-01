/* เรื่องที่เปิดอยู่ในหน้าติดแท็ก วางแถบเครื่องมือ แผนที่ภาพ และจอเล่น (BUGS ข้อ 1229)
   กดช่องแล้วจึงเปิดตัวเล่น · หน้านี้จำเรื่องของมันเอง หน้าดูหนังยังอยู่เรื่องเดิม (SeatCtx BUGS ข้อ 1474) */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLoss } from "../../components/useLoss";
import type { Movie } from "../../lib/api";
import { useFilmTags, useTaggedFilms } from "../../lib/filmTags";
import { useLibrary } from "../../lib/library";
import { usePageActive } from "../../lib/pageActive";
import { scenesOf, type Span } from "../../lib/tagging/mapCalc";
import { useMapPrefs } from "../../lib/tagging/prefs";
import { makeSpot } from "../../lib/tagging/spot";
import { firstMs, getWatch, watchOpen } from "../../lib/watchJob";
import { progressOf } from "../../lib/tagging/spans";
import { letGo } from "../scene/letGo";
import { useSame } from "../scene/useSame";
import Dock, { type AnimRange } from "./Dock";
import FilmMap from "./FilmMap";
import HintTop from "./HintTop";
import MapBar, { type Mode } from "./MapBar";
import { Broken, Gone, MapFail, MapSkeleton, OpenFail } from "./States";
import TagTop from "./TagTop";
import { useAi } from "./useAi";
import type { OpenFilm } from "./useDock";
import { useFilmCast } from "./useFilmCast";
import { useCuts } from "./useCuts";
import { useFilmMap } from "./useFilmMap";
import { useMapZoom } from "./useMapZoom";
import { useMarks } from "./useMarks";
import { useSaves } from "./useSaves";

const useRec = (movies: Movie[], { movie, path }: OpenFilm) =>
  useMemo(() => movies.find((m) => (movie ? m.id === movie : m.path === path)) ?? null, [movies, movie, path]);

/** เปิดจอเล่นที่วินาทีนี้ */
export type Start = { t: number };
type BoardProps = {
  film: OpenFilm;
  start: Start | null;
  onOther: () => void;
  /** เปิดหน้าต่างทำ GIF จากช่วงที่เลือก · ⚠️ ยังไม่ได้ต่อ ปุ่มจึงกดไม่ได้และบอกเหตุผล แชทหลักต่อกับ AnimWindow (BUGS ข้อ 1230) */
  onAnim?: (r: AnimRange) => void;
};
export default function FilmBoard({ film, start, onOther, onAnim }: BoardProps) {
  const { path, movie } = film,
    active = usePageActive(),
    set = useFilmTags(path, movie),
    { tags, broken, failed } = set,
    marks = useMarks(tags?.spans),
    saves = useSaves(set),
    { movies } = useLibrary(),
    rec = useRec(movies, film),
    every = useTaggedFilms(),
    noted = every.films?.find((f) => f.key === tags?.key),
    gone = rec?.missing ?? noted?.here === false,
    { tiles, cuts: made, failed: noMap, retry } = useFilmMap(path, active && !gone),
    { size, base } = useMapPrefs(),
    known = tags?.file.duration || rec?.duration || 0,
    // ไฟล์ที่ไม่บอกความยาว ใช้ภาพสุดท้ายของแผนที่ที่ทำจบแล้ว
    length = known || (tiles.done ? (tiles.list.at(-1)?.t ?? 0) : 0),
    cast = useFilmCast(rec?.id ?? movie),
    { cur, draft, addDraft, spans } = marks,
    done = progressOf(spans, length),
    locked = broken
      ? "อ่านแท็กที่ติดไว้ของเรื่องนี้ไม่ได้ จึงยังแก้ไม่ได้"
      : tags
        ? null
        : failed
          ? "เปิดแท็กของเรื่องนี้ไม่ได้"
          : "กำลังเปิดแท็กของเรื่องนี้ รอสักครู่",
    cuts = useCuts({ tags, made, length, saves, locked }),
    scenes = useMemo(() => scenesOf(cuts.list, length), [cuts.list, length]),
    ai = useAi(film, active && !gone, tags),
    zoom = useMapZoom(scenes, base),
    [mode, setMode] = useState<Mode>("grid"),
    [docked, setDocked] = useState(false),
    [spot] = useState(makeSpot),
    goRef = useRef<((t: number) => void) | null>(null);

  useLoss("แท็กของเรื่องนี้เป็นฉบับสำรอง", set.aged, "tag-aged");
  useLoss("อ่านแท็กได้ไม่ครบทุกเรื่อง", every.lost, "tag-lost");

  /** t วินาทีในไฟล์ · ไม่ส่งคือดูต่อจากที่ค้าง */
  const play = useSame((t?: number) => {
      if (goRef.current && t !== undefined) return goRef.current(t);
      const w = getWatch(),
        same = w.movie === path;
      if (t !== undefined) watchOpen(path, movie, firstMs(same ? w.table : null, t), false, true);
      else watchOpen(path, movie);
      setDocked(true);
    }),
    close = useCallback(() => {
      setDocked(false);
      setMode("grid");
    }, []),
    /** ลากคลุมช่องแล้วเปิดจอเล่นที่ต้นช่วง ขอบเฟรมคิดตอนตารางเฟรมมา (useDock.ts) */
    drawn = useSame((s: Span) => {
      addDraft({ ...s, r: null });
      if (!goRef.current) play(s.from);
    });

  useEffect(() => {
    if (start && !gone) play(start.t);
  }, [start, gone, play]);

  const top = (
    <TagTop film={film} rec={rec} tags={tags} length={length} locked={locked} saves={saves} onOther={onOther}>
      {!gone && <HintTop film={film} ai={ai} onGo={play} />}
    </TagTop>
  );
  if (gone || (failed && !tags))
    return (
      <div className="tg-page" data-tagpage data-state={gone ? "gone" : "failed"}>
        {active && top}
        {gone ? (
          <Gone path={path} onOther={onOther} />
        ) : (
          <OpenFail why={String(failed)} onAgain={() => void set.reload()} onOther={onOther} />
        )}
      </div>
    );
  const last = tiles.list.at(-1)?.t ?? 0,
    // ภาพที่เก็บไปแล้วใช้ได้ แม้ทำต่อไม่จบ
    face = noMap && !tiles.list.length ? "nomap" : length > 0 && tags ? "ready" : "loading";
  return (
    // กดปุ่มไหนในหน้าด้วยเมาส์แล้วปล่อยโฟกัส Space จึงเล่นหนัง ไม่กดเลิกทำหรือปุ่มเดิมซ้ำ
    <div className="tg-page" onClick={letGo} data-tagpage data-state={broken ? "broken" : face} data-tg-film={path}>
      {active && top}
      {broken && <Broken why={broken} onAgain={() => void set.reload()} />}
      <MapBar
        mode={mode}
        onMode={(m) => {
          setMode(m);
          if (m === "strip" && !docked) play();
        }}
        zoom={zoom}
        share={tiles.done || noMap || !length ? null : Math.min(0.99, last / length)}
        saves={saves}
        done={done}
      />
      {mode === "grid" &&
        (face === "ready" ? (
          <FilmMap
            path={path}
            tiles={tiles}
            scenes={scenes}
            cuts={cuts}
            zoom={zoom}
            size={size}
            spot={spot}
            active={active}
            onPick={play}
            spans={marks.shown}
            range={cur ?? draft}
            onRange={locked ? null : drawn}
          />
        ) : face === "nomap" ? (
          <MapFail why={noMap!} onAgain={retry} onOther={onOther} />
        ) : (
          <MapSkeleton size={size} sec={zoom.sec} />
        ))}
      {docked && (
        <Dock
          film={film}
          tall={mode === "strip"}
          tiles={tiles}
          spot={spot}
          goRef={goRef}
          onClose={close}
          tags={tags}
          marks={marks}
          saves={saves}
          locked={locked}
          cast={cast}
          cuts={cuts}
          ai={ai}
          onAnim={onAnim}
        />
      )}
    </div>
  );
}
