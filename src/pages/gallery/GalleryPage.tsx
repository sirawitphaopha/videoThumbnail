/* หน้าคลังภาพ รวมหัวใจ ภาพที่บันทึก ภาพเคลื่อนไหว และฉากของทุกเรื่อง (BUGS ข้อ 191 · 202.2 · มอคอัป docs/mockups/gallery-pick.html)
   เปิดสองเมนู หนังปกติกับผู้ใหญ่ โค้ดชุดเดียว ต่างกันแค่คลังที่กรองไว้ (BUGS ข้อ 1113)
   แบบรายชื่อเรื่อง เลือกเรื่องทางซ้าย ภาพของเรื่องนั้นทางขวา · แบบแยกตามเรื่อง ภาพทุกเรื่องเรียงต่อกันลงมา · แบบตามวันที่เก็บ รวมทุกภาพแบ่งกลุ่มตามวันที่
   ชี้ภาพเคลื่อนไหวหรือฉากแล้วเล่นในช่อง กดดูเต็มจอ คลิกขวาบันทึก คัดลอก ส่งไปเป็นปก ไปดูหนังตรงเฟรมนั้น */
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import CtxMenu from "../../components/CtxMenu";
import { IcGallery } from "../../components/icons";
import type { Page } from "../../components/Sidebar";
import { takeGalleryJump, useGalleryJump } from "../../lib/galleryJump";
import { takeGalleryTag, useGalleryTag } from "../../lib/galleryTag";
import { usePageActive } from "../../lib/pageActive";
import "../../styles/gallery.css";
import "../../styles/gallery-rows.css";
import type { CellEv } from "./GalCell";
import type { GalItem } from "./galleryCalc";
import { fileFacts } from "./galleryInfo";
import { galleryMenuGroups, galMenuSub } from "./galleryMenu";
import { GalHead, GalList, GalListSkel, GalSkel } from "./GalleryParts";
import { useHoverPlay } from "./galleryPlay";
import { thumbOf } from "./galleryThumbs";
import GalInfoDialog from "./GalInfoDialog";
import GalKinds from "./GalKinds";
import GalRows from "./GalRows";
import GalViewer, { type GalBig, type GalMenu } from "./GalViewer";
import { rereadShots } from "./savedShots";
import { useGalleryActs, type GalleryGo } from "./useGalleryActs";
import { useGalleryData } from "./useGalleryData";
import { useGalleryView } from "./useGalleryView";

