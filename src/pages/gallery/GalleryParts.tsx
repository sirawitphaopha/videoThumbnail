/* ส่วนของหน้าคลังภาพ ช่องภาพ ตารางภาพ หัวหน้า รายชื่อเรื่องด้านซ้าย โครงจาง (BUGS ข้อ 202.2 · มอคอัป docs/mockups/gallery-pick.html)
   ช่องภาพใช้คลาสเดียวกับแท็บเฟรมที่ชอบของหน้าเฟรม (.gcell .gimg .gcap .gmark) ภาพมุมเหลี่ยม */
import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import SearchBox from "../../components/SearchBox";
import { usePageActive } from "../../lib/pageActive";
import Dropdown from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { Seg } from "../../components/ui";
import { IbRows, IbSave, IbSwap, IbTable, IcClock, IcFrames, IcGallery, IcLike, LIKE_PINK } from "../../components/icons";
import { thumbUrl, type Movie } from "../../lib/api";
import { clock } from "../framegrab/grabCalc";
import { useThumb } from "./galleryThumbs";
import { countText, NO_DATE, type GalFilter, type GalGroup, type GalItem, type GalLayout, type GalSort } from "./galleryCalc";

const n2 = (v: number) => v.toLocaleString("en-US");
/** ชื่อเรื่องตัดปีท้ายชื่อออก ใช้ใต้ภาพในแบบเรียงตามวันที่ ที่แคบ */
const shortName = (s: string) => s.replace(/\s*\(\d{4}\)$/, "");

export type CellEv = { onOpen: (it: GalItem, rect: DOMRect) => void; onMenu: (e: React.MouseEvent, it: GalItem) => void };

export function GalCell({ it, withName, ev }: { it: GalItem; withName: boolean; ev: CellEv }) {
  const th = useThumb(it);
  return (
    <button type="button" className="gcell" data-gal-cell={it.key} onClick={(e) => ev.onOpen(it, (e.currentTarget.querySelector(".gimg") as HTMLElement).getBoundingClientRect())}
      onContextMenu={(e) => { e.preventDefault(); ev.onMenu(e, it); }}>
      <span ref={th.ref} className="gimg galimg" style={{ aspectRatio: "16 / 9" }}>
        {th.src ? <img src={th.src} alt="" draggable={false} /> : th.failed ? <span className="galfail small" data-gal-fail>ดึงภาพไม่ได้</span> : <span className="gwait" />}
      </span>
      {/* ป้ายหัวใจกับบันทึกแล้วอยู่ใต้ภาพ ไม่ลอยทับภาพ (BUGS ข้อ 203.19 "เอาหัวใจเเละปุ่มเขียวออก มันบัง ไปหาที่ใส่ ใต้รูปภาพก็ได้") */}
      <span className="gcap">
        {/* ช่องคงที่ทุกภาพ หัวใจ | บันทึก | เวลาหรือชื่อเรื่อง | เลขเฟรมชิดขวา ช่องที่ไม่มีเว้นว่าง ของทุกภาพตรงแนวกัน (BUGS ข้อ 203.37)
            บันทึกแล้วใช้ไอคอนบันทึกสีเขียว ไฟล์หายสีส้ม (ข้อ 203.34 "เอาเป็น icon ที่สื่อถึงการบันทึก เเละให้มันสีเขียว") */}
        <span className="galmk">{it.liked ? <span title="กดหัวใจไว้" data-gal-liked><IcLike size={13} fill stroke={LIKE_PINK} /></span>
          : <span className="galmk-off" title="ยังไม่ได้กดหัวใจ" data-gal-noliked><IcLike size={13} /></span>}</span>
        <span className="galmk">{it.saved && (it.saved.exists ? <span className="saved" title={`บันทึกแล้ว ${it.saved.path}`} data-gal-saved><IbSave size={13} stroke="seagreen" /></span>
          : <span className="lost" title={`ไฟล์ที่บันทึกไว้หายไปแล้ว ${it.saved.path}`} aria-label="ไฟล์หาย" data-gal-lost><IbSave size={13} stroke="#c4610a" /></span>)}
          {!it.saved && <span className="galmk-off" title="ยังไม่ได้บันทึกเป็นไฟล์" data-gal-nosaved><IbSave size={13} /></span>}</span>
        {withName ? <><b className="galname">{shortName(it.m.name)}</b><span>{it.ms >= 0 ? clock(it.ms, false) : `เฟรม ${n2(it.n)}`}</span></>
          : <><b>{it.ms >= 0 ? clock(it.ms) : ""}</b><span>{`เฟรม ${n2(it.n)}`}</span></>}
      </span>
    </button>
  );
}

export const GalGrid = ({ items, withName, ev }: { items: GalItem[]; withName: boolean; ev: CellEv }) => (
  <div className="galgrid">{items.map((it) => <GalCell key={it.key} it={it} withName={withName} ev={ev} />)}</div>
);

