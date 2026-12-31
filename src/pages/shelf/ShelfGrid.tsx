/* ชั้นวาง มุมมองชั้นไม้ (ShelfGrid) · แถวละกี่เรื่อง ความกว้างปก ปกตัวอย่าง ป้ายใต้ปก ดาว ชั้นจางตอนโหลด
   แยกจาก ShelfPage.tsx ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 4.3) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน */
import { memo } from "react";
import type { Movie } from "../../lib/api";
import { thumbUrl } from "../../lib/api";
import { useLongName } from "../../lib/longName";
import { Hl, SIZES } from "./common";
import {
  BookCard,
  ShelfRows,
  SkelBook,
  perRowOf,
  useBookShared,
  useShelfWidth,
  type BookProps,
  type GridProps,
} from "./bookParts";

/* ---------- ชั้นไม้ ---------- */
/** ปกที่ชั้นวางใช้ตามที่เลือก ปกตั้งหรือปกนอน · เรื่องที่มีแบบเดียวขึ้นแบบนั้นเสมอ
    ภาพปก ตาราง แผงขวา ใช้ thumb กับ coverAspect ของเรื่องที่ผ่านตรงนี้แล้ว จึงสลับพร้อมกันทุกที่
    (พี่กัน 7 พ.ย. 2569 *"ทำระบบที่ดูรูปแบบเเนวตั้ง หรือเเนวนอนได้ ยกเว้นเรื่องนั้นๆมีเเค่เเนวเดียวมันจะเเสดงเเค่เเนวนั้น"*) */
export function withCover(m: Movie, orient: "tall" | "wide"): Movie {
  const kept = covered[orient].get(m);
  if (kept) return kept;
  const made = dress(m, orient);
  covered[orient].set(m, made);
  return made;
}
/** เรื่องเดิมได้ก้อนเดิม การ์ดที่ไม่มีอะไรเปลี่ยนไม่ต้องสร้างใหม่ทุกครั้งที่คลังเปลี่ยนหรือกลับเข้าหน้า (BUGS ข้อ 1447) */
const covered = { tall: new WeakMap<Movie, Movie>(), wide: new WeakMap<Movie, Movie>() };
function dress(m: Movie, orient: "tall" | "wide"): Movie {
  const fileCover = !!m.thumb;
  // ปกจับคู่แสดงแบบเดียวกับปกในไฟล์ สลับปกตั้งปกนอนตาม · เรื่องที่มีทั้งสองปก เลือกได้ทีละเรื่อง ค่าตั้งต้นปกจับคู่ (แคลร์ตั้ง · พี่กันตอบ *"เลือกได้"*)
  const linked = m.linked ?? [];
  if (linked.length && (!fileCover || m.coverPick !== "file")) {
    const c = linked.find((x) => x.orient === orient) ?? linked[0];
    return { ...m, fileCover, shownLink: c, thumb: c.thumb, coverAspect: c.aspect };
  }
  if (!m.thumb2) return { ...m, fileCover, shownLink: null };
  const want = (a: number) => (orient === "wide" ? a >= 1 : a < 1);
  const a1 = m.coverAspect ?? 0,
    a2 = m.cover2Aspect ?? 0;
  return want(a1) || !want(a2)
    ? { ...m, fileCover, shownLink: null }
    : { ...m, fileCover, shownLink: null, thumb: m.thumb2, coverAspect: a2 };
}

/** กว้างของเล่มบนชั้น · ปกแนวนอน (กว้างหารสูงตั้งแต่ 1) สูงเท่าเล่มอื่น กว้างตามสัดส่วนไม่เกิน 16:9 · ปกตั้งทุกใบช่อง 2 : 3
    (พี่กัน 7 พ.ย. 2569 *"ถ้าเราเอาโปสเตอร์แบบเเนวนอนมา มันก็จะเเสดงเป็เเเนวนอนด้วยนะ"*) */
function bookWidth(m: Movie | null, bw: number) {
  const a = m?.thumb ? (m.coverAspect ?? 0) : 0;
  return a >= 1 ? bw * 1.5 * Math.min(a, 16 / 9) : bw;
}

/** ปกตั้งกว้างตามตัวแปรของชั้น ส่งความกว้างเฉพาะปกนอน ชั้นแคบกว้างแล้วการ์ดปกตั้งไม่ต้องคิดใหม่ */
const isWide = (m: Movie) => thumbUrl(m.thumb) != null && (m.coverAspect ?? 0) >= 1;

