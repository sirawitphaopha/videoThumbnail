/* ส่วนของหน้าคลังภาพ หัวหน้า รายชื่อเรื่องด้านซ้าย หัวกลุ่ม โครงจาง (BUGS ข้อ 202.2 · มอคอัป docs/mockups/gallery-pick.html)
   ช่องภาพอยู่ GalCell.tsx แถวของช่องอยู่ GalRows.tsx ปุ่มชนิดกับแถวกรองอยู่ GalKinds.tsx */
import { memo, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import CoverPeek from "../../components/CoverPeek";
import Dropdown from "../../components/Dropdown";
import { IbRows, IbSwap, IbTable, IcAdult, IcClock, IcFrames, IcGallery } from "../../components/icons";
import InfoTip from "../../components/InfoTip";
import SearchBox from "../../components/SearchBox";
import { Seg } from "../../components/ui";
import { thumbUrl } from "../../lib/api";
import { useNearRows } from "../../lib/nearRows";
import { usePageActive } from "../../lib/pageActive";
import { tip } from "../../lib/tips";
import {
  countText,
  NO_DATE,
  sizeText,
  type GalGroup,
  type GalLayout,
  type GalMovie,
  type GalSort,
  type KindCounts,
  type KindPick,
} from "./galleryCalc";
import { KindSeg, NarrowRow, type NarrowProps } from "./GalKinds";

type Option<T> = { value: T; label: ReactNode };
// ไอคอนหน้าปุ่มทุกปุ่มของหัวหน้า (BUGS ข้อ 203.33 "ใส่ icon เท่าที่ได้") ข้อความคงเดิม
const LAYOUTS: Option<GalLayout>[] = [
  {
    value: "side",
    label: (
      <>
        <IbRows size={14} />
        <span className="gallay">รายชื่อเรื่อง</span>
      </>
    ),
  },
  {
    value: "stack",
    label: (
      <>
        <IbTable size={14} />
        <span className="gallay">แยกตามเรื่อง</span>
      </>
    ),
  },
  {
    value: "date",
    label: (
      <>
        <IcClock size={14} />
        <span className="gallay">ตามวันที่เก็บ</span>
      </>
    ),
  },
];
// ขึ้นต้นด้วยคำว่า เรียง แบบปุ่มเรียงของชั้นวาง (BUGS ข้อ 203.28 "เขียนตั้งต้นว่า เรียง")
const SORTS: { value: GalSort; label: string }[] = [
  { value: "new", label: "เรียงล่าสุดก่อน" },
  { value: "old", label: "เรียงเก่าสุดก่อน" },
  { value: "time", label: "เรียงตามเวลาในหนัง" },
];

/** ช่องค้นหาบนแถบชื่อโปรแกรมตรงแนวกับปุ่มแถวล่าง วัดของจริงแบบชั้นวาง useTtlAlign
    (BUGS ข้อ 203.25 "เรียงให้ตรงงกัน" · 203.41 "เราบอกว่าอยู่เเนวปุ่ม นี่เกินมาทำไม") */
function useBarAlign(
  head: RefObject<HTMLElement | null>,
  bar: RefObject<HTMLElement | null>,
  slot: HTMLElement | null,
) {
  const active = usePageActive();
  useLayoutEffect(() => {
    const row = head.current,
      top = bar.current;
    if (!active || !slot || !row || !top) return;
    const fit = () => {
      const sort = row.querySelector<HTMLElement>("[data-gal-sortgrp]");
      if (!sort) return;
      // ปลายขวาตรงขอบไฮไลต์ของปุ่มแถวล่างที่อยู่ขวาสุดแต่ไม่เลยขอบแถบ (BUGS ข้อ 203.43 "ปลายปุ่มค้นหา ยังไม่ตรงเเนวกับกรอบไฮไลต์เลย")
      // วัดขอบจากช่องบนแถบชื่อ (คงที่) ไม่ใช่ตัวแถบที่ยื่นตามค่าที่ตั้ง ไม่งั้นวัดวนกันเองแล้วค้างที่ไม่ยื่น (BUGS ข้อ 203.43)
      const edge = slot.getBoundingClientRect().right,
        at = sort.getBoundingClientRect(),
        // ยื่นเลยขอบแถบได้ 10 จุด ไฮไลต์ปุ่มแยกตามเรื่องจบ 1139 แถบจบ 1134 · ปุ่มชนิดอยู่ซ้ายของตัวเรียง ไม่นับ (BUGS ข้อ 1494)
        ends = [at, ...[...row.querySelectorAll(".seg button")].map((b) => b.getBoundingClientRect())]
          .filter((r) => r.left >= at.left && r.right <= edge + 10)
          .map((r) => r.right),
        end = ends.length ? Math.max(...ends) : edge - 8,
        width = Math.round(end - at.left);
      top.style.setProperty("--gal-pr", `${Math.round(edge - end)}px`);
      if (width > 120) top.style.setProperty("--gal-sw", `${width}px`);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(row);
    ro.observe(slot);
    return () => ro.disconnect();
  }, [active, slot, head, bar]);
  return active;
}

type HeadProps = {
  adult: boolean;
  title: string;
  /** จำนวน ว่างคือยังอ่านรายการอยู่ */
  sub: string;
  layout: GalLayout;
  onLayout: (v: GalLayout) => void;
  kind: KindPick;
  onKind: (k: KindPick) => void;
  counts: KindCounts | null;
  narrow: NarrowProps;
  q: string;
  onQ: (v: string) => void;
  swapLabel: string;
  sort: GalSort;
  onSort: (v: GalSort) => void;
  sortWhy: string | undefined;
};
export function GalHead(p: HeadProps) {
  // ชื่อหน้ากับช่องค้นหาขึ้นแถบชื่อโปรแกรมตอนหน้าคลังภาพเปิดอยู่ แบบหน้าชั้นวางกับหน้าเฟรม (BUGS ข้อ 203.21 "ย้ายเฉพาะค้นหา เเละชื่อไฟล์ไปที่บาร์")
  const [slot] = useState(() => document.querySelector<HTMLElement>("[data-ttl-slot]"));
  const head = useRef<HTMLDivElement>(null),
    bar = useRef<HTMLDivElement>(null),
    active = useBarAlign(head, bar, slot),
    Icon = p.adult ? IcAdult : IcGallery;
  return (
    <div ref={head} className="galhead" data-gal-head>
      {/* โครงเดียวกับแถบบนของชั้นวาง (topbar shelf-ttl) ช่องค้นหาพื้นชมพูตรงแนวเดียวกัน (BUGS ข้อ 203.22 "ทำให้เหมือนกัน") */}
      {active &&
        slot &&
        createPortal(
          <div ref={bar} className="topbar shelf-ttl galbar" data-gal-bar>
            <div className="tbleft">
              <span className="path galttl">
                <Icon size={16} />
                <span className="galttl-t" data-gal-title>
                  {p.title}
                </span>
                {p.sub ? (
                  <span className="small" data-gal-sub>
                    {p.sub}
                  </span>
                ) : (
                  <span className="skel galsubskel" data-gal-subskel />
                )}
              </span>
            </div>
            <SearchBox
              value={p.q}
              onChange={p.onQ}
              placeholder="ค้นชื่อเรื่อง"
              label="ค้นชื่อเรื่อง"
              swapLabel={p.swapLabel}
              width="100%"
            />
          </div>,
          slot,
        )}
      <div className="galrow">
        {/* แถวแรก ดูชนิดไหน เรียงยังไง หน้าแบบไหน · แถวสองกรองให้แคบลง (BUGS ข้อ 1481 1481.1) */}
        <KindSeg adult={p.adult} kind={p.kind} onKind={p.onKind} counts={p.counts} />
        <span className="galspace" />
        <div className="gdiv" data-gal-sortgrp>
          <Dropdown
            label="เรียงภาพ"
            icon={<IbSwap size={14} />}
            options={SORTS}
            value={p.sortWhy ? "time" : p.sort}
            onChange={p.onSort}
            disabled={p.sortWhy}
          />
        </div>
        <Seg label="แบบหน้า" options={LAYOUTS} value={p.layout} onChange={p.onLayout} />
      </div>
      <NarrowRow {...p.narrow} />
    </div>
  );
}

/** ปกในไฟล์ก่อน ไม่มีใช้ปกที่จับคู่ไว้ ปกตั้งก่อนเพราะช่องเป็นแนวตั้ง (BUGS ข้อ 1483) */
function Poster({ m }: { m: GalMovie }) {
  const { linked } = m,
    pair = linked?.find((c) => c.orient === "tall") ?? linked?.[0],
    src = thumbUrl(m.thumb ?? pair?.thumb ?? null);
  if (src) return <img className="galposter" src={src} alt="" draggable={false} />;
  return <span className="galposter galnopost" />;
}

/** หัวกลุ่ม · กลุ่มของเรื่องมีปก ตัวนับ และปุ่มไปหน้าเฟรม */
type GroupProps = { g: GalGroup; onGrabPage: (movie: string, id: string) => void };
export function GroupHead({ g, onGrabPage }: GroupProps) {
  const { m } = g;
  return (
    <div className={"galgh" + (m ? " film" : "")}>
      {m && <Poster m={m} />}
      <b className="galgname">{g.title}</b>
      <span className="small">{m ? countText(g.items) : sizeText(g.items)}</span>
      {g.title === NO_DATE && <InfoTip title="ภาพที่เก็บก่อนโปรแกรมจดวันที่คืออะไร" tip={tip("GalleryParts.inline")} />}
      <span className="galspace" />
      {m?.id && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => onGrabPage(m.path, m.id!)}
          data-gal-grabpage
        >
          <IcFrames size={15} />
          ไปหน้าเฟรม
        </button>
      )}
    </div>
  );
}

