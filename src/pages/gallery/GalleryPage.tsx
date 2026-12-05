/* หน้าคลังภาพ รวมเฟรมที่กดหัวใจกับเฟรมที่บันทึกของทุกเรื่องบนชั้นวาง (BUGS ข้อ 191 · 202.2 · มอคอัป docs/mockups/gallery-pick.html)
   พี่กันเคาะ 1 ธ.ค. 2569 ทำทั้งสามแบบ สลับแบบได้ในหน้า เปิดมาเป็นแบบรายชื่อเรื่องด้านซ้าย จำแบบที่เลือกไว้ในเครื่อง
   แบบรายชื่อเรื่อง เลือกเรื่องทางซ้าย ภาพของเรื่องนั้นทางขวา · แบบแยกตามเรื่อง ภาพทุกเรื่องเรียงต่อกันลงมา · แบบตามวันที่เก็บ รวมทุกภาพแบ่งกลุ่มตามวันที่
   กดภาพดูเต็มจอ · คลิกขวาบันทึก คัดลอก ส่งไปเป็นปก ไปดูหนังตรงเฟรมนั้น */
import { useEffect, useMemo, useState } from "react";
import CtxMenu, { type CtxItem } from "../../components/CtxMenu";
import ImageViewer from "../../components/ImageViewer";
import { IcFrames, IcInfo, IcWatch } from "../../components/icons";
import GalInfoDialog from "./GalInfoDialog";
import { saveMenuItems } from "../../components/saveMenu";
import { copyItem, coverItem, likeItem, openItem, revealItem } from "../../components/menuItems";
import { usePageActive } from "../../lib/pageActive";
import type { GrabReq } from "../../lib/grabJob";
import { clock } from "../framegrab/grabCalc";
import { useGalleryData } from "./useGalleryData";
import { useGalleryActs } from "./useGalleryActs";
import { thumbOf } from "./galleryThumbs";
import { fileFacts, type FileFacts } from "./galleryInfo";
import { GalGrid, GalHead, GalList, GalSection, GalSkel, type CellEv } from "./GalleryParts";
import { byDate, byMovie, countText, hasDates, passFilter, searchItems, type GalFilter, type GalItem, type GalLayout, type GalSort } from "./galleryCalc";
import "../../styles/gallery.css";

const LAYOUT_KEY = "ms.galLayout";
const readLayout = (): GalLayout => { try { const v = localStorage.getItem(LAYOUT_KEY); return v === "stack" || v === "date" ? v : "side"; } catch { return "side"; } };
const n2 = (v: number) => v.toLocaleString("en-US");

