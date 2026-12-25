/* เรื่องที่เปิดอยู่ในหน้าติดแท็ก วางแถบเครื่องมือ แผนที่ภาพ และจอเล่น (BUGS ข้อ 1229)
   กดช่องแล้วจึงเปิดตัวเล่น ก่อนหน้านั้นหน้าดูหนังยังอยู่เรื่องเดิม */
import { useCallback, useMemo, useRef, useState } from "react";
import type { Movie } from "../../lib/api";
import { useFilmTags, useTaggedFilms } from "../../lib/filmTags";
import { useLibrary } from "../../lib/library";
import { usePageActive } from "../../lib/pageActive";
import { scenesOf } from "../../lib/tagging/mapCalc";
import { useMapPrefs } from "../../lib/tagging/prefs";
import { makeSpot } from "../../lib/tagging/spot";
import { firstMs, getWatch, watchOpen } from "../../lib/watchJob";
import Dock from "./Dock";
import FilmMap from "./FilmMap";
import MapBar, { type Mode } from "./MapBar";
import { Broken, Gone, MapFail, MapSkeleton, OpenFail } from "./States";
import TagTop from "./TagTop";
import type { OpenFilm } from "./useDock";
import { useFilmMap } from "./useFilmMap";
import { useMapZoom } from "./useMapZoom";
import { useSaves } from "./useSaves";

const useRec = (movies: Movie[], { movie, path }: OpenFilm) =>
  useMemo(() => movies.find((m) => (movie ? m.id === movie : m.path === path)) ?? null, [movies, movie, path]);

export default function FilmBoard({ film, onOther }: { film: OpenFilm; onOther: () => void }) {
  const { path, movie } = film,
    active = usePageActive(),
    set = useFilmTags(path, movie),
    { tags, broken, failed } = set,
    saves = useSaves(set),
    { movies } = useLibrary(),
    rec = useRec(movies, film),
    noted = useTaggedFilms().films?.find((f) => f.key === tags?.key),
    gone = rec?.missing ?? noted?.here === false,
    { tiles, failed: noMap, retry } = useFilmMap(path, active && !gone),
    { size, base } = useMapPrefs(),
    known = tags?.file.duration || rec?.duration || 0,
    // ไฟล์ที่ไม่บอกความยาว ใช้ภาพสุดท้ายของแผนที่ที่ทำจบแล้ว
    length = known || (tiles.done ? (tiles.list.at(-1)?.t ?? 0) : 0),
    scenes = useMemo(() => scenesOf(tags?.cuts ?? null, length), [tags?.cuts, length]),
    zoom = useMapZoom(scenes, base),
    [mode, setMode] = useState<Mode>("grid"),
    [docked, setDocked] = useState(false),
    [spot] = useState(makeSpot),
    goRef = useRef<((t: number) => void) | null>(null);

  /** t วินาทีในไฟล์ · ไม่ส่งคือดูต่อจากที่ค้าง */
  const play = useCallback(
      (t?: number) => {
        if (goRef.current && t !== undefined) return goRef.current(t);
        const w = getWatch(),
          same = w.movie === path;
        if (t !== undefined) watchOpen(path, movie, firstMs(same ? w.table : null, t), false, true);
        else watchOpen(path, movie);
        setDocked(true);
      },
      [path, movie],
    ),
    close = useCallback(() => {
      setDocked(false);
      setMode("grid");
    }, []);

  const top = (
    <TagTop
      film={film}
      rec={rec}
      tags={tags}
      length={length}
      locked={
        broken
          ? "อ่านแท็กที่ติดไว้ของเรื่องนี้ไม่ได้ จึงยังแก้ไม่ได้"
          : tags
            ? null
            : failed
              ? "เปิดแท็กของเรื่องนี้ไม่ได้"
              : "กำลังเปิดแท็กของเรื่องนี้ รอสักครู่"
      }
      saves={saves}
      onOther={onOther}
    />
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
    <div className="tg-page" data-tagpage data-state={broken ? "broken" : face} data-tg-film={path}>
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
      />
      {mode === "grid" &&
        (face === "ready" ? (
          <FilmMap
            path={path}
            tiles={tiles}
            scenes={scenes}
            zoom={zoom}
            size={size}
            spot={spot}
            active={active}
            onPick={play}
          />
        ) : face === "nomap" ? (
          <MapFail why={noMap!} onAgain={retry} onOther={onOther} />
        ) : (
          <MapSkeleton size={size} sec={zoom.sec} />
        ))}
      {docked && <Dock film={film} tall={mode === "strip"} spot={spot} goRef={goRef} onClose={close} />}
    </div>
  );
}