/** แบ่งแถวตามความกว้างจริงของแต่ละเล่ม (เดิมแบ่งจำนวนเท่ากันทุกแถว เพราะทุกเล่มกว้างเท่ากัน) */
function packRows(items: (Movie | null)[], avail: number, bw: number, gap: number) {
  const rows: (Movie | null)[][] = [];
  let cur: (Movie | null)[] = [],
    used = 0;
  for (const it of items) {
    const w = bookWidth(it, bw),
      need = cur.length ? used + gap + w : w;
    if (cur.length && need > avail) {
      rows.push(cur);
      cur = [it];
      used = w;
    } else {
      cur.push(it);
      used = need;
    }
  }
  if (cur.length) rows.push(cur);
  return rows;
}

/** pending = เรื่องที่เจอในโฟลเดอร์แต่ยังอ่านไม่เสร็จ · ขึ้นเป็นโครงจางต่อท้ายชั้น เต็มแถวที่ค้างกับอีกหนึ่งแถว (ไม่วาดครบทุกเรื่อง ชั้น 500 เรื่องจะหนัก) */
export function ShelfGrid(p: GridProps) {
  const { ref, w } = useShelfWidth();
  const shared = useBookShared(p);
  const { w: base, gap } = SIZES[p.size];
  const perRow = perRowOf(w, base, gap);
  const skel = Math.min(p.pending, ((perRow - (p.list.length % perRow)) % perRow) + perRow);
  const items: (Movie | null)[] = skel ? [...p.list, ...Array<null>(skel).fill(null)] : p.list;
  // ขยายปกให้เต็มแถว ไม่เหลือที่ว่างขวา · ปกตั้งได้ความกว้างพอดีจำนวนต่อแถว · ปกนอนขยายตามแถวแรกอีกชั้น
  // ทุกแถวระยะห่างเท่ากัน ชิดซ้ายตรงคอลัมน์ · แถวที่ปกนอนตกไปแถวถัดไปเหลือที่ว่างท้ายแถว (เดิมกระจายปกที่เหลือเต็มแถว ระยะห่าง 18 กลายเป็น 100 จุดที่จอ 1366 เจอ 11 พ.ย. 2569 พี่กันสั่งแก้ 12 พ.ย.)
  let bw = Math.max(base, (w - (perRow - 1) * gap) / perRow);
  let rows = packRows(items, w, bw, gap);
  if (rows.length > 1) {
    const room = w - (rows[0].length - 1) * gap,
      used = rows[0].reduce((n, m) => n + bookWidth(m, bw), 0);
    if (used > 0 && room / used > 1.002) {
      bw = bw * (room / used);
      rows = packRows(items, w, bw, gap);
    }
  }
  return (
    <div ref={ref} className={"size-" + p.size} data-shelf style={{ "--bw": `${bw}px` } as React.CSSProperties}>
      <ShelfRows
        root={ref}
        rows={rows}
        per={rows[0]?.length ?? 1}
        selId={p.selId}
        rowH={bw * 1.5 + 96}
        draw={(m, j) =>
          m ? (
            <Book
              key={m.id}
              m={m}
              width={isWide(m) ? bookWidth(m, bw) : 0}
              multi={!!p.multi?.has(m.id)}
              sel={m.id === p.selId}
              {...shared}
            />
          ) : (
            <SkelBook key={"skel" + j} size={p.size} i={j} w={bw} />
          )
        }
      />
    </div>
  );
}

const Book = memo(function Book(p: BookProps & { width: number }) {
  const { m } = p;
  // แบบเก็บปีไว้ท้าย แยกชื่อเรื่องกับปีในวงเล็บ ส่วนชื่อจางตรงที่ล้น ปีอยู่ท้ายเสมอ (BUGS ข้อ 51 · lib/longName.ts)
  const ln = useLongName();
  const ym = ln === "year" ? m.name.match(/^(.*?)\s*(\(\d{4}\))$/) : null;
  const wide = isWide(m);
  // เนื้อชื่ออยู่ในกล่องลูก bn1-run ชื่อวิ่งด้วย transform ของกล่องลูก จอวาดแน่นอน เดิมวิ่งด้วย text-indent ค่าเปลี่ยนแต่จอไม่วาด ชื่อค้าง (BUGS ข้อ 257.6)
  return (
    <BookCard
      {...p}
      wide={wide}
      width={wide ? p.width : undefined}
      name={
        <div className="bn1">
          <span className="bn1-run">
            {ym ? (
              <>
                <span className="bn1-t">
                  <Hl text={ym[1]} used={p.used} />
                </span>
                <span className="bn1-y">{ym[2]}</span>
              </>
            ) : (
              <Hl text={m.name} used={p.used} />
            )}
          </span>
        </div>
      }
    />
  );
});
