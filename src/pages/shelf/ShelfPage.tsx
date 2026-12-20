/* หน้า 1 ชั้นวางหนัง (สเปกข้อ 1 3 4 5 · ต้นแบบบรรทัด 335–603)
   แถบบน ที่อยู่โฟลเดอร์ ค้นหา เรียง อ่านโฟลเดอร์ใหม่ · หัวชั้น ภาพปก/ตาราง เล็ก/กลาง/ใหญ่ การแสดงผล
   ชั้นไม้ แถวละกี่เรื่องคิดจากความกว้างจริง · ตารางกดหัวคอลัมน์เรียง · แผงรายละเอียด การ์ดสถานะทุกแบบ ปุ่ม 6 ปุ่ม
   ไดรฟ์ที่ถอดออก หนังยังอยู่บนชั้นแบบจาง เปิดเล่นไม่ได้ · กำลังอ่านมีโครงจาง ปกขึ้นทีละเรื่อง */
import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CheckReq } from "../check/CheckPage";
import type { Page } from "../../components/Sidebar";
import SearchBox from "../../components/SearchBox";
import { useLinkJob } from "../../lib/linkJob";
import type { PosterStart } from "../poster/PosterPage";
import { useToast } from "../../components/Toasts";
import { api } from "../../lib/api";
import { useLibrary } from "../../lib/library";
import { useSettings } from "../../lib/settings";
import { useSkelPreview } from "../../lib/skelPreview";
import { requestSettingsSec } from "../../lib/drives";
import { IcSettings } from "../../components/icons";
import { CoverFilter, JAV_SORTS, StarFilter, coverFrom, passStars } from "./common";
import { ShelfGrid } from "./ShelfGrid";
import { JavGrid } from "./JavGrid";
import { useCoverRefresh } from "../../lib/coverRefresh";
import { SkeletonShelf, type GridProps } from "./bookParts";
import { javSlot } from "../../lib/coverRatio";
import { ShelfTable } from "./ShelfTable";
import { Detail } from "./Detail";
import { emptyNote } from "./ShelfEmpty";
import ShelfHead from "./ShelfHead";
import ShelfNotices, { useLowDrives } from "./ShelfNotices";
import ShelfStatusBar from "./ShelfStatusBar";
import { useJavShelf } from "./useJavShelf";
import { useMovieMenu } from "./useMovieMenu";
import SortMenu from "./SortMenu";
import FolderMenu, { isHiddenMovie, useHiddenFolders } from "./FolderMenu";
import { useTtlAlign } from "./useTtlAlign";
import { useCenterOnView, useKeepSel } from "./useKeepSel";
import type { Movie } from "../../lib/api";
import { useJavMeta } from "../../lib/javMeta";
import { scopeOf, scopeRules } from "../../lib/adultScope";
import { JavFilterBar, NO_JAV_FILTER, type JavFilter } from "./JavFilterBar";
import JavBatchDialog from "./JavBatchDialog";
import JavRenameDialog from "./JavRenameDialog";

let filterMemo: CoverFilter = "all";
let starMemo: StarFilter = "all";