export type GalleryProps = GalleryGo & { adult: boolean; onPage: (p: Page) => void };
export default function GalleryPage({ adult, onPage, ...go }: GalleryProps) {
  const active = usePageActive(),
    data = useGalleryData(active, adult),
    acts = useGalleryActs({ ...go, refresh: rereadShots }, adult ? "galleryadult" : "gallery"),
    v = useGalleryView(data.items, data.ready, adult);
  const [menu, setMenu] = useState<GalMenu | null>(null),
    /** หน้าต่างรายละเอียดภาพ (BUGS ข้อ 203.47) */
    [info, setInfo] = useState<GalItem | null>(null),
    [big, setBig] = useState<GalBig | null>(null);
  // ไปหน้าอื่นแล้ว ปิดของที่เปิดค้างไว้ในหน้านี้
  if (!active && (menu || big || info)) {
    setMenu(null);
    setBig(null);
    setInfo(null);
  }
  const scroll = useRef<HTMLDivElement>(null);
  useHoverPlay(scroll, active && !menu && !big && !info);

  // เปิดดูเต็มจอ ขึ้นภาพย่อก่อน ได้ภาพเต็มแล้วสลับ · หาภาพด้วยรหัส key ไม่ใช่เทียบชิ้นเดียวกัน รายการคำนวณใหม่ระหว่างเมนูเปิดแล้วภาพที่เมนูจำไว้เป็นชิ้นเก่า หาไม่เจอ ตัวดูรูปไม่เปิด (BUGS ข้อ 203.44)
  // ภาพที่บันทึกเป็นไฟล์ อ่านขนาดไฟล์ ชนิด ความกว้างความสูงก่อนเปิด ตัวดูรูปอ่านขนาดไฟล์ตอนภาพเปลี่ยนเท่านั้น (BUGS ข้อ 203.46 "ภาพที่บันทึกเเล้ว เเต่กดที่รายะละเอียดกลับไม่มี")
  const show = async (list: GalItem[], i: number, rect: DOMRect | null) => {
    const it = list[i];
    if (!it) return;
    const file = it.kind !== "scene" && it.saved?.exists ? it.saved.path : null,
      facts = file ? await fileFacts(file).catch(() => null) : null;
    setBig({ list, i, rect, src: thumbOf(it) ?? "", facts });
    void acts.bigSrc(it).then(
      (src) => setBig((b) => (b && b.list[b.i]?.key === it.key ? { ...b, src } : b)),
      () => {},
    );
  };
  const open = (it: GalItem, rect: DOMRect | null) =>
    show(
      v.list,
      v.list.findIndex((x) => x.key === it.key),
      rect,
    );
  const live = useRef({ open, acts });
  useLayoutEffect(() => {
    live.current = { open, acts };
  });
  // ชิ้นเดิมตลอด ช่องภาพไม่ต้องวาดใหม่ทุกครั้งที่หน้าเปลี่ยนค่า
  const ev = useMemo<CellEv>(
    () => ({
      onOpen: (it, rect) => {
        if (!live.current.acts.bigWhy(it) || thumbOf(it)) void live.current.open(it, rect);
      },
      onMenu: (e, it) => setMenu({ x: e.clientX, y: e.clientY, it }),
      onGrabPage: (movie, id) => live.current.acts.grabPage(movie, id),
    }),
    [],
  );

  // เปิดในคลังภาพจากการ์ดเฟรมที่ชอบ เลื่อนไปหาภาพแล้วกะพริบบอก ไม่เปิดภาพใหญ่ (BUGS ข้อ 203.57)
  // ภาพอยู่อีกคลัง ไปหน้าของคลังนั้นก่อนจอวาด คำขอยังค้างให้หน้านั้นรับ (BUGS ข้อ 1113)
  const jump = useGalleryJump(),
    [flash, setFlash] = useState<string | null>(null);
  const flashed = useCallback(() => setFlash(null), [setFlash]);
  useLayoutEffect(() => {
    if (!jump || !active || !data.ready) return;
    const it = data.items.find((x) => x.key === jump);
    if (!it && data.elsewhere(jump)) return onPage(adult ? "gallery" : "galleryadult");
    // ภาพที่เพิ่งทำ รายการของเรื่องนั้นยังอ่านไม่ถึง รอก่อน ไม่ทิ้งคำขอ (BUGS ข้อ 1141)
    if (!it && data.coming(jump)) return;
    // คำขอรับไปแล้วครั้งเดียว ตั้งค่าหลังจบรอบนี้
    takeGalleryJump();
    if (!it) return;
    queueMicrotask(() => {
      v.reveal(it);
      setFlash(it.key);
    });
  }, [jump, active, data, adult, onPage, v]);

  // เมนูท่าส่งมาให้ดูทุกฉากของท่าหนึ่ง
  const tag = useGalleryTag();
  useLayoutEffect(() => {
    if (!tag || !active || !adult) return;
    takeGalleryTag();
    queueMicrotask(() => v.onlyTag(tag));
  }, [tag, active, adult, v]);

  const side = v.layout === "side";
  return (
    <div className={"galpage" + (side ? " galside" : "")} data-gallery={v.layout} data-adult={adult || undefined}>
      <GalKinds
        kind={v.kind}
        onKind={v.setKind}
        counts={data.ready ? v.counts : null}
        words={v.words}
        tags={v.tags}
        onTag={v.flipTag}
        onClearTags={v.clearTags}
        one={data.ready ? v.one : null}
      />
      {/* หัวหน้าพาดเต็มความกว้างเหนือรายชื่อเรื่องกับภาพ แถวเดียว (BUGS ข้อ 203.18) */}
      <GalHead
        adult={adult}
        title={v.title}
        sub={v.sub}
        layout={v.layout}
        onLayout={v.setLayout}
        filter={v.filter}
        onFilter={v.setFilter}
        q={v.q}
        onQ={v.setQ}
        swapLabel={v.swapLabel}
        sort={v.sort}
        onSort={v.setSort}
        sortWhy={v.sortWhy}
      />
      <div className="galbody">
        {side && (data.ready ? <GalList groups={v.movies} sel={v.sel} onSel={v.setSel} /> : <GalListSkel />)}
        <div className="galright">
          <Notes failed={data.failed} noScenes={data.noScenes} />
          <div ref={scroll} className="galscroll" data-gal-scroll>
            {!data.ready ? (
              <GalSkel />
            ) : v.empty ? (
              <div className="galempty small" data-gal-empty>
                <IcGallery size={22} />
                {v.empty}
              </div>
            ) : (
              <GalRows
                groups={v.groups}
                heads={!v.pick}
                withName={v.layout === "date"}
                view={v.view}
                flash={flash}
                onFlashed={flashed}
                ev={ev}
              />
            )}
          </div>
        </div>
      </div>
      {info && <GalInfoDialog it={info} onClose={() => setInfo(null)} />}
      {menu && (
        // ชุดเมนูกลาง galleryMenu.tsx ใช้ร่วมกับการ์ดเฟรมที่ชอบในแผงรายละเอียด (BUGS ข้อ 203.57) · ในตัวดูรูปเต็มจอไม่มีข้อดูภาพเต็มจอ เปิดอยู่แล้ว
        <CtxMenu
          menu="gallery"
          title={menu.it.m.name}
          sub={galMenuSub(menu.it)}
          x={menu.x}
          y={menu.y}
          groups={galleryMenuGroups(menu.it, acts, {
            close: () => setMenu(null),
            info: () => setInfo(menu.it),
            open: menu.view ? undefined : { why: acts.bigWhy(menu.it), run: () => void open(menu.it, null) },
          })}
          onClose={() => setMenu(null)}
          attrs={{ "data-gal-menu": "1", ...(menu.view ? { "data-onviewer": "1" } : {}) }}
        />
      )}
      {big && <GalViewer big={big} acts={acts} onShow={show} onClose={() => setBig(null)} onMenu={setMenu} />}
    </div>
  );
}

/** ส่วนที่อ่านไม่สำเร็จ บอกบนจอ ไม่เงียบ */
function Notes({ failed, noScenes }: { failed: number; noScenes: boolean }) {
  return (
    <>
      {failed > 0 && (
        <div className="galfailnote small" data-gal-failnote>
          อ่านรายการภาพที่บันทึกของ {failed.toLocaleString("en-US")} เรื่องไม่สำเร็จ ภาพของเรื่องนั้นขึ้นเฉพาะเฟรมที่กดหัวใจ
        </div>
      )}
      {noScenes && (
        <div className="galfailnote small" data-gal-noscenes>
          อ่านฉากที่จำไว้ไม่สำเร็จ หน้านี้จึงขึ้นเฉพาะภาพ
        </div>
      )}
    </>
  );
}
