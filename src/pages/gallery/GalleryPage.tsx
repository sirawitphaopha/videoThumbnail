/* หน้าคลังภาพ รวมเฟรมที่กดหัวใจกับเฟรมที่บันทึกของทุกเรื่องบนชั้นวาง (BUGS ข้อ 191 · 202.2 · มอคอัป docs/mockups/gallery-pick.html)
   พี่กันเคาะ 1 ธ.ค. 2569 ทำทั้งสามแบบ สลับแบบได้ในหน้า เปิดมาเป็นแบบรายชื่อเรื่องด้านซ้าย จำแบบที่เลือกไว้ในเครื่อง
   แบบรายชื่อเรื่อง เลือกเรื่องทางซ้าย ภาพของเรื่องนั้นทางขวา · แบบแยกตามเรื่อง ภาพทุกเรื่องเรียงต่อกันลงมา · แบบตามวันที่เก็บ รวมทุกภาพแบ่งกลุ่มตามวันที่
   กดภาพดูเต็มจอ · คลิกขวาบันทึก คัดลอก ส่งไปเป็นปก ไปดูหนังตรงเฟรมนั้น */
import type { CoverImage } from "../poster/PosterPage";
import { useEffect, useMemo, useState } from "react";
import CtxMenu from "../../components/CtxMenu";
import GalInfoDialog from "./GalInfoDialog";
import { galleryMenuGroups, galMenuSub } from "./galleryMenu";
import { takeGalleryJump, useGalleryJump } from "../../lib/galleryJump";
import { usePageActive } from "../../lib/pageActive";
import type { GrabReq } from "../../lib/grabJob";
import { useGalleryData } from "./useGalleryData";
import { useGalleryActs } from "./useGalleryActs";
import { thumbOf } from "./galleryThumbs";
import { fileFacts } from "./galleryInfo";
import GalViewer, { type GalBig, type GalMenu } from "./GalViewer";
import { useGalFlash } from "./useGalFlash";
import { GalGrid, GalHead, GalList, GalSection, GalSkel, type CellEv } from "./GalleryParts";
import {
  byDate,
  byMovie,
  countText,
  hasDates,
  passFilter,
  searchItems,
  type GalFilter,
  type GalItem,
  type GalLayout,
  type GalSort,
} from "./galleryCalc";
import "../../styles/gallery.css";

const LAYOUT_KEY = "ms.galLayout";
const readLayout = (): GalLayout => {
  try {
    const v = localStorage.getItem(LAYOUT_KEY);
    return v === "stack" || v === "date" ? v : "side";
  } catch {
    return "side";
  }
};
const n2 = (v: number) => v.toLocaleString("en-US");

