/* หน้า 1 ชั้นวางหนัง (สเปกข้อ 1 3 4 5 · ต้นแบบบรรทัด 335–603)
   แถบบน ที่อยู่โฟลเดอร์ ค้นหา เรียง อ่านโฟลเดอร์ใหม่ · หัวชั้น ภาพปก/ตาราง เล็ก/กลาง/ใหญ่ การแสดงผล
   ชั้นไม้ แถวละกี่เรื่องคิดจากความกว้างจริง · ตารางกดหัวคอลัมน์เรียง · แผงรายละเอียด การ์ดสถานะทุกแบบ ปุ่ม 6 ปุ่ม
   ไดรฟ์ที่ถอดออก หนังยังอยู่บนชั้นแบบจาง เปิดเล่นไม่ได้ · กำลังอ่านมีโครงจาง ปกขึ้นทีละเรื่อง */
import { lazy, Suspense, useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { requestSettingsSec } from "../../lib/drives";
import { DoneBar, type BatchDone } from "./JavBatchBar";
import JavBatchDialog from "./JavBatchDialog";
import { FetchBtns, LibraryActs } from "./JavFilterActs";
import { JavFilterBar, type JavBarProps } from "./JavFilterBar";
import JavRenameDialog from "./JavRenameDialog";
import ShelfDetail from "./ShelfDetail";
import ShelfHead from "./ShelfHead";
import ShelfNotices from "./ShelfNotices";
import ShelfStatusBar from "./ShelfStatusBar";
import ShelfTop from "./ShelfTop";
import { shelfView } from "./shelfView";
import { breaksDays } from "./todoSort";
import { useWide } from "./useWide";
import { useShelfPage, type ShelfProps } from "./useShelfPage";
import YearRail from "./YearRail";

/** รายชื่อสีกับหน้าตาชั้นอยู่กับโค้ดสามมิติ โหลดเฉพาะตอนดูเป็นสันกล่อง */
const CasePick = lazy(() => import("./dvd/CasePick")),
  LookPick = lazy(() => import("./dvd/LookPick"));

export default function ShelfPage(p: ShelfProps) {
  const sh = useShelfPage(p);
  const { adult = false, onPage } = p;
  const {
    settings,
    update,
    movies,
    scanning,
    progress,
    scan,
    jav,
    javFilter,
    setJavFilter,
    onlyImages,
    setOnlyImages,
    importingNfo,
    setImportingNfo,
    batchMovies,
    setBatchMovies,
    openBatch,
    renameMovies,
    setRenameMovies,
    scopeFolders,
    query,
    ttl,
    view,
    size,
    wrapRef,
    mm,
    orient,
    byDay,
    filter,
    setFilter,
    star,
    counts,
    list,
    resume,
    selected,
    missingFolders,
    low,
    reading,
  } = sh;
  const [jobSlot, setJobSlot] = useState<HTMLElement | null>(null),
    /** ผลงานล่าสุดของทั้งคลัง บันทึกผลดึงกับนำเข้า .nfo */
    [saved, setSaved] = useState<BatchDone | null>(null);
  const closeBatch = useCallback(() => setBatchMovies(null), [setBatchMovies]),
    closeSaved = useCallback(() => setSaved(null), []);
  // จอใหญ่ตัวกรองอยู่แถวเดียวกับปุ่มมุมมอง งานทั้งคลังอยู่แถบชื่อ ข้างบนจึงเหลือสองแถว (BUGS ข้อ 1409)
  const wide = useWide(),
    hasBar = adult && scopeFolders.length > 0,
    spine = view === "spine",
    looks = spine && (
      <Suspense fallback={<div />}>
        <LookPick />
      </Suspense>
    ),
    cases = spine && (
      <Suspense fallback={null}>
        <CasePick />
      </Suspense>
    ),
    pick = mm.pickOf(list),
    bar: JavBarProps = {
      spineTools: spine && (
        <>
          {looks}
          {cases}
        </>
      ),
      movies: movies,
      dayWhy: view !== "grid" ? "ใช้ได้ในมุมมองภาพปก" : breaksDays(sh.sort) ? "การเรียงแบบที่เลือกอยู่ไม่แบ่งตามวัน" : "",
      onShot: view === "spine" && list.length ? () => sh.setShot(true) : undefined,
      filter: javFilter,
      onChange: setJavFilter,
      importing: importingNfo,
      pick,
      shown: list.length,
      onOpenBatch: () => (pick.on ? openBatch(pick.picked, true) : openBatch(list.length ? list : movies, false)),
      onOpenRename: () => setRenameMovies(list.length ? list : movies),
      onImportAll: async () => {
        setImportingNfo(true);
        let ok = 0;
        for (const m of movies) {
          try {
            if (await jav.importNfo(m.id, m.path)) ok++;
          } catch {
            /* ข้ามเรื่องที่อ่านไม่ได้ */
          }
        }
        setImportingNfo(false);
        setSaved({
          ok: ok > 0,
          title: ok > 0 ? `นำเข้า .nfo แล้ว ${ok} เรื่อง` : "ไม่พบไฟล์ .nfo ในโฟลเดอร์",
          detail: "",
        });
      },
    };
  return (
    <>
      {ttl &&
        createPortal(
          <ShelfTop
            p={p}
            sh={sh}
            acts={
              wide && hasBar ? (
                <>
                  <LibraryActs p={bar} />
                  <FetchBtns p={bar} />
                  {cases}
                </>
              ) : undefined
            }
          />,
          ttl,
        )}
      <ShelfHead
        adult={adult}
        view={view}
        onView={(v) => update(adult ? { javView: v } : { viewMode: v === "table" ? "table" : "grid" })}
        size={size}
        orient={orient}
        onSet={update}
        filter={filter}
        onFilter={setFilter}
        counts={movies.length > 0 ? counts : null}
        scanning={scanning}
        onScan={scan}
        only={adult ? { on: onlyImages, set: setOnlyImages } : undefined}
        looks={(wide && hasBar && looks) || undefined}
        filters={wide && hasBar ? <JavFilterBar {...bar} wide /> : undefined}
      />
      {hasBar && !wide && <JavFilterBar {...bar} wide={false} />}
      <div ref={setJobSlot}>{adult && saved && <DoneBar d={saved} onClose={closeSaved} />}</div>
      {/* คลังหนังผู้ใหญ่ แผงรายละเอียดทับบนคลัง คลังไม่ต้องจัดแถวใหม่ตอนเปิดปิด (BUGS ข้อ 1023) */}
      <div className={"content" + (adult ? " over" : "")}>
        {byDay && <YearRail wrap={wrapRef} />}
        <div className="shelfwrap" ref={wrapRef} onContextMenu={mm.onContextMenu} onClickCapture={mm.onClickCapture}>
          <ShelfNotices
            resume={resume}
            low={low}
            scanning={scanning}
            progress={progress}
            reading={reading}
            adult={adult}
            missingFolders={missingFolders}
            scan={scan}
            onPage={onPage}
          />
          {shelfView(p, sh)}
        </div>
        {/* กล่องที่หยิบออกจากชั้นวางที่นี่ ทับชั้น อยู่ใต้แผงรายละเอียด (dvd/SpineShelf.tsx) */}
        {view === "spine" && <div className="dvd-slot" data-dvdslot />}
        {selected && <ShelfDetail p={p} sh={sh} selected={selected} />}
      </div>
      {mm.node}
      {adult && batchMovies && (
        <JavBatchDialog
          open
          movies={batchMovies.list}
          picked={batchMovies.picked}
          ask={batchMovies.ask}
          slot={jobSlot}
          onClose={closeBatch}
          onSaved={(d) => {
            closeBatch();
            setSaved(d);
          }}
          onSettings={() => {
            requestSettingsSec("adult");
            onPage("settings");
          }}
        />
      )}
      {adult && renameMovies && <JavRenameDialog open movies={renameMovies} onClose={() => setRenameMovies(null)} />}
      <ShelfStatusBar
        shown={query || filter !== "all" || star !== "all" ? list.length : null}
        total={movies.length}
        legend={!!settings?.showDots && view === "grid" && list.length > 0}
        low={low}
        onLow={() => wrapRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
      />
    </>
  );
}
