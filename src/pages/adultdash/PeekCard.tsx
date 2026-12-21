/* การ์ดหน้านักแสดงตอนชี้ ใช้ร่วมกันระหว่างแผงรายชื่อกับกราฟที่หนึ่งแท่งคือหนึ่งคน (BUGS ข้อ 946 พี่กัน "เอาเมาส์ไปชี้ ต้องขึ้นหน้าตานักแสดง" · "รูปนักเเสดงขึ้นด้วย")
   แผงรายชื่อวางซ้ายของแผงตรงแนวชื่อ · กราฟวางข้างเมาส์ ล้นขวาย้ายไปซ้ายของเมาส์ ไม่ล้นบนล่าง */
import { nameOf, type DashActress } from "../../lib/actressStats";

export type Peek = { a: DashActress; top: number; x?: number; sub?: string };

const W = 200;
const H = 330;

export default function PeekCard({ peek, photos }: { peek: Peek; photos: boolean }) {
  const { a, top, x, sub } = peek;
  const place = (el: HTMLDivElement | null) => {
    if (!el) return;
    el.style.setProperty("top", `${Math.max(56, Math.min(top - 40, window.innerHeight - H))}px`);
    if (x === undefined) return;
    // กราฟ ข้างขวาของเมาส์ ถ้าล้นจอย้ายไปข้างซ้าย
    const left = x + 18 + W > window.innerWidth - 8 ? x - 18 - W : x + 18;
    el.style.setProperty("left", `${left}px`);
    el.style.setProperty("right", "auto");
  };
  return (
    <div className="adash-peek" aria-hidden ref={place}>
      {photos && a.photo ? <img src={a.photo} alt="" /> : <span>{nameOf(a).slice(0, 1)}</span>}
      <b>{nameOf(a)}</b>
      <small>
        {a.kanji} · {a.movies} เรื่อง
      </small>
      {sub && <small className="adash-peek-sub">{sub}</small>}
    </div>
  );
}