/** sel เก็บที่ตัวโปรแกรม (App) ไม่ใช่ในหน้านี้ · ไปหน้าข้อมูลไฟล์หรือใส่โปสเตอร์แล้วกลับมา ต้องยังเลือกเรื่องเดิมอยู่ */
/** ชิ้นเดิมตลอด การ์ดบนชั้นไม่เห็นว่าเปลี่ยน */
const NO_FAVS: string[] = [];
export default function ShelfPage({
  adult = false,
  onPage,
  onPoster,
  onMerge,
  onInfo,
  onCheck,
  onGraph,
  onBitrate,
  onAv,
  onWatch,
  onGrab,
  sel,
  setSel,
}: {
  adult?: boolean;
  onWatch: (path: string, id: string, fromStart?: boolean) => void;
  onGrab: (path: string, id: string) => void;
  onPage: (p: Page) => void;
  onPoster: (path: string) => void;
  onMerge: (path: string, image: PosterStart) => void;
  onInfo: (id: string) => void;
  onCheck: (r: CheckReq) => void;
  onGraph: (path: string) => void;
  onBitrate: (path: string) => void;
  onAv: (path: string) => void;
  sel: string | null;
  setSel: (id: string | null) => void;
}) {
  const { settings, update } = useSettings();
  const { movies: allMovies, folders, scanning, progress, scan } = useLibrary();
  const jav = useJavMeta();
  const javNameMode = settings?.javNameMode ?? "romaji";
  const javFavs = settings?.javFavActresses ?? NO_FAVS;
  const [javFilter, setJavFilter] = useState<JavFilter>(NO_JAV_FILTER);
  const [onlyImages, setOnlyImages] = useState(false);
  const [importingNfo, setImportingNfo] = useState(false);
  const [batchMovies, setBatchMovies] = useState<Movie[] | null>(null);
  const [renameMovies, setRenameMovies] = useState<Movie[] | null>(null);
  const scopeFolders = useMemo(
    () => (adult ? (settings?.adultFolders ?? []) : (settings?.folders ?? [])).map((f) => f.toLowerCase()),
    [adult, settings?.adultFolders, settings?.folders],
  );
  // แยกคลังด้วยโฟลเดอร์ที่ยาวที่สุดที่ครอบไฟล์กับป้ายที่ติดเองจากเมนูคลิกขวา (BUGS ข้อ 365.1 365.5 · lib/adultScope.ts)
  // เดิมเทียบ root โฟลเดอร์หนังผู้ใหญ่ที่อยู่ข้างในโฟลเดอร์ปกติ หนังผู้ใหญ่ไปขึ้นชั้นวางปกติ
  const regularFolders = settings?.folders,
    adultFolders = settings?.adultFolders,
    javScopeOverride = settings?.javScopeOverride;
  const rules = useMemo(
    () => scopeRules({ folders: regularFolders ?? [], adultFolders, javScopeOverride }),
    [regularFolders, adultFolders, javScopeOverride],
  );
  const movies = useMemo(() => {
    const want = adult ? "adult" : "regular";
    return allMovies.filter((m) => scopeOf(m, rules) === want);
  }, [allMovies, rules, adult]);
  useCoverRefresh(adult, movies);
  const toast = useToast();
  const skelPreview = useSkelPreview();
  const [query, setQuery] = useState("");
  // แถวบนขึ้นแถบชื่อโปรแกรมตอนหน้าชั้นวางเปิดอยู่ ช่องค้นหากับปุ่มเรียงตรงแนวปุ่มในแถวล่าง (BUGS ข้อ 178 178.5 · useTtlAlign.ts)
  const ttl = useTtlAlign(movies.length);
  const reminder = settings?.recheckReminderDays ?? 30;
  const sort = settings?.sort ?? "name-asc";
  const view = settings?.viewMode ?? "grid";
  const size = settings?.coverSize ?? "m";
  // สลับภาพปกกับตารางแล้วเลื่อนกลับบนสุด ของข้างในคนละแบบ ระยะเลื่อนเดิมไม่มีความหมาย (เดิมหัวชั้นโดนตัดครึ่ง)
  const wrapRef = useRef<HTMLDivElement>(null);
  // เปิดเล่นกับเปิดโฟลเดอร์ ใช้ทั้งปุ่มแผงขวาและเมนูคลิกขวา (BUGS ข้อ 163.7)
  const play = (m: Movie) =>
    api.playMovie(m.path).catch((e) => {
      toast({ kind: "bad", title: "เปิดเล่นไม่ได้", detail: String(e) });
      // โปรแกรมเล่นที่เลือกเองหาไม่เจอ พากลับไปตั้งที่หน้าตั้งค่า (สเปกข้อ 9)
      if (String(e).includes("หาโปรแกรมเล่นหนัง")) onPage("settings");
    });
  const reveal = (m: Movie) =>
    api.revealMovie(m.path).catch((e) => toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) }));
  const mm = useMovieMenu({
    adult,
    onJavBatch: (m) => setBatchMovies([m]),
    onJavRename: (m) => setRenameMovies([m]),
    movies,
    scanning,
    selId: sel,
    setSel,
    onPage,
    onPoster,
    onInfo,
    onCheck,
    onGraph,
    onBitrate,
    onAv,
    play,
    reveal,
    onWatch: (m, fs) => onWatch(m.path, m.id, fs),
    onGrab: (m) => onGrab(m.path, m.id),
  });
  // เลือกเรื่องไว้ สลับภาพปกกับตารางแล้วเลื่อนให้เรื่องนั้นอยู่กลางจอ (BUGS ข้อ 359.9 · ย้ายไป useKeepSel.ts ตอนแบ่งก้อน BUGS ข้อ 471.6)
  useCenterOnView(wrapRef, sel, view);
  // เรื่องที่กดอยู่ระดับเดิมตอนแผงขวาเปิดปิดแล้วชั้นวางเรียงใหม่ (BUGS ข้อ 178.24 · useKeepSel.ts)
  useKeepSel(wrapRef, sel);

  const orient = settings?.coverOrient ?? "tall";
  // โฟลเดอร์ที่ซ่อนจากชั้นวาง จัดการในเมนูโฟลเดอร์บนแถบชื่อ (BUGS ข้อ 178.19)
  const hidFolders = useHiddenFolders();
  const inScope = useMemo(
    () =>
      hidFolders.length && !adult
        ? movies.filter((m) => !isHiddenMovie(m, settings?.folders ?? [], hidFolders))
        : movies,
    [movies, hidFolders, settings?.folders, adult],
  );
  // ค้นหา ตัวกรอง และตัวเรียงของคลังหนังผู้ใหญ่ ย้ายไป useJavShelf.ts (เรียงตามวันออก กรองตามปี BUGS ข้อ 471.6)
  const { found, covered } = useJavShelf({
    inScope,
    query,
    adult,
    jav: jav.map,
    javFilter,
    javNameMode,
    javFavs,
    javTags: settings?.javTags,
    sort,
    reminder,
    orient,
  });
  const [filter, setFilterNow] = useState<CoverFilter>(filterMemo);
  const setFilter = (v: CoverFilter) => {
    filterMemo = v;
    setFilterNow(v);
  };
  const [star, setStarNow] = useState<StarFilter>(starMemo);
  const setStar = (v: StarFilter) => {
    starMemo = v;
    setStarNow(v);
  };
  // กรองดาวก่อน เลขบนปุ่มกรองปกจึงตรงกับที่เห็นบนชั้น
  const starred = useMemo(
    () => (star === "all" ? covered : covered.filter((m) => passStars(m, star))),
    [covered, star],
  );
  const counts = useMemo(() => {
    const c = { all: starred.length, file: 0, linked: 0, none: 0 };
    for (const m of starred) c[coverFrom(m)]++;
    return c;
  }, [starred]);
  const list = useMemo(
    () => (filter === "all" ? starred : starred.filter((m) => coverFrom(m) === filter)),
    [starred, filter],
  );
  const linkJob = useLinkJob();
  const resume = linkJob.resume ? linkJob.reply.waiting : 0;
  // แผงขวาขึ้นเฉพาะตอนกดเลือกเรื่อง ปิดได้ ชั้นวางกว้างขึ้น (พี่กัน 7 พ.ย. 2569 *"แถบนี้ เราอยากให้มันขึ้นตอนที่กดหนังนั้นๆ เเละมีปุ่มปิดได้ เราอยากห้มันเเสดงชั้นวางมากกว่า"*)
  const selected = list.find((m) => m.id === sel) ?? null;

  const missingFolders = folders.filter((f) => !f.ok);
  const low = useLowDrives();
  const pathText = settings?.folders.length
    ? settings.folders[0] + (settings.folders.length > 1 ? ` และอีก ${settings.folders.length - 1} โฟลเดอร์` : "")
    : "";

  const top = (
    <div className="topbar shelf-ttl" data-shelfttl>
      <div className="tbleft">
        <FolderMenu
          adult={adult}
          onSettings={() => {
            requestSettingsSec(adult ? "adult" : "folders");
            onPage("settings");
          }}
        />
        {/* ที่ว่างให้จับลากหน้าต่าง ระหว่างปุ่มโฟลเดอร์กับช่องค้นหา (BUGS ข้อ 347 พี่กันสั่ง "ขอที่ว่างขนาดพอประมาณ เอาตรงกลางเลย") */}
        <span className="ttl-drag" data-tauri-drag-region data-shelf-drag />
      </div>
      {/* ช่องค้นหาพื้นชมพูเข้มขึ้นนิดหน่อย · ทุกดาวกับเรียงตามรวมเป็นปุ่มเดียว · อ่านโฟลเดอร์ใหม่เหลือไอคอนเดียว (BUGS ข้อ 178.4) */}
      <SearchBox
        value={query}
        onChange={setQuery}
        placeholder={adult ? "ค้นหารหัส ชื่อเรื่อง นักแสดง สตูดิโอ" : "ค้นหาชื่อหนัง"}
        label={adult ? "ค้นหาคลังหนังผู้ใหญ่" : "ค้นหาชื่อหนัง"}
        swapLabel={found.swapped ? found.used : ""}
        width="100%"
      />
      <SortMenu
        sort={sort}
        onSort={(v) => update({ sort: v as typeof sort })}
        star={star}
        onStar={setStar}
        showStar={movies.length > 0}
        extra={adult ? JAV_SORTS : undefined}
      />
    </div>
  );
  // ค่าที่ชั้นวางปกติกับชั้นหนังผู้ใหญ่รับเหมือนกัน (BUGS ข้อ 694.6)
  const grid: GridProps = {
    multi: mm.multi,
    list: list,
    size: size,
    selId: selected?.id ?? null,
    onSel: (id) => setSel(selected?.id === id ? null : id),
    used: found.used,
    reminder: reminder,
    showNames: onlyImages ? false : (settings?.showNames ?? true),
    showDots: onlyImages ? false : (settings?.showDots ?? true),
    showFrames: settings?.showFrames ?? false,
    pending: scanning && !query && progress ? Math.max(0, progress.total - movies.length) : 0,
  };
  return (
    <>
      {ttl && createPortal(top, ttl)}
      <ShelfHead
        view={view}
        size={size}
        orient={orient}
        onSet={update}
        filter={filter}
        onFilter={setFilter}
        counts={movies.length > 0 ? counts : null}
        scanning={scanning}
        onScan={scan}
      />
      {adult && scopeFolders.length > 0 && (
        <JavFilterBar
          movies={movies}
          onlyImages={onlyImages}
          onOnlyImages={() => setOnlyImages((v) => !v)}
          filter={javFilter}
          onChange={setJavFilter}
          importing={importingNfo}
          onOpenBatch={() => setBatchMovies(list.length ? list : movies)}
          onOpenRename={() => setRenameMovies(list.length ? list : movies)}
          onImportAll={async () => {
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
            toast({
              kind: ok > 0 ? "ok" : "info",
              title: ok > 0 ? `นำเข้า .nfo แล้ว ${ok} เรื่อง` : "ไม่พบไฟล์ .nfo ในโฟลเดอร์",
            });
          }}
        />
      )}
      <div className="content">
        <div className="shelfwrap" ref={wrapRef} onContextMenu={mm.onContextMenu} onClickCapture={mm.onClickCapture}>
          <ShelfNotices
            resume={resume}
            low={low}
            scanning={scanning}
            progress={progress}
            pathText={pathText}
            missingFolders={missingFolders}
            scan={scan}
            onPage={onPage}
          />
          {/* ยังไม่ตั้งโฟลเดอร์ แต่มีเรื่องที่ติดป้ายย้ายมา ขึ้นชั้นวางตามปกติ (BUGS ข้อ 365.5) */}
          {adult && scopeFolders.length === 0 && movies.length === 0 ? (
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
            ((scanning && movies.length === 0) || skelPreview ? (
              <SkeletonShelf size={size} ratio={adult ? javSlot("tall") : undefined} />
            ) : view === "grid" ? (
              adult ? (
                <JavGrid
                  {...grid}
                  orient={orient}
                  javMap={jav.map}
                  javNameMode={javNameMode}
                  javFavActresses={javFavs}
                />
              ) : (
                <ShelfGrid {...grid} />
              )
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
          )}
        </div>
        {selected && (
          <Detail
            m={selected}
            adult={adult}
            // กดชื่อเดิมซ้ำเลิกกรอง (BUGS ข้อ 584.36 พี่กัน "กดอีกรอบมันต้องยอกลเลิกกรอง")
            onFilterActress={
              adult ? (name) => setJavFilter((f) => ({ ...f, actress: f.actress === name ? "" : name })) : undefined
            }
            onFilterStudio={
              adult ? (name) => setJavFilter((f) => ({ ...f, studio: f.studio === name ? "" : name })) : undefined
            }
            onFilterLabel={
              adult ? (name) => setJavFilter((f) => ({ ...f, label: f.label === name ? "" : name })) : undefined
            }
            onFilterSeries={
              adult ? (name) => setJavFilter((f) => ({ ...f, series: f.series === name ? "" : name })) : undefined
            }
            onFilterTag={adult ? (tag) => setJavFilter((f) => ({ ...f, tag: f.tag === tag ? "" : tag })) : undefined}
            javActive={adult ? javFilter : undefined}
            onOpenBatch={adult ? () => setBatchMovies([selected]) : undefined}
            onOpenRename={adult ? () => setRenameMovies([selected]) : undefined}
            showFrames={settings?.showFrames ?? false}
            scanning={scanning}
            reminder={reminder}
            onPage={onPage}
            onCheck={onCheck}
            onGraph={onGraph}
            onBitrate={onBitrate}
            onAv={onAv}
            onPoster={onPoster}
            onMerge={onMerge}
            onInfo={() => onInfo(selected.id)}
            onClose={() => {
              setSel(null);
              if (adult) setJavFilter(NO_JAV_FILTER);
            }}
            renameAsk={mm.renameFor === selected.id}
            onRenameAsked={mm.renameDone}
            unlinkAsk={mm.unlinkFor === selected.id}
            onUnlinkAsked={mm.unlinkDone}
            onPlay={() => play(selected)}
            onWatch={(fs) => onWatch(selected.path, selected.id, fs)}
            onGrab={() => onGrab(selected.path, selected.id)}
            onReveal={() => reveal(selected)}
          />
        )}
      </div>
      {mm.node}
      {adult && batchMovies && (
        <JavBatchDialog
          open
          movies={batchMovies}
          onClose={() => setBatchMovies(null)}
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
