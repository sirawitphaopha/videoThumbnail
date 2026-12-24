/* หน้าคู่มือแบบใช้ร่วมกัน รายชื่อเล่มอยู่ซ้าย หัวข้ออยู่ขวา ค้นได้ทุกเล่มพร้อมกัน (แผน encode ชั้น 3.1)
   ยกโครงจากคู่มือ MediaInfo (BUGS ข้อ 1038.2 1038.4) ใช้เส้นแบ่งกับปุ่มหมวดของหน้าตั้งค่า
   มาจากปุ่มของค่าไหน เลื่อนไปหัวข้อนั้นแล้วสว่างวาบหนึ่งครั้ง */
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { findIn, type GuideBook, type GuideItem, type GuidePart } from "../../lib/encode/guide";
import { holdRow, useNearRows } from "../../lib/nearRows";
import { scrollQuiet } from "../ovbar/ovCalc";
import SearchBox from "../SearchBox";
import { IbRange, IbResample, IbTick, IbTools, IcClose, IcFile, IcFrames, IcGraph, IcLink, IcSearch } from "../icons";
import { IcBox, IcNothing, IcWarn } from "../icons/encode";
import { IcCodec, IcTag } from "../icons/guide";
import { Phr, Skel } from "../ui";
import "../../styles/guide.css";

/** คำขอเปิดตรงหัวข้อ · key ค่าของ keyOf n เลขคำขอ กดหัวข้อเดิมซ้ำก็เลื่อนไปหา */
export type GuideAsk = { book: string; key: string | null; n: number };
type Icon = typeof IcFile;

type Props = {
  /** ชื่อหน้า ใช้เป็นตัวหาของตัวตรวจด้วย */
  id: string;
  title: string;
  /** ประโยคใต้ชื่อหน้า total จำนวนหัวข้อทุกเล่ม */
  lead: (total: number) => string;
  searchLabel: string;
  /** null ระหว่างโหลดครั้งแรก */
  books: GuideBook[] | null;
  /** กลุ่มของรายชื่อซ้าย ไม่มีชื่อกลุ่มคือไม่ขึ้นหัว */
  shelves: { title: string; Mark?: Icon; ids: string[] }[];
  icons: Record<string, Icon>;
  partIcon: (p: GuidePart, book: string) => ReactNode;
  ask: GuideAsk | null;
  /** หัวข้อเดียวกันมีชื่อซ้ำได้ หน้าที่ต่างกันใช้ตัวหาคนละแบบ */
  keyOf?: (i: GuideItem) => string;
  /** ป้ายใต้ชื่อหัวข้อ เช่นค่าของไฟล์ที่เปิดอยู่ */
  badge?: (i: GuideItem) => ReactNode;
  children?: ReactNode;
};

/** ไม่เกินเท่านี้วาดครบ เกินแล้ววาดเฉพาะแถวใกล้จอ */
const DRAW_ALL = 100;
const nameOf = (i: GuideItem) => i.k;
const sizeOf = (b: GuideBook) => b.parts.reduce((n, p) => n + p.items.length, 0);
/** ลำดับของหัวข้อแรกในแต่ละบท นับต่อกันทุกเล่มที่แสดงอยู่ */
function startsOf(books: GuideBook[]): Map<GuidePart, number> {
  const first = new Map<GuidePart, number>();
  let n = 0;
  for (const p of books.flatMap((b) => b.parts)) {
    first.set(p, n);
    n += p.items.length;
  }
  return first;
}

