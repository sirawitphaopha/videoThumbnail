/* ของบนชั้นวางตามสภาพ ยังไม่ตั้งโฟลเดอร์ ว่าง กำลังอ่าน ภาพปก หรือตาราง · แยกจาก ShelfPage.tsx (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน */
import { lazy, Suspense } from "react";
import { IcSettings } from "../../components/icons";
import { javSlot } from "../../lib/coverRatio";
import { requestSettingsSec } from "../../lib/drives";
import { SkeletonShelf } from "./bookParts";
import { JavGrid } from "./JavGrid";
import { emptyNote } from "./ShelfEmpty";
import { ShelfGrid } from "./ShelfGrid";
import { ShelfTable } from "./ShelfTable";
import type { ShelfProps, ShelfState } from "./useShelfPage";

/** three.js กับโมเดลโหลดตอนเปิดมุมมองสันกล่องครั้งแรก ไม่ถ่วงตอนเปิดโปรแกรม */
const SpineShelf = lazy(() => import("./dvd/SpineShelf"));

/** เรียกเป็นฟังก์ชัน ไม่ใช่แท็ก ชั้นไม่ถูกสร้างใหม่ตอนสลับสภาพ */
export function shelfView(p: ShelfProps, sh: ShelfState) {
  const { adult = false, onPage, setSel } = p;
  const {
    settings,
    movies,
    folders,
    scanning,
    scan,
    jav,
    javNameMode,
    javFavs,
    scopeFolders,
    skelPreview,
    query,
    setQuery,
    reminder,
    view,
    size,
    mm,
    orient,
    found,
    byDay,
    filter,
    setFilter,
    star,
    setStar,
    list,
    wave,
    selected,
    missingFolders,
    grid,
  } = sh;
  // ยังไม่ตั้งโฟลเดอร์ แต่มีเรื่องที่ติดป้ายย้ายมา ขึ้นชั้นวางตามปกติ (BUGS ข้อ 365.5)
  return adult && scopeFolders.length === 0 && movies.length === 0 ? (
    <div className="empty-search" data-shelf-nomovies>
      <div style={{ fontSize: 14 }}>ยังไม่ได้ตั้งค่าโฟลเดอร์สำหรับคลังหนังผู้ใหญ่</div>
      <div className="small">แยกโฟลเดอร์และข้อมูลออกจากชั้นวางหนังปกติ เพิ่มโฟลเดอร์ได้ในหน้าตั้งค่า</div>
      <div className="minirow">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            requestSettingsSec("adult");
            onPage("settings");
          }}
        >
          <IcSettings size={15} />
          ไปตั้งค่าโฟลเดอร์
        </button>
      </div>
    </div>
  ) : (
    (emptyNote({
      scanning,
      skelPreview,
      movies,
      folders,
      missingFolders,
      query,
      setQuery,
      list,
      found,
      filter,
      setFilter,
      star,
      setStar,
      scan,
      goFolders: () => {
        requestSettingsSec(adult ? "adult" : "folders");
        onPage("settings");
      },
    }) ??
      ((scanning && movies.length === 0 && sh.reading?.here !== false) || skelPreview ? (
        <SkeletonShelf size={size} ratio={adult ? javSlot("tall") : undefined} />
      ) : view === "grid" ? (
        adult ? (
          <JavGrid
            {...grid}
            orient={orient}
            byDay={byDay}
            wave={wave}
            javMap={jav.map}
            javNameMode={javNameMode}
            javFavActresses={javFavs}
          />
        ) : (
          <ShelfGrid {...grid} />
        )
      ) : view === "spine" ? (
        <Suspense fallback={<SkeletonShelf size={size} ratio={javSlot("tall")} />}>
          <SpineShelf
            list={list}
            all={movies}
            jav={jav.map}
            nameMode={javNameMode}
            sort={sh.sort}
            size={size}
            selId={selected?.id ?? null}
            color={settings?.dvdCase ?? "black"}
            look={(settings?.dvdShelf as "wood" | undefined) ?? "wood"}
            tone={settings?.tone}
            multi={mm.multi}
            shot={sh.shot}
            onShotClose={() => sh.setShot(false)}
            onDetail={(id) => setSel(selected?.id === id ? null : id)}
            onPlay={(m) => p.onWatch(m.path, m.id)}
          />
        </Suspense>
      ) : (
        <ShelfTable
          multi={mm.multi}
          size={size}
          list={list}
          selId={selected?.id ?? null}
          onSel={(id) => setSel(selected?.id === id ? null : id)}
          used={found.used}
          reminder={reminder}
          showFrames={settings?.showFrames ?? false}
          javMap={adult ? jav.map : undefined}
          javNameMode={javNameMode}
        />
      )))
  );
}
