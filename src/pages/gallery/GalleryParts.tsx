/* ส่วนของหน้าคลังภาพ ช่องภาพ ตารางภาพ หัวหน้า รายชื่อเรื่องด้านซ้าย โครงจาง (BUGS ข้อ 202.2 · มอคอัป docs/mockups/gallery-pick.html)
   ช่องภาพใช้คลาสเดียวกับแท็บเฟรมที่ชอบของหน้าเฟรม (.gcell .gimg .gcap .gmark) ภาพมุมเหลี่ยม */
import SearchBox from "../../components/SearchBox";
import Dropdown from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { Seg } from "../../components/ui";
import { IbTick, IcFrames, IcGallery, IcLike } from "../../components/icons";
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
      <span className="gcap">
        {withName ? <><b className="galname">{shortName(it.m.name)}</b><span>{it.ms >= 0 ? clock(it.ms, false) : `เฟรม ${n2(it.n)}`}</span></>
          : <><b>{it.ms >= 0 ? clock(it.ms) : `เฟรม ${n2(it.n)}`}</b><span>{it.ms >= 0 ? `เฟรม ${n2(it.n)}` : ""}</span></>}
      </span>
      {it.liked && <span className="gmark like" title="กดหัวใจไว้" data-gal-liked><IcLike size={13} fill stroke="#fff" /></span>}
      {it.saved && (it.saved.exists ? <span className="gmark saved" title={`บันทึกแล้ว ${it.saved.path}`} data-gal-saved><IbTick size={12} stroke="#fff" /></span>
        : <span className="gmark lost" title={`ไฟล์ที่บันทึกไว้หายไปแล้ว ${it.saved.path}`} data-gal-lost>ไฟล์หาย</span>)}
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

const LAYOUTS: { value: GalLayout; label: string }[] = [{ value: "side", label: "รายชื่อเรื่อง" }, { value: "stack", label: "แยกตามเรื่อง" }, { value: "date", label: "ตามวันที่เก็บ" }];
const FILTERS: { value: GalFilter; label: string }[] = [{ value: "all", label: "ทั้งหมด" }, { value: "like", label: "หัวใจ" }, { value: "saved", label: "บันทึกแล้ว" }];
const SORTS: { value: GalSort; label: string }[] = [{ value: "new", label: "ล่าสุดก่อน" }, { value: "old", label: "เก่าสุดก่อน" }, { value: "time", label: "ตามเวลาในหนัง" }];

export function GalHead(p: { title: string; sub: string; layout: GalLayout; onLayout: (v: GalLayout) => void; filter: GalFilter; onFilter: (v: GalFilter) => void;
  q: string; onQ: (v: string) => void; swapLabel: string; sort: GalSort; onSort: (v: GalSort) => void; sortWhy: string | undefined }) {
  return (
    <div className="galhead" data-gal-head>
      <div className="galrow">
        <div className="galttl"><span className="galttl-t" data-gal-title>{p.title}</span>{p.sub ? <span className="small" data-gal-sub>{p.sub}</span> : <span className="skel" style={{ width: 120, height: 12, alignSelf: "center" }} data-gal-subskel />}</div>
        <Seg label="แบบหน้า" options={LAYOUTS} value={p.layout} onChange={p.onLayout} />
      </div>
      <div className="galrow">
        <Seg label="กรองภาพ" options={FILTERS} value={p.filter} onChange={p.onFilter} />
        <SearchBox value={p.q} onChange={p.onQ} placeholder="ค้นชื่อเรื่อง" label="ค้นชื่อเรื่อง" swapLabel={p.swapLabel} width={220} />
        <span style={{ flex: 1 }} />
        <Dropdown label="เรียงภาพ" options={SORTS} value={p.sortWhy ? "time" : p.sort} onChange={p.onSort} disabled={p.sortWhy} />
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