export default function GuidePage(props: Props) {
  const { id, title, lead, searchLabel, books, shelves, icons, partIcon, ask, keyOf = nameOf, badge, children } = props;
  const [cur, setCur] = useState(shelves[0]?.ids[0] ?? ""),
    [q, setQ] = useState(""),
    [seen, setSeen] = useState(0);
  const root = useRef<HTMLDivElement>(null),
    list = useRef<HTMLDivElement>(null);
  // คำขอใหม่ เปลี่ยนเล่มให้ก่อนวาด
  if (ask && ask.n !== seen) {
    setSeen(ask.n);
    setCur(ask.book);
    setQ("");
  }
  const finding = q.trim() !== "",
    shown = useMemo(
      () => (!books ? [] : finding ? findIn(books, q) : books.filter((b) => b.id === cur)),
      [books, cur, finding, q],
    ),
    starts = startsOf(shown),
    count = shown.reduce((n, b) => n + sizeOf(b), 0),
    near = useNearRows(list, count, 30, (r) => r.querySelectorAll("[data-wk]")),
    [from, to] = count > DRAW_ALL ? near : [0, count];
  useLayoutEffect(() => {
    const page = root.current;
    if (!page || !books) return;
    const el = ask?.key
      ? [...page.querySelectorAll<HTMLElement>("[data-wk]")].find((x) => x.dataset.wk === ask.key)
      : null;
    if (!el) {
      scrollQuiet(page, 0);
      return;
    }
    el.removeAttribute("data-flash");
    void el.offsetWidth;
    el.setAttribute("data-flash", "");
    // เว้นที่ให้หัวหน้าที่ลอยอยู่ด้านบน
    return holdRow(page, el, 44);
  }, [seen, books]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = (book: string) => {
    setCur(book);
    setQ("");
    if (root.current) scrollQuiet(root.current, 0);
  };
  return (
    <div className="pagewrap" ref={root} data-guide={id}>
      <div className="setpage">
        <nav className="setnav wk-nav" aria-label={`รายชื่อเล่มของ${title}`}>
          <div className="setnav-in">
            <SearchBox value={q} onChange={setQ} width="100%" placeholder="ค้นทุกเล่ม" label={searchLabel} />
            {shelves.map((s) => (
              <div className="wk-list" key={s.title || s.ids[0]}>
                {s.title && (
                  <h5 className="wk-shelf">
                    {s.Mark && <s.Mark size={14} />}
                    {s.title}
                  </h5>
                )}
                {s.ids.map((bookId) => {
                  const book = books?.find((b) => b.id === bookId),
                    on = !finding && bookId === cur;
                  return (
                    <button
                      key={bookId}
                      type="button"
                      className={"setnav-b" + (on ? " on" : "")}
                      aria-current={on ? "true" : undefined}
                      disabled={!book}
                      data-wg={bookId}
                      onClick={() => open(bookId)}
                    >
                      <BookMark icons={icons} id={bookId} />
                      <span>{book?.label ?? bookId}</span>
                      {book && <small>{sizeOf(book)}</small>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </nav>
        <div className="setwrap">
          <div className="setcard wk" ref={list}>
            <h3>{title}</h3>
            <div className="small">
              <Phr>{lead(books?.reduce((n, b) => n + sizeOf(b), 0) ?? 0)}</Phr>
            </div>
            {children}
            {!books && <Skel w="100%" h={420} r={12} />}
            {books && !shown.length && (
              <div className="small wk-none" data-wk-none>
                <IcSearch size={18} />
                ไม่พบหัวข้อที่ค้น ลองคำสั้นลงหรือชื่อค่าในคำสั่ง
              </div>
            )}
            {shown.map((b) => (
              <section className={"wk-sec" + (b.words ? " words" : "")} key={b.id} data-wsec={b.id}>
                <h4>
                  <BookMark icons={icons} id={b.id} />
                  {b.label}
                </h4>
                <div className="small">
                  <Phr>{b.intro}</Phr>
                </div>
                {b.parts.map((p) => (
                  <div className="wk-part" key={p.title} data-wpart={p.title}>
                    {p.title && (
                      <h5>
                        {partIcon(p, b.id)}
                        {p.title}
                      </h5>
                    )}
                    {p.items.map((i, n) => {
                      const key = keyOf(i),
                        at = (starts.get(p) ?? 0) + n,
                        near = at >= from && at < to;
                      return (
                        <article key={key} className="wk-i" data-wk={key} data-far={near ? undefined : ""}>
                          {near && <Item i={i} badge={badge?.(i)} />}
                        </article>
                      );
                    })}
                  </div>
                ))}
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** เล่มที่ยังไม่มีไอคอนของตัวเองได้ไอคอนกลาง ไม่ว่าง */
function BookMark({ icons, id }: { icons: Record<string, Icon>; id: string }) {
  const Mark = icons[id] ?? IcFile;
  return <Mark size={18} />;
}

/** ค่าที่มี : คั่นตัวเลข เช่น 1:0:0 และขนาดภาพ เช่น 1920 × 1080 ห้ามขาดกลางตอนตัดบรรทัด */
const Txt = ({ s }: { s: string }) =>
  s.split(/(\d+(?::-?[\d.]+)+|\d+ × \d+)/).map((x, i) =>
    i % 2 ? (
      <span key={i} className="nobr">
        {x}
      </span>
    ) : (
      <Phr key={i}>{x}</Phr>
    ),
  );

/** ป้ายข้อมูลใต้คำอธิบาย ชื่อเดียวกันใช้ไอคอนเดียวกันทุกเล่ม */
const FACT: Record<string, ReactNode> = {
  รับ: <IbRange size={12} />,
  ไม่ตั้งใช้: <IcNothing size={12} />,
  มีผลเมื่อเปิด: <IcLink size={12} />,
  ใช้กับ: <IcCodec size={12} />,
  "ชื่อใน ffmpeg": <IcTag size={12} />,
  ภาพ: <IcFrames size={12} />,
  ขนาดภาพ: <IbResample size={12} />,
  กล่องไฟล์: <IcBox size={12} />,
  เสียง: <IcGraph size={12} />,
};
/** บรรทัดย่อยที่มีเครื่องหมายนำหน้า ข้อดี ข้อเสีย ปรับยังไง ปรับไม่ได้เพราะอะไร */
const Mark = ({ kind, icon, children }: { kind: "pro" | "con" | "how" | "no"; icon: ReactNode; children: string }) => (
  <div className={`small wk-m ${kind}`} data-wk-m={kind}>
    {icon}
    <span>
      <Txt s={children} />
    </span>
  </div>
);
const Sides = ({ pro, con }: { pro?: string; con?: string }) => (
  <>
    {pro && (
      <Mark kind="pro" icon={<IbTick size={13} />}>
        {pro}
      </Mark>
    )}
    {con && (
      <Mark kind="con" icon={<IcClose size={12} />}>
        {con}
      </Mark>
    )}
  </>
);

/** แถวไกลจอเป็นชิ้นเดิมที่ยังไม่มีของข้างใน หน้าที่กำลังเลื่อนไปหาแถวนี้จึงตามต่อได้ (BUGS ข้อ 1096) */
function Item({ i, badge }: { i: GuideItem; badge?: ReactNode }) {
  return (
    <>
      <div className="wk-k">
        <b>{i.k}</b>
        {badge}
      </div>
      <div>
        {i.w && <Txt s={i.w} />}
        {i.v && (
          <dl className="wk-v">
            {i.v.map(([value, what, pro, con]) => (
              <div key={value}>
                <dt>{value}</dt>
                <dd>
                  <Txt s={what} />
                  <Sides pro={pro} con={con} />
                </dd>
              </div>
            ))}
          </dl>
        )}
        <Sides pro={i.pro} con={i.con} />
        {i.t && (
          <Mark kind="how" icon={<IbTools size={13} />}>
            {i.t}
          </Mark>
        )}
        {i.facts && (
          <dl className="wk-facts">
            {i.facts.map(([name, value]) => (
              <div key={name}>
                <dt>
                  {FACT[name]}
                  {name}
                </dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {i.no && (
          <Mark kind="no" icon={<IcWarn size={13} />}>
            {i.no}
          </Mark>
        )}
      </div>
    </>
  );
}