const Poster = ({ m, w }: { m: Movie; w: number }) => { const src = thumbUrl(m.thumb); return src ? <img className="galposter" src={src} alt="" style={{ width: w }} draggable={false} /> : <span className="galposter galnopost" style={{ width: w }} />; };

/** กลุ่มภาพพร้อมหัวกลุ่ม · กลุ่มของเรื่องมีปก ตัวนับ และปุ่มไปหน้าเฟรม */
export function GalSection({ g, withName, ev, onGrabPage }: { g: GalGroup; withName: boolean; ev: CellEv; onGrabPage: (m: Movie) => void }) {
  return (
    <section className="galgroup" data-gal-group={g.key}>
      <div className="galgh">
        {g.m && <Poster m={g.m} w={30} />}
        <b className="galgname">{g.title}</b>
        <span className="small">{g.m ? countText(g.items) : `${n2(g.items.length)} ภาพ`}</span>
        {g.title === NO_DATE && <InfoTip title="ภาพที่เก็บก่อนโปรแกรมจดวันที่คืออะไร" tip={{ w: "โปรแกรมเริ่มจดวันที่ตอนกดหัวใจหรือบันทึกภาพในรุ่นหลังจากนี้ ภาพที่เก็บไว้ก่อนหน้านั้นไม่มีวันที่ จึงรวมไว้ในกลุ่มนี้ เรียงตามชื่อเรื่องแล้วตามเวลาในหนัง" }} />}
        <span style={{ flex: 1 }} />
        {g.m && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onGrabPage(g.m!)} data-gal-grabpage><IcFrames size={15} />ไปหน้าเฟรม</button>}
      </div>
      <GalGrid items={g.items} withName={withName} ev={ev} />
    </section>
  );
}

// ไอคอนหน้าปุ่มทุกปุ่มของหัวหน้า (BUGS ข้อ 203.33 "ใส่ icon เท่าที่ได้") ข้อความคงเดิม
const LAYOUTS: { value: GalLayout; label: React.ReactNode }[] = [{ value: "side", label: <><IbRows size={14} />รายชื่อเรื่อง</> }, { value: "stack", label: <><IbTable size={14} />แยกตามเรื่อง</> }, { value: "date", label: <><IcClock size={14} />ตามวันที่เก็บ</> }];
const FILTERS: { value: GalFilter; label: React.ReactNode }[] = [{ value: "all", label: <><IcGallery size={14} />ทั้งหมด</> }, { value: "like", label: <><IcLike size={14} />หัวใจ</> }, { value: "saved", label: <><IbSave size={14} />บันทึกแล้ว</> }];
// ขึ้นต้นด้วยคำว่า เรียง แบบปุ่มเรียงของชั้นวาง (BUGS ข้อ 203.28 "เขียนตั้งต้นว่า เรียง")
const SORTS: { value: GalSort; label: string }[] = [{ value: "new", label: "เรียงล่าสุดก่อน" }, { value: "old", label: "เรียงเก่าสุดก่อน" }, { value: "time", label: "เรียงตามเวลาในหนัง" }];