export default function GalleryPage(p: {
  onWatch: (movie: string, id: string | null, ms: number) => void;
  onGrab: (r: GrabReq) => void;
  onCover: (movie: string, image: CoverImage) => void;
}) {
  const active = usePageActive();
  const data = useGalleryData(active);
  const acts = useGalleryActs({ ...p, refresh: data.refresh });
  const [layout, setLayoutRaw] = useState<GalLayout>(readLayout);
  const setLayout = (v: GalLayout) => {
    setLayoutRaw(v);
    try {
      localStorage.setItem(LAYOUT_KEY, v);
    } catch {
      /* จำไม่ได้ ใช้ถึงปิดโปรแกรม */
    }
  };
  const [filter, setFilter] = useState<GalFilter>("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<GalSort>("new");
  const [sel, setSel] = useState<string | null>(null);
  const [menu, setMenu] = useState<GalMenu | null>(null);
  /** หน้าต่างรายละเอียดภาพ (BUGS ข้อ 203.47) */
  const [info, setInfo] = useState<GalItem | null>(null);
  const [big, setBig] = useState<GalBig | null>(null);

  const sortWhy = hasDates(data.items) ? undefined : "โปรแกรมยังไม่ได้จดวันที่ของภาพที่เก็บไว้ จึงเรียงได้ตามเวลาในหนังอย่างเดียว";
  const eff: GalSort = sortWhy ? "time" : sort;
  const found = useMemo(
    () =>
      searchItems(
        data.items.filter((x) => passFilter(x, filter)),
        q,
      ),
    [data.items, filter, q],
  );
  const movies = useMemo(() => byMovie(found.items, eff), [found.items, eff]);
  // เรื่องที่เลือกในแบบรายชื่อ · ยังไม่เลือกใช้เรื่องแรก · เรื่องที่เลือกหลุดจากผลค้นใช้ทุกเรื่อง
  const selKey = sel ?? movies[0]?.key ?? "";
  const pick = selKey ? (movies.find((g) => g.key === selKey) ?? null) : null;
  const groups = layout === "date" ? byDate(found.items, eff) : layout === "stack" ? movies : pick ? [pick] : movies;
  const shown = groups.flatMap((g) => g.items);
  const nMovies = new Set(found.items.map((x) => x.m.path)).size;
  const title = !data.ready ? "คลังภาพ" : layout === "side" ? (pick ? pick.title : "ทุกเรื่อง") : "คลังภาพ";
  // ระหว่างอ่านรายการ ตัวนับเป็นโครงจาง ไม่ขึ้นเลขที่ยังไม่ครบ
  const sub = !data.ready
    ? ""
    : layout === "side" && pick
      ? countText(pick.items)
      : `${n2(nMovies)} เรื่อง ${n2(found.items.length)} ภาพ`;

  // เปิดดูเต็มจอ ขึ้นภาพย่อก่อน ได้ภาพเต็มแล้วสลับ · หาภาพด้วยรหัส key ไม่ใช่เทียบชิ้นเดียวกัน รายการคำนวณใหม่ระหว่างเมนูเปิดแล้วภาพที่เมนูจำไว้เป็นชิ้นเก่า หาไม่เจอ ตัวดูรูปไม่เปิด (BUGS ข้อ 203.44)
  // ภาพที่บันทึกเป็นไฟล์ อ่านขนาดไฟล์ ชนิด ความกว้างความสูงก่อนเปิด ตัวดูรูปอ่านขนาดไฟล์ตอนภาพเปลี่ยนเท่านั้น (BUGS ข้อ 203.46 "ภาพที่บันทึกเเล้ว เเต่กดที่รายะละเอียดกลับไม่มี")
  const show = async (list: GalItem[], i: number, rect: DOMRect | null) => {
    const it = list[i];
    if (!it) return;
    const facts = it.saved?.exists ? await fileFacts(it.saved.path).catch(() => null) : null;
    setBig({ list, i, rect, src: thumbOf(it.key) ?? "", facts });
    void acts.bigSrc(it).then(
      (src) => setBig((b) => (b && b.list[b.i]?.key === it.key ? { ...b, src } : b)),
      () => {},
    );
  };
  const ev: CellEv = {
    onOpen: (it, rect) => {
      if (!acts.bigWhy(it) || thumbOf(it.key))
        show(
          shown,
          shown.findIndex((x) => x.key === it.key),
          rect,
        );
    },
    onMenu: (e, it) => setMenu({ x: e.clientX, y: e.clientY, it }),
  };
  // ไปหน้าอื่นแล้ว ปิดของที่เปิดค้างไว้ในหน้านี้
  if (!active && (menu || big || info)) {
    setMenu(null);
    setBig(null);
    setInfo(null);
  }
  // เปิดในคลังภาพจากการ์ดเฟรมที่ชอบ เลื่อนไปหาภาพแล้วกะพริบบอก ไม่เปิดภาพใหญ่ (BUGS ข้อ 203.57)
  // ภาพโดนตัวกรองหรือคำค้นซ่อนอยู่ ล้างให้เห็นก่อน · แบบรายชื่อเรื่องเลือกเรื่องของภาพนั้น
  const jump = useGalleryJump();
  const setFlash = useGalFlash(`${shown.length} ${layout} ${selKey}`);
  useEffect(() => {
    if (!jump || !active || !data.ready) return;
    const key = takeGalleryJump(),
      it = key ? data.items.find((x) => x.key === key) : null;
    if (!it) return;
    // คำขอรับไปแล้วครั้งเดียว ตั้งค่าหลังจบรอบนี้
    queueMicrotask(() => {
      if (!passFilter(it, filter)) setFilter("all");
      if (q.trim() && !searchItems([it], q).items.length) setQ("");
      if (layout === "side") setSel(it.m.path);
      setFlash(it.key);
    });
  }, [jump, active, data.ready, data.items, filter, q, layout, setFlash]);

  // ชุดเมนูกลาง galleryMenu.tsx ใช้ร่วมกับการ์ดเฟรมที่ชอบในแผงรายละเอียด (BUGS ข้อ 203.57) · ในตัวดูรูปเต็มจอไม่มีข้อดูภาพเต็มจอ เปิดอยู่แล้ว
  const menuGroups = (it: GalItem, view = false) =>
    galleryMenuGroups(it, acts, {
      close: () => setMenu(null),
      info: () => setInfo(it),
      open: view
        ? undefined
        : {
            why: acts.bigWhy(it),
            run: () =>
              show(
                shown,
                shown.findIndex((x) => x.key === it.key),
                null,
              ),
          },
    });

  const head = (
    <GalHead
      title={title}
      sub={sub}
      layout={layout}
      onLayout={setLayout}
      filter={filter}
      onFilter={setFilter}
      q={q}
      onQ={setQ}
      swapLabel={found.swapLabel}
      sort={eff}
      onSort={setSort}
      sortWhy={sortWhy}
    />
  );
  const empty = !data.items.length
    ? "ยังไม่มีภาพในคลัง กดหัวใจหรือบันทึกเฟรมจากหน้าเฟรมหรือหน้าดูหนัง แล้วภาพจะมาอยู่ที่นี่"
    : !found.items.length
      ? q.trim()
        ? `ไม่เจอเรื่องที่ชื่อมีคำว่า ${q.trim()}`
        : filter === "like"
          ? "ยังไม่มีเฟรมที่กดหัวใจ"
          : "ยังไม่มีภาพที่บันทึกเป็นไฟล์"
      : "";
  const body = !data.ready ? (
    <GalSkel />
  ) : empty ? (
    <div className="galempty small" data-gal-empty>
      {empty}
    </div>
  ) : // แบบรายชื่อเลือกเรื่องเดียว ชื่อเรื่องอยู่หัวหน้าแล้ว ไม่มีหัวกลุ่มซ้ำ (ตามมอคอัป)
  layout === "side" && pick ? (
    <GalGrid items={pick.items} withName={false} ev={ev} />
  ) : (
    groups.map((g) => <GalSection key={g.key} g={g} withName={layout === "date"} ev={ev} onGrabPage={acts.grabPage} />)
  );
  const failNote = data.failed > 0 && (
    <div className="galfailnote small" data-gal-failnote>
      อ่านรายการภาพที่บันทึกของ {n2(data.failed)} เรื่องไม่สำเร็จ ภาพของเรื่องนั้นขึ้นเฉพาะเฟรมที่กดหัวใจ
    </div>
  );

  return (
    <div className={"galpage" + (layout === "side" ? " galside" : "")} data-gallery={layout}>
      {/* หัวหน้าพาดเต็มความกว้างเหนือรายชื่อเรื่องกับภาพ แถวเดียว (BUGS ข้อ 203.18) */}
      {head}
      <div className="galbody">
        {layout === "side" &&
          (data.ready ? (
            <GalList groups={movies} total={found.items.length} sel={pick ? selKey : ""} onSel={setSel} />
          ) : (
            <aside className="gallist" data-gal-list>
              <GalListSkel />
            </aside>
          ))}
        <div className="galright">
          {failNote}
          <div className="galscroll" data-gal-scroll>
            {body}
          </div>
        </div>
      </div>
      {info && <GalInfoDialog it={info} onClose={() => setInfo(null)} />}
      {menu && (
        <CtxMenu
          menu="gallery"
          title={menu.it.m.name}
          sub={galMenuSub(menu.it)}
          x={menu.x}
          y={menu.y}
          groups={menuGroups(menu.it, menu.view)}
          onClose={() => setMenu(null)}
          attrs={{ "data-gal-menu": "1", ...(menu.view ? { "data-onviewer": "1" } : {}) }}
        />
      )}
      {big && <GalViewer big={big} acts={acts} onShow={show} onClose={() => setBig(null)} onMenu={setMenu} />}
    </div>
  );
}

/** โครงจางของรายชื่อเรื่องตอนอ่านรายการ */
const GalListSkel = () => (
  <>
    {Array.from({ length: 6 }, (_, i) => (
      <div key={i} className="galitem galskel">
        <span className="galposter skel" style={{ width: 30 }} />
        <span className="galit">
          <span className="skel" style={{ width: 120, height: 12 }} />
          <span className="skel" style={{ width: 90, height: 10, marginTop: 6 }} />
        </span>
      </div>
    ))}
  </>
);
