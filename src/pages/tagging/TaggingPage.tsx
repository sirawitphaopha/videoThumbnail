/* หน้าติดแท็กฉาก เมนูย่อยของคลังหนังผู้ใหญ่ (BUGS ข้อ 1229 · แผน docs/PLAN-2026-12-26-ลงมือแท็กฉาก.md ขั้น 3 กับ 4)
   ดูทีละเรื่อง เลือกจากรายชื่อหรือส่งมาจากหน้าอื่น · ไฟล์หนังอ่านอย่างเดียว ไม่เปิดหนังผู้ใหญ่ขึ้นจอเอง (BUGS ข้อ 1148) */
import { useEffect, useState } from "react";
import "../../styles/watch.css";
import "../../styles/scene.css";
import "../../styles/tagging.css";
import type { TagReq } from "../../lib/encodeBus";
import { usePageActive } from "../../lib/pageActive";
import FilmBoard from "./FilmBoard";
import PickFilm, { type PickSt } from "./PickFilm";
import type { OpenFilm } from "./useDock";

/** ชื่อไฟล์ไม่มีนามสกุล เท่ากับชื่อบนชั้น */
const stem = (path: string) => (path.split(/[\\/]/).pop() ?? path).replace(/\.[^.]+$/, "");

type PageProps = { req: TagReq | null; onConsumed: () => void; onShelf: () => void };
export default function TaggingPage({ req, onConsumed, onShelf }: PageProps) {
  const active = usePageActive(),
    [film, setFilm] = useState<OpenFilm | null>(null),
    [st, setSt] = useState<PickSt>({ query: "", show: "all" });
  useEffect(() => {
    if (!active || !req) return;
    // oxlint-disable-next-line react/set-state-in-effect -- รับคำสั่งจากหน้าอื่นครั้งเดียว
    setFilm({ path: req.path, movie: req.movie, title: stem(req.path) });
    onConsumed();
  }, [active, req, onConsumed]);
  // เข้ามาจากเมนูซ้าย โฟกัสค้างที่ปุ่มเมนู กด Space แล้วไปกดเมนูซ้ำแทนที่จะเล่นหนัง
  useEffect(() => {
    if (active) (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("[data-nav]")?.blur();
  }, [active]);
  return film ? (
    <FilmBoard key={film.path} film={film} onOther={() => setFilm(null)} />
  ) : (
    <PickFilm st={st} onSt={setSt} onPick={setFilm} onShelf={onShelf} />
  );
}