export function GalHead(p: { title: string; sub: string; layout: GalLayout; onLayout: (v: GalLayout) => void; filter: GalFilter; onFilter: (v: GalFilter) => void;
  q: string; onQ: (v: string) => void; swapLabel: string; sort: GalSort; onSort: (v: GalSort) => void; sortWhy: string | undefined }) {
  // ชื่อหน้ากับช่องค้นหาขึ้นแถบชื่อโปรแกรมตอนหน้าคลังภาพเปิดอยู่ แบบหน้าชั้นวางกับหน้าเฟรม (BUGS ข้อ 203.21 "ย้ายเฉพาะค้นหา เเละชื่อไฟล์ไปที่บาร์")
  const active = usePageActive();
  const [ttl, setTtl] = useState<HTMLElement | null>(null);
  useEffect(() => { setTtl(document.querySelector<HTMLElement>("[data-ttl-slot]")); }, []);
  // ขอบซ้ายช่องค้นหาตรงขอบซ้ายกลุ่มตัวเรียงแถวล่าง ยาวถึงขวาสุด อยู่ในแนวปุ่ม วัดของจริงแบบชั้นวาง useTtlAlign (BUGS ข้อ 203.25 "เรียงให้ตรงงกัน" · 203.41 "เราบอกว่าอยู่เเนวปุ่ม นี่เกินมาทำไม")
  useLayoutEffect(() => {
    if (!active || !ttl) return;
    const fit = () => {
      const bar = ttl.querySelector<HTMLElement>("[data-gal-bar]"), sort = document.querySelector<HTMLElement>("[data-gal-head] [data-gal-sortgrp]");
      const search = bar?.querySelector<HTMLElement>(".search");
      if (!bar || !sort || !search) return;
      // ปลายขวาตรงขอบไฮไลต์ของปุ่มแถวล่างที่อยู่ขวาสุดแต่ไม่เลยขอบแถบ (BUGS ข้อ 203.43 "ปลายปุ่มค้นหา ยังไม่ตรงเเนวกับกรอบไฮไลต์เลย")
      // วัดขอบจากช่องบนแถบชื่อ (คงที่) ไม่ใช่ตัวแถบที่ยื่นตามค่าที่ตั้ง ไม่งั้นวัดวนกันเองแล้วค้างที่ไม่ยื่น (BUGS ข้อ 203.43)
      const barR = ttl.getBoundingClientRect().right;
      const ends = [...document.querySelectorAll<HTMLElement>("[data-gal-head] .seg button")].map((b) => b.getBoundingClientRect().right).filter((r) => r <= barR + 10); // ยื่นเลยขอบแถบได้ 10 จุด ไฮไลต์ปุ่มแยกตามเรื่องจบ 1139 แถบจบ 1134
      const end = ends.length ? Math.max(...ends) : barR - 8;
      bar.style.setProperty("--gal-pr", `${Math.round(barR - end)}px`);
      const w = Math.round(end - sort.getBoundingClientRect().left);
      if (w > 120) bar.style.setProperty("--gal-sw", `${w}px`);
    };
    fit();
    const ro = new ResizeObserver(fit);
    const head = document.querySelector("[data-gal-head]"); if (head) ro.observe(head);
    ro.observe(ttl);
    return () => ro.disconnect();
  }, [active, ttl]);
  return (
    <div className="galhead" data-gal-head>
      {/* โครงเดียวกับแถบบนของชั้นวาง (topbar shelf-ttl) ช่องค้นหาพื้นชมพูตรงแนวเดียวกัน (BUGS ข้อ 203.22 "ทำให้เหมือนกัน") */}
      {active && ttl && createPortal(<div className="topbar shelf-ttl galbar" data-gal-bar>
        <div className="tbleft"><span className="path galttl"><IcGallery size={16} /><span className="galttl-t" data-gal-title>{p.title}</span>{p.sub ? <span className="small" data-gal-sub>{p.sub}</span> : <span className="skel" style={{ width: 120, height: 12, alignSelf: "center" }} data-gal-subskel />}</span></div>
        <SearchBox value={p.q} onChange={p.onQ} placeholder="ค้นชื่อเรื่อง" label="ค้นชื่อเรื่อง" swapLabel={p.swapLabel} width="100%" />
      </div>, ttl)}
      <div className="galrow">
        {/* แถวเตี้ยเหลือตัวกรอง ตัวเรียง ปุ่มแบบหน้า (BUGS ข้อ 203.18 203.20) */}
        <Seg label="กรองภาพ" options={FILTERS} value={p.filter} onChange={p.onFilter} />
        <span style={{ flex: 1 }} />
        <div className="gdiv" data-gal-sortgrp><Dropdown label="เรียงภาพ" icon={<IbSwap size={14} />} options={SORTS} value={p.sortWhy ? "time" : p.sort} onChange={p.onSort} disabled={p.sortWhy} /></div>
        <Seg label="แบบหน้า" options={LAYOUTS} value={p.layout} onChange={p.onLayout} />
      </div>
    </div>
  );
}

/** รายชื่อเรื่องด้านซ้ายของแบบรายชื่อเรื่อง · ข้อแรกคือทุกเรื่อง */
export function GalList({ groups, total, sel, onSel }: { groups: GalGroup[]; total: number; sel: string; onSel: (k: string) => void }) {
  return (
    <aside className="gallist" data-gal-list>
      <button type="button" className={"galitem" + (sel === "" ? " on" : "")} onClick={() => onSel("")} data-gal-item="">
        <span className="galposter galall" style={{ width: 30 }}><IcGallery size={16} /></span>
        <span className="galit"><b>ทุกเรื่อง</b><span className="small">{n2(total)} ภาพ</span></span>
      </button>
      {groups.map((g) => (
        <button key={g.key} type="button" className={"galitem" + (sel === g.key ? " on" : "")} onClick={() => onSel(g.key)} data-gal-item={g.key}>
          {g.m && <Poster m={g.m} w={30} />}
          <span className="galit"><b>{g.title}</b><span className="small">{countText(g.items)}</span></span>
        </button>
      ))}
    </aside>
  );
}

/** โครงจางตอนอ่านรายการภาพ รูปร่างเหมือนช่องภาพจริง (สกิล loading-skeleton) */
export const GalSkel = ({ n = 12 }: { n?: number }) => (
  <div className="galgrid" data-gal-skel>{Array.from({ length: n }, (_, i) => <span key={i} className="gcell galskel"><span className="gimg" style={{ aspectRatio: "16 / 9" }}><span className="gwait" /></span><span className="gcap"><b className="skel" style={{ width: 70, height: 10 }} /><span className="skel" style={{ width: 54, height: 10 }} /></span></span>)}</div>
);