const listRows = (root: HTMLElement) => root.children;
/** รายชื่อเรื่องด้านซ้ายของแบบรายชื่อเรื่อง · ข้อแรกคือทุกเรื่อง ไม่เหลือเรื่องไหนเลยไม่มีให้เลือก · วาดเฉพาะแถวใกล้จอ */
type ListProps = { groups: GalGroup[]; sel: string; onSel: (k: string) => void };
export const GalList = memo(function GalList({ groups, sel, onSel }: ListProps) {
  const root = useRef<HTMLDivElement>(null),
    [a, b] = useNearRows(root, groups.length + 1, 20, listRows),
    /** ปกใหญ่ข้างแถวที่ชี้ ตัวเดียวกับรายการเปิดล่าสุด (BUGS ข้อ 1486) */
    [peek, setPeek] = useState<{ src: string; anchor: DOMRect } | null>(null);
  const over = (e: React.MouseEvent) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>(".galitem"),
      src = row?.querySelector("img")?.src;
    if (!row || !src) setPeek(null);
    else if (peek?.src !== src) setPeek({ src, anchor: row.getBoundingClientRect() });
  };
  const all = groups.flatMap((g) => g.items);
  return (
    <aside
      className="gallist"
      onMouseOver={over}
      onMouseLeave={() => setPeek(null)}
      onWheel={() => setPeek(null)}
      data-gal-list
    >
      {peek && <CoverPeek src={peek.src} anchor={peek.anchor} right />}
      <div ref={root} className="galnames">
        {!!all.length && (
          <button
            type="button"
            className={"galitem" + (sel === "" ? " on" : "")}
            onClick={() => onSel("")}
            data-gal-item=""
          >
            <span className="galposter galall">
              <IcGallery size={16} />
            </span>
            <span className="galit">
              <b>ทุกเรื่อง</b>
              <span className="small">{sizeText(all)}</span>
            </span>
          </button>
        )}
        {groups.map((g, i) => (
          <button
            key={g.key}
            type="button"
            className={"galitem" + (sel === g.key ? " on" : "")}
            onClick={() => onSel(g.key)}
            data-gal-item={g.key}
          >
            {i + 1 >= a && i + 1 < b && (
              <>
                {g.m && <Poster m={g.m} />}
                <span className="galit">
                  <b>{g.title}</b>
                  <span className="small">{countText(g.items)}</span>
                </span>
              </>
            )}
          </button>
        ))}
      </div>
    </aside>
  );
});

/** โครงจางของรายชื่อเรื่องตอนอ่านรายการ */
export const GalListSkel = () => (
  <aside className="gallist" data-gal-list>
    {Array.from({ length: 6 }, (_, i) => (
      <div key={i} className="galitem galskel">
        <span className="galposter skel" />
        <span className="galit">
          <span className="skel galbar1" />
          <span className="skel galbar2" />
        </span>
      </div>
    ))}
  </aside>
);

/** โครงจางตอนอ่านรายการภาพ รูปร่างเหมือนช่องภาพจริง (สกิล loading-skeleton) */
export const GalSkel = ({ n = 12 }: { n?: number }) => (
  <div className="galgrid" data-gal-skel>
    {Array.from({ length: n }, (_, i) => (
      <span key={i} className="gcell galskel">
        <span className="gimg galimg">
          <span className="gwait" />
        </span>
        <span className="gcap">
          <span className="skel galmk" />
          <span className="skel galmk" />
          <span className="skel galbar3" />
          <span className="skel galbar3" />
        </span>
      </span>
    ))}
  </div>
);