export default function GalleryPage(p: { onWatch: (movie: string, id: string | null, ms: number) => void; onGrab: (r: GrabReq) => void; onCover: (movie: string, image: string) => void }) {
  const active = usePageActive();
  const data = useGalleryData(active);
  const acts = useGalleryActs({ ...p, refresh: data.refresh });
  const [layout, setLayoutRaw] = useState<GalLayout>(readLayout);
  const setLayout = (v: GalLayout) => { setLayoutRaw(v); try { localStorage.setItem(LAYOUT_KEY, v); } catch { /* จำไม่ได้ ใช้ถึงปิดโปรแกรม */ } };
  const [filter, setFilter] = useState<GalFilter>("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<GalSort>("new");
  const [sel, setSel] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; it: GalItem; view?: boolean } | null>(null);
  /** หน้าต่างรายละเอียดภาพ (BUGS ข้อ 203.47) */
  const [info, setInfo] = useState<GalItem | null>(null);
  const [big, setBig] = useState<{ list: GalItem[]; i: number; rect: DOMRect | null; src: string; facts?: FileFacts | null } | null>(null);

  const sortWhy = hasDates(data.items) ? undefined : "โปรแกรมยังไม่ได้จดวันที่ของภาพที่เก็บไว้ จึงเรียงได้ตามเวลาในหนังอย่างเดียว";
  const eff: GalSort = sortWhy ? "time" : sort;
  const found = useMemo(() => searchItems(data.items.filter((x) => passFilter(x, filter)), q), [data.items, filter, q]);
  const movies = useMemo(() => byMovie(found.items, eff), [found.items, eff]);
  // เรื่องที่เลือกในแบบรายชื่อ · ยังไม่เลือกใช้เรื่องแรก · เรื่องที่เลือกหลุดจากผลค้นใช้ทุกเรื่อง
  const selKey = sel ?? movies[0]?.key ?? "";
  const pick = selKey ? movies.find((g) => g.key === selKey) ?? null : null;
  const groups = layout === "date" ? byDate(found.items, eff) : layout === "stack" ? movies
    : pick ? [pick] : movies;
  const shown = groups.flatMap((g) => g.items);
  const nMovies = new Set(found.items.map((x) => x.m.path)).size;
  const title = !data.ready ? "คลังภาพ" : layout === "side" ? (pick ? pick.title : "ทุกเรื่อง") : "คลังภาพ";
  // ระหว่างอ่านรายการ ตัวนับเป็นโครงจาง ไม่ขึ้นเลขที่ยังไม่ครบ
  const sub = !data.ready ? "" : layout === "side" && pick ? countText(pick.items) : `${n2(nMovies)} เรื่อง ${n2(found.items.length)} ภาพ`;

  // เปิดดูเต็มจอ ขึ้นภาพย่อก่อน ได้ภาพเต็มแล้วสลับ · หาภาพด้วยรหัส key ไม่ใช่เทียบชิ้นเดียวกัน รายการคำนวณใหม่ระหว่างเมนูเปิดแล้วภาพที่เมนูจำไว้เป็นชิ้นเก่า หาไม่เจอ ตัวดูรูปไม่เปิด (BUGS ข้อ 203.44)
  // ภาพที่บันทึกเป็นไฟล์ อ่านขนาดไฟล์ ชนิด ความกว้างความสูงก่อนเปิด ตัวดูรูปอ่านขนาดไฟล์ตอนภาพเปลี่ยนเท่านั้น (BUGS ข้อ 203.46 "ภาพที่บันทึกเเล้ว เเต่กดที่รายะละเอียดกลับไม่มี")
  const show = async (list: GalItem[], i: number, rect: DOMRect | null) => {
    const it = list[i];
    if (!it) return;
    const facts = it.saved?.exists ? await fileFacts(it.saved.path).catch(() => null) : null;
    setBig({ list, i, rect, src: thumbOf(it.key) ?? "", facts });
    void acts.bigSrc(it).then((src) => setBig((b) => (b && b.list[b.i]?.key === it.key ? { ...b, src } : b)), () => {});
  };
  const ev: CellEv = {
    onOpen: (it, rect) => { if (!acts.bigWhy(it) || thumbOf(it.key)) show(shown, shown.findIndex((x) => x.key === it.key), rect); },
    onMenu: (e, it) => setMenu({ x: e.clientX, y: e.clientY, it }),
  };
  useEffect(() => { if (!active) { setMenu(null); setBig(null); setInfo(null); } }, [active]);
  // ภาพเต็มจอคลิกขวาได้ เมนูของภาพที่กำลังดูลอยทับตัวดูรูป แบบส่วนเลือกช่วงของหน้าเฟรม RestPeek (BUGS ข้อ 203.39 "ขยายเเล้ว ขอคลิกขวาได้ด้วย")
  const bigCur = big ? big.list[big.i] ?? null : null;
  useEffect(() => {
    if (!bigCur) return;
    const on = (e: MouseEvent) => { if ((e.target as HTMLElement).closest?.(".mm")) return; e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, it: bigCur, view: true }); };
    window.addEventListener("contextmenu", on, true);
    return () => window.removeEventListener("contextmenu", on, true);
  }, [bigCur]);

  const menuGroups = (it: GalItem, view = false): CtxItem[][] => {
    const go = (f: () => void) => () => { setMenu(null); f(); };
    const gone = acts.goneWhy(it);
    return [
      // ในตัวดูรูปเต็มจอไม่มีข้อดูภาพเต็มจอ เปิดอยู่แล้ว
      ...(view ? [] : [[openItem({ why: acts.bigWhy(it), run: go(() => show(shown, shown.findIndex((x) => x.key === it.key), null)) })]]),
      // ดูรายละเอียดภาพ คล้าย MediaInfo (ข้อ 203.47)
      [{ id: "info", label: "ดูรายละเอียดภาพ", icon: <IcInfo size={15} />, run: go(() => setInfo(it)) }],
      // ข้อบันทึกภาพตัวกลาง components/saveMenu.tsx ชนิดที่บันทึกไว้แล้วกดไม่ได้พร้อมเหตุผล (BUGS ข้อ 203.36 203.45 203.49)
      [...saveMenuItems({ fi: acts.fi, why: acts.saveWhy(it), fmtWhy: (f) => acts.fmtWhy(it, f), onSave: (f, q) => { setMenu(null); void acts.saveAs(it, f, q); } }),
        copyItem({ why: gone, run: go(() => void acts.copy(it)) }), coverItem({ why: gone, run: go(() => void acts.cover(it)) })],
      // เลิกหัวใจ หรือกดหัวใจให้ภาพที่บันทึกโดยไม่ได้กดหัวใจ (ข้อ 203.36 "ให้มีปุ่มกดหัวใจออก") ชื่อตามตัวกลาง components/menuItems.tsx (ข้อ 203.53)
      [likeItem({ liked: it.liked, why: acts.likeOff(it), run: go(() => void acts.like(it, !it.liked)) })],
      [{ id: "watch", label: "ไปดูหนังตรงเฟรมนี้", icon: <IcWatch size={15} />, why: gone, run: go(() => void acts.watch(it)) },
        { id: "grab", label: "แตกเฟรมรอบภาพนี้", hint: "5 วินาที", icon: <IcFrames size={15} />, why: gone, run: go(() => void acts.grab(it)) },
        revealItem({ why: acts.revealWhy(it), run: go(() => acts.reveal(it)) })],
    ];
  };

  const head = <GalHead title={title} sub={sub} layout={layout} onLayout={setLayout} filter={filter} onFilter={setFilter} q={q} onQ={setQ} swapLabel={found.swapLabel} sort={eff} onSort={setSort} sortWhy={sortWhy} />;
  const empty = !data.items.length ? "ยังไม่มีภาพในคลัง กดหัวใจหรือบันทึกเฟรมจากหน้าเฟรมหรือหน้าดูหนัง แล้วภาพจะมาอยู่ที่นี่"
    : !found.items.length ? (q.trim() ? `ไม่เจอเรื่องที่ชื่อมีคำว่า ${q.trim()}` : filter === "like" ? "ยังไม่มีเฟรมที่กดหัวใจ" : "ยังไม่มีภาพที่บันทึกเป็นไฟล์") : "";
  const body = !data.ready ? <GalSkel /> : empty ? <div className="galempty small" data-gal-empty>{empty}</div>
    // แบบรายชื่อเลือกเรื่องเดียว ชื่อเรื่องอยู่หัวหน้าแล้ว ไม่มีหัวกลุ่มซ้ำ (ตามมอคอัป)
    : layout === "side" && pick ? <GalGrid items={pick.items} withName={false} ev={ev} />
    : groups.map((g) => <GalSection key={g.key} g={g} withName={layout === "date"} ev={ev} onGrabPage={acts.grabPage} />);
  const failNote = data.failed > 0 && <div className="galfailnote small" data-gal-failnote>อ่านรายการภาพที่บันทึกของ {n2(data.failed)} เรื่องไม่สำเร็จ ภาพของเรื่องนั้นขึ้นเฉพาะเฟรมที่กดหัวใจ</div>;
  const cur = big?.list[big.i] ?? null;

  return (
    <div className={"galpage" + (layout === "side" ? " galside" : "")} data-gallery={layout}>
      {/* หัวหน้าพาดเต็มความกว้างเหนือรายชื่อเรื่องกับภาพ แถวเดียว (BUGS ข้อ 203.18) */}
      {head}
      <div className="galbody">
      {layout === "side" && (data.ready ? <GalList groups={movies} total={found.items.length} sel={pick ? selKey : ""} onSel={setSel} /> : <aside className="gallist" data-gal-list><GalListSkel /></aside>)}
      <div className="galright">
        {failNote}
        <div className="galscroll" data-gal-scroll>{body}</div>
      </div>
      </div>
      {info && <GalInfoDialog it={info} onClose={() => setInfo(null)} />}
      {menu && <CtxMenu menu="gallery" title={`${menu.it.m.name} ${menu.it.ms >= 0 ? clock(menu.it.ms, false) : `เฟรม ${n2(menu.it.n)}`}`} x={menu.x} y={menu.y} groups={menuGroups(menu.it, menu.view)} onClose={() => setMenu(null)} attrs={{ "data-gal-menu": "1", ...(menu.view ? { "data-onviewer": "1" } : {}) }} />}
      {big && cur && big.src && <ImageViewer src={big.src} thumb={thumbOf(cur.key) ?? undefined} originRect={big.rect ?? undefined} onClose={() => setBig(null)}
        info={{ name: `${cur.m.name} ${cur.ms >= 0 ? clock(cur.ms) : ""} เฟรม ${n2(cur.n)}`, ...(big.facts ? { sizeBytes: big.facts.bytes ?? undefined, format: big.facts.format, storage: big.facts.folder } : {}), ...(cur.at ? { updatedAt: new Date(cur.at).toISOString() } : {}) }}
        hasPrev={big.i > 0} hasNext={big.i < big.list.length - 1} onPrev={() => show(big.list, big.i - 1, null)} onNext={() => show(big.list, big.i + 1, null)}
        menuActions={[{ label: "บันทึกภาพ", onClick: () => void acts.save(cur) }, { label: "คัดลอกภาพ", onClick: () => void acts.copy(cur) },
          { label: "ส่งไปเป็นปก", onClick: () => { setBig(null); void acts.cover(cur); } }, { label: "ไปดูหนังตรงเฟรมนี้", onClick: () => { setBig(null); void acts.watch(cur); } }]} />}
    </div>
  );
}

/** โครงจางของรายชื่อเรื่องตอนอ่านรายการ */
const GalListSkel = () => <>{Array.from({ length: 6 }, (_, i) => <div key={i} className="galitem galskel"><span className="galposter skel" style={{ width: 30 }} /><span className="galit"><span className="skel" style={{ width: 120, height: 12 }} /><span className="skel" style={{ width: 90, height: 10, marginTop: 6 }} /></span></div>)}</>;
