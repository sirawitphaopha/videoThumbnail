/* เรื่องที่จำฉากไว้ กับเลือกไฟล์หนังเอง กางจากปุ่มเปิดเรื่องอื่น (BUGS ข้อ 1112)
   ทางเดียวที่ไปฉากของเรื่องอื่นได้โดยไม่ต้องหาไฟล์หนังก่อน รวมเรื่องที่หาไฟล์ไม่เจอ
   มีเฉพาะเรื่องของคลังเดียวกับเรื่องที่เปิดอยู่ ชื่อกับภาพของคลังผู้ใหญ่ไม่ขึ้นตอนเปิดหนังทั่วไป (BUGS ข้อ 1145) */
import { useMemo, type RefObject } from "react";
import { IcFile } from "../../components/icons";
import { pickFile, type SavedScene } from "../../lib/api";
import { useSavedScenes } from "../../lib/savedScenes";
import { watchOpen } from "../../lib/watchJob";
import SceneCover from "./SceneCover";
import type { ScenePg } from "./useScenePage";
import WordMenu from "./WordMenu";

const WHOLE = {};
/** ฉากใหม่สุดของแต่ละเรื่องกับจำนวนฉาก รายการจาก Rust เรียงใหม่ไปเก่าอยู่แล้ว */
function byMovie(list: SavedScene[]) {
  const out = new Map<string, { s: SavedScene; n: number }>();
  for (const s of list) {
    const key = s.movie ?? s.file.path.toLowerCase(),
      had = out.get(key);
    if (had) had.n++;
    else out.set(key, { s, n: 1 });
  }
  return [...out.values()];
}

/** เลือกไฟล์หนังแล้วเปิดในที่เก็บเดียวกับหน้าดูหนัง */
export async function pickMovie() {
  const path = await pickFile("movie");
  if (path) watchOpen(path);
}

type MovieProps = { from: RefObject<HTMLElement | null>; pg: ScenePg; onClose: () => void };
export default function MovieMenu({ from, pg, onClose }: MovieProps) {
  const { items } = useSavedScenes(WHOLE),
    { mine } = pg.side,
    movies = useMemo(() => byMovie(mine(items ?? [])), [items, mine]),
    here = pg.subject?.path.toLowerCase();
  const run = (f: () => void) => {
    onClose();
    f();
  };
  return (
    <WordMenu from={from} label="เรื่องที่จำฉากไว้" width={320} onClose={onClose}>
      <button type="button" role="option" className="opt" onClick={() => run(() => void pickMovie())} data-sp-pick>
        <span className="opt-i">
          <IcFile size={15} />
        </span>
        <span className="opt-t">เลือกไฟล์หนัง</span>
      </button>
      {!!movies.length && <div className="sp-mhead">เรื่องที่จำฉากไว้</div>}
      {movies.map(({ s, n }) => {
        const on = s.file.path.toLowerCase() === here;
        return (
          <button
            key={s.id}
            type="button"
            role="option"
            aria-selected={on}
            className={"opt sp-movie" + (on ? " on" : "")}
            title={s.here ? s.title : `${s.title} หาไฟล์หนังไม่เจอ`}
            onClick={() => run(() => !on && pg.go(s))}
            data-sp-movie={s.file.path}
          >
            <SceneCover s={s} />
            <span className="sp-words">
              <span className="opt-t">{s.title}</span>
              <small>{s.here ? `${n} ฉาก` : `${n} ฉาก หาไฟล์ไม่เจอ`}</small>
            </span>
          </button>
        );
      })}
    </WordMenu>
  );
}
