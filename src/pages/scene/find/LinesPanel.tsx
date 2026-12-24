/* แผงค้นจากบทพูด พิมพ์คำที่จำได้แล้วไปตรงประโยค หรือตั้งประโยคเป็นฉาก (BUGS ข้อ 1112 แผน encode ชั้น 2.6 · รายงานข้อ 14.16.3)
   อ่านจากดัชนีที่ Rust ทำไว้ ไม่เปิดไฟล์หนัง · ค้นได้เฉพาะคลังเดียวกับเรื่องที่เปิดอยู่ */
import { useMemo, useRef, type KeyboardEvent } from "react";
import { IcClose, IcKeyboard, IcSearch, IcShelf } from "../../../components/icons";
import { IcFilmRoll, IcFound } from "../../../components/icons/encode";
import ThaiInput from "../../../components/ThaiInput";
import type { LineFilm, LineHit } from "../../../lib/api";
import { useLibrary } from "../../../lib/library";
import { lineFrames } from "../../../lib/scene/lineCalc";
import { useLineIndex } from "../../../lib/scene/lineIndex";
import "../../../styles/encode.css";
import { has } from "../sceneCalc";
import type { SceneGo } from "../ScenePage";
import { useSame } from "../useSame";
import type { ScenePg } from "../useScenePage";
import BlindFilms from "./BlindFilms";
import { LineEmpty, LineError, LineHint, LineReading } from "./LineNote";
import LineRows from "./LineRows";
import { useKeptLines } from "./useKeptLines";
import { useLines, type Lines } from "./useLines";

const NONE: LineHit[] = [];

/** หนังเดินถึงประโยคไหน นับเป็นเฟรมแบบเดียวกับที่กดแล้วไป */
function useNow(hits: LineHit[], path: string | null, { w: { table }, fr, frame }: ScenePg["stage"]) {
  const spans = useMemo(
    () => hits.map((h) => (h.path === path && fr && table ? lineFrames(h, fr, table) : null)),
    [hits, path, fr, table],
  );
  return spans.findIndex((r) => r && has(r, frame));
}
/** เรื่องที่หาไฟล์หนังไม่เจอแล้ว แต่บทพูดยังอยู่ในดัชนี */
function useLost() {
  const { movies } = useLibrary();
  return useMemo(() => new Set(movies.filter((m) => m.missing).map((m) => m.path)), [movies]);
}

export default function LinesPanel({ pg, go }: { pg: ScenePg; go: SceneGo }) {
  const { side, subject, stage } = pg,
    path = subject?.path ?? null,
    lines = useLines(path, side),
    { answer, fresh, late, scope, q } = lines,
    index = useLineIndex(side.adult),
    found = answer?.found ?? null,
    hits = found?.hits ?? NONE,
    { kept, busy, keep, error } = useKeptLines(pg, hits, lines.snap),
    lost = useLost(),
    jump = useSame((h: LineHit) => pg.goLine(h)),
    { onOcr } = go,
    ocr = useSame((f: Pick<LineFilm, "path">) => onOcr?.(f.path)),
    now = useNow(hits, path, stage),
    reading = fresh && found?.state === "waiting",
    blind = useMemo(
      () => scope === "all" && index && <BlindFilms index={index} onOcr={onOcr && ocr} />,
      [scope, index, onOcr, ocr],
    );
  return (
    <div className="sf-body" data-sf-lines>
      <Tools lines={lines} />
      {error && <LineError head="ตั้งเป็นฉากไม่ได้" why={error} />}
      {fresh && answer?.error ? (
        <LineError head="ค้นบทพูดไม่สำเร็จ" why={answer.error} onAgain={lines.again} />
      ) : !q ? (
        <LineHint />
      ) : (
        <>
          {reading && <LineReading index={index} one={scope === "movie"} none={!hits.length} />}
          {hits.length || late ? (
            <LineRows
              hits={hits}
              ask={answer ? `${answer.key} ${answer.q}` : ""}
              late={late}
              more={found && found.total > hits.length ? hits.length : 0}
              film={scope === "all"}
              table={stage.w.table}
              here={path}
              now={now}
              lost={lost}
              kept={kept}
              busy={busy}
              onGo={jump}
              onKeep={keep}
              below={reading || late ? null : blind}
            />
          ) : (
            fresh &&
            found &&
            !reading && (
              <div className="sf-scroll">
                <LineEmpty
                  found={found}
                  index={index}
                  scope={scope}
                  onAll={() => lines.put({ scope: "all" })}
                  onOcr={onOcr && path ? () => onOcr(path) : undefined}
                />
                {blind}
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}

const SCOPES = [
  { id: "movie" as const, icon: <IcFilmRoll size={14} />, label: "เรื่องนี้", title: "ค้นเฉพาะเรื่องที่เปิดอยู่" },
  { id: "all" as const, icon: <IcShelf size={14} />, label: "ทุกเรื่อง", title: "ค้นทุกเรื่องในคลังเดียวกับเรื่องที่เปิดอยู่" },
];

function Tools({ lines }: { lines: Lines }) {
  const { typed, scope, snap, answer, fresh, put } = lines,
    box = useRef<HTMLInputElement>(null),
    swapped = fresh && answer && answer.used !== answer.q ? answer.used : null,
    total = answer?.found?.total ?? 0,
    clear = () => {
      put({ typed: "" });
      box.current?.focus();
    },
    esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !typed) return;
      e.stopPropagation();
      clear();
    };
  return (
    <div className="sf-tools">
      <div className="sf-find">
        <IcSearch size={15} />
        <ThaiInput
          value={typed}
          onChange={(v) => put({ typed: v })}
          inputRef={box}
          autoFocus
          onKeyDown={esc}
          placeholder="คำที่พูดในหนัง"
          label="ค้นจากคำที่พูดในหนัง"
          inputProps={{ "data-sf-q": true }}
          actions={
            <>
              {swapped && (
                <span className="sf-used" title={`ไม่พบ ${typed.trim()} จึงค้นว่า ${swapped} ให้`} data-sf-used>
                  <IcKeyboard size={13} />
                  <span data-elip>ค้นว่า {swapped}</span>
                </span>
              )}
              {typed && (
                <button type="button" className="icon-btn" aria-label="ล้างคำค้น" title="ล้างคำค้น" onClick={clear}>
                  <IcClose size={13} />
                </button>
              )}
            </>
          }
        />
      </div>
      <div className="seg sm sf-scope" role="group" aria-label="ค้นในเรื่องไหน">
        {SCOPES.map((s) => (
          <button
            key={s.id}
            type="button"
            className={scope === s.id ? "on" : ""}
            aria-pressed={scope === s.id}
            title={s.title}
            onClick={() => put({ scope: s.id })}
            data-sf-scope={s.id}
          >
            {s.icon}
            {s.label}
          </button>
        ))}
      </div>
      <div className="sf-count">
        {total > 0 && (
          <span data-sf-total>
            <IcFound size={14} />
            เจอ {total.toLocaleString("en-US")}&nbsp;ประโยค
          </span>
        )}
        <button
          type="button"
          role="checkbox"
          className="sf-snap"
          aria-checked={snap}
          title="ตั้งเป็นฉากแล้วขยายสองข้างออกไปถึงจุดเปลี่ยนฉากที่ใกล้ที่สุด"
          onClick={() => put({ snap: !snap })}
          data-sf-snap
        >
          <i />
          ขยายถึงจุดเปลี่ยนฉาก
        </button>
      </div>
    </div>
  );
}
