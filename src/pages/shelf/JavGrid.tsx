/* ชั้นของคลังหนังผู้ใหญ่ แยกจากชั้นวางปกติ (ShelfGrid) เพราะสัดส่วนปกคนละแบบ (BUGS ข้อ 694.4 ถึง 694.6)
   ช่องปกทุกใบเท่ากัน ปกตั้ง 0.705 ปกนอนเท่าปกกางทั้งใบ 1.487 · จำนวนต่อแถวเท่ากันทุกแถว คอลัมน์จึงตรงกันเสมอ
   ใบที่สัดส่วนต่างจากช่อง เช่น FC2 จัตุรัส ย่อให้เห็นเต็มใบในช่อง ไม่ตัดขอบ ไม่บีบ */
import { memo } from "react";
import { IcLike, LIKE_PINK } from "../../components/icons";
import type { JavMeta, Movie } from "../../lib/api";
import { fitInSlot, javSlot } from "../../lib/coverRatio";
import { useGuessedCode } from "../../lib/javGuess";
import { SamplePill } from "./javSample";
import { actressLabel, isFavActress } from "../../lib/javMeta";
import { studioBoth, studioName } from "../../lib/studioNames";
import { Hl, SIZES } from "./common";
import {
  BookCard,
  ShelfRows,
  type DayHead,
  SkelBook,
  perRowOf,
  useBookShared,
  useShelfWidth,
  type BookProps,
  type GridProps,
} from "./bookParts";
import { dayLabel, dayOf, splitDays } from "../../lib/shelfDays";

type JavProps = {
  javMap?: Record<string, JavMeta>;
  javNameMode?: "romaji" | "kanji" | "both";
  javFavActresses?: string[];
};

export function JavGrid(p: GridProps & JavProps & { orient: "tall" | "wide"; byDay?: boolean; wave?: number }) {
  const { ref, w } = useShelfWidth();
  const shared = useBookShared(p);
  const { w: base, gap } = SIZES[p.size],
    slot = javSlot(p.orient);
  // ปกนอนสูงใกล้ปกตั้งขนาดเดียวกัน กว้างตามช่องปกนอน · ขยายช่องให้เต็มแถวพอดี ไม่เหลือที่ว่างขวา
  const perRow = perRowOf(w, (base / javSlot("tall")) * slot, gap);
  const bw = (w - (perRow - 1) * gap) / perRow;
  // เรื่องที่ยังอ่านไม่เสร็จขึ้นโครงจาง เต็มแถวที่ค้างกับอีกหนึ่งแถว แบบเดียวกับชั้นปกติ
  const skel = Math.min(p.pending, ((perRow - (p.list.length % perRow)) % perRow) + perRow);
  const items: (Movie | null)[] = skel ? [...p.list, ...Array<null>(skel).fill(null)] : p.list;
  const rows: (Movie | null)[][] = [],
    days: (DayHead | undefined)[] = [];
  // แบ่งวันอยู่ ขึ้นแถวใหม่ทุกวัน หัวข้อวันอยู่เหนือแถวแรกของวัน (BUGS ข้อ 1024) · ไม่แบ่ง ทั้งชั้นเป็นก้อนเดียวไม่มีหัวข้อ
  const day = (m: Movie | null) => (m ? dayOf(p.javMap?.[m.id]?.releaseDate) : "");
  const groups = p.byDay ? splitDays(items, day) : [{ day: "", items }];
  for (const g of groups)
    for (let i = 0; i < g.items.length; i += perRow) {
      rows.push(g.items.slice(i, i + perRow));
      days.push(i || !p.byDay ? undefined : { day: g.day, label: dayLabel(g.day), count: g.items.length });
    }
  return (
    <div
      ref={ref}
      className={"size-" + p.size}
      data-shelf
      data-javgrid
      style={{ "--bw": `${bw}px`, "--bh": `${bw / slot}px` } as React.CSSProperties}
    >
      <ShelfRows
        root={ref}
        rows={rows}
        per={perRow}
        days={days}
        wave={p.wave}
        selId={p.selId}
        rowH={bw / slot + 96}
        draw={(m, j) =>
          m ? (
            <JavBook
              key={m.id}
              m={m}
              slot={slot}
              multi={!!p.multi?.has(m.id)}
              sel={m.id === p.selId}
              {...shared}
              jav={p.javMap?.[m.id]}
              javNameMode={p.javNameMode}
              javFavActresses={p.javFavActresses}
            />
          ) : (
            <SkelBook key={"skel" + j} size={p.size} i={j} ratio={slot} w={bw} />
          )
        }
      />
    </div>
  );
}

/** ใต้ปก รหัสกับนักแสดง ดาว ค่าย ป้ายไฟล์ */
const JavBook = memo(function JavBook(p: BookProps & Omit<JavProps, "javMap"> & { slot: number; jav?: JavMeta }) {
  const { m, jav } = p;
  // ยังไม่มีข้อมูล ขึ้นรหัสที่แกะจากชื่อไฟล์แทนชื่อไฟล์ดิบ (BUGS ข้อ 583.6)
  const guessed = useGuessedCode(!jav?.code ? m.name + "." + m.ext : null);
  const names = jav?.actresses.length
    ? jav.actresses.map((a) => actressLabel(a, p.javNameMode ?? "romaji")).filter(Boolean)
    : [];
  const text = names.join(", "),
    fav = names.some((n) => isFavActress(p.javFavActresses, n));
  return (
    <BookCard
      {...p}
      fit={fitInSlot(m.coverAspect, p.slot)}
      name={
        <div className="bn1">
          <span className="javbn1">
            <span className={"javbn1-code" + (jav?.code || guessed ? " jcode" : "")}>
              <Hl text={jav?.code || guessed || m.name} used={p.used} />
            </span>
            {/* เรื่องที่มีข้อมูลแต่เว็บไม่บอกนักแสดงขึ้นขีด ชี้แล้วบอกเหตุผล · เรื่องที่ยังไม่ได้ดึงไม่ขึ้นอะไร (BUGS ข้อ 394.1 583.6) */}
            {!text && jav && (
              <span
                className="javbn1-act"
                style={{ color: "var(--txt3)", fontWeight: 400 }}
                title="เว็บไม่บอกชื่อนักแสดง หาเพิ่มได้จากเปิดเว็บหาข้อมูลในแผงขวา"
                data-jav-noact
              >
                —
              </span>
            )}
            {text && (
              <span className="javbn1-act" title={text}>
                {fav && <IcLike size={11} fill stroke={LIKE_PINK} />}
                <Hl text={text} used={p.used} />
              </span>
            )}
          </span>
        </div>
      }
      extra={
        <div className="javmeta-row">
          {jav?.studio ? (
            <span className="javmeta-studio" title={studioBoth(jav.studio)}>
              {studioName(jav.studio)}
            </span>
          ) : (
            <span className="javmeta-empty">ยังไม่มีข้อมูล</span>
          )}
          <SamplePill m={m} />
        </div>
      }
    />
  );
});
