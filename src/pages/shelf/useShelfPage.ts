/* ค่ากับงานของหน้าชั้นวาง แยกคลัง ค้นหา กรอง เรียง เรื่องที่เลือก · แยกจาก ShelfPage.tsx (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน */
import { useMemo, useRef, useState } from "react";
import type { Page } from "../../components/Sidebar";
import { useToast } from "../../components/Toasts";
import { api, type Movie } from "../../lib/api";
import { useJavMeta } from "../../lib/javMeta";
import { useLibrary } from "../../lib/library";
import { usePageActive } from "../../lib/pageActive";
import { useLinkJob } from "../../lib/linkJob";
import { useSettings } from "../../lib/settings";
import { useByDay } from "../../lib/shelfDays";
import { useSkelPreview } from "../../lib/skelPreview";
import type { CheckReq } from "../check/CheckPage";
import type { PosterStart } from "../poster/PosterPage";
import type { GridProps } from "./bookParts";
import { isHiddenMovie, useHiddenFolders } from "./FolderMenu";
import { NO_JAV_FILTER, type JavFilter } from "./JavFilterBar";
import { useLowDrives } from "./ShelfNotices";
import { useJavShelf } from "./useJavShelf";
import { breaksDays } from "./todoSort";
import { useCenterOnView, useKeepSel } from "./useKeepSel";
import { useMovieMenu } from "./useMovieMenu";
import { useScopeMovies } from "./useScopeMovies";
import { narrowOf, useShelfList } from "./useShelfList";
import { useTtlAlign } from "./useTtlAlign";

/** sel เก็บที่ตัวโปรแกรม (App) ไม่ใช่ในหน้านี้ · ไปหน้าข้อมูลไฟล์หรือใส่โปสเตอร์แล้วกลับมา ต้องยังเลือกเรื่องเดิมอยู่ */
export type ShelfProps = {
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
};
export type ShelfState = ReturnType<typeof useShelfPage>;

/** ชิ้นเดิมตลอด การ์ดบนชั้นไม่เห็นว่าเปลี่ยน */
const NO_FAVS: string[] = [];
export function useShelfPage(p: ShelfProps) {
  const {
    adult = false,
    onPage,
    onPoster,
    onInfo,
    onCheck,
    onGraph,
    onBitrate,
    onAv,
    onWatch,
    onGrab,
    sel,
    setSel,
  } = p;
  const { settings, update } = useSettings();
  const { movies: allMovies, folders, scanning, progress, scan } = useLibrary();
  const jav = useJavMeta();
  const javNameMode = settings?.javNameMode ?? "romaji";
  const javFavs = settings?.javFavActresses ?? NO_FAVS;
  const [javFilter, setJavFilter] = useState<JavFilter>(NO_JAV_FILTER);
  const [onlyImages, setOnlyImages] = useState(false);
  const [importingNfo, setImportingNfo] = useState(false);
  /** เรื่องที่ส่งเข้าหน้าต่างดึงข้อมูล · picked ผู้ใช้ชี้เรื่องมาเอง เลือกไว้ให้ครบทุกเรื่อง */
  const [batchMovies, setBatchMovies] = useState<{ list: Movie[]; picked: boolean; ask: number } | null>(null);
  /** ดึงอยู่หรือมีผลรอยืนยัน กลับไปหน้าต่างเดิม ไม่เริ่มงานซ้อน (BUGS ข้อ 1441.1) */
  const openBatch = (list: Movie[], picked: boolean) =>
    setBatchMovies((cur) => (cur ? { ...cur, ask: cur.ask + 1 } : { list, picked, ask: 0 }));
  const [renameMovies, setRenameMovies] = useState<Movie[] | null>(null);
  /** หน้าต่างบันทึกชั้นสันกล่องเป็นรูป เปิดอยู่ไหม */
  const [shot, setShot] = useState(false);
  const { scopeFolders, movies, mine } = useScopeMovies(adult, allMovies);
  /** กำลังอ่านโฟลเดอร์ของคลังนี้หรือของอีกคลัง ยังไม่รู้เป็นว่าง (BUGS ข้อ 1424.2) */
  const reading = scanning && progress?.last ? { here: mine(progress.last), root: progress.last.root } : null;
  const toast = useToast();
  const skelPreview = useSkelPreview();
  const [query, setQuery] = useState("");
  // แถวบนขึ้นแถบชื่อโปรแกรมตอนหน้าชั้นวางเปิดอยู่ ช่องค้นหากับปุ่มเรียงตรงแนวปุ่มในแถวล่าง (BUGS ข้อ 178 178.5 · useTtlAlign.ts)
  const ttl = useTtlAlign(movies.length);
  const reminder = settings?.recheckReminderDays ?? 30;
  const view = (adult && settings?.javView) || (settings?.viewMode ?? "grid");
  // สันกล่องจำการเรียงของตัวเอง เปิดมาครั้งแรกเรียงตามค่าย (BUGS ข้อ 1385)
  const spine = view === "spine",
    sort = (spine ? settings?.spineSort : settings?.sort) ?? (spine ? "studio" : "name-asc");
  // กดเรียงอีกครั้งแม้แบบเดิม หรือกลับเข้าหน้านี้ คือเรียงใหม่ ระหว่างนั้นการ์ดอยู่ที่เดิม (BUGS ข้อ 1441.6 · useTodoSort.ts)
  const [turn, setTurn] = useState(0),
    active = usePageActive(),
    [seen, setSeen] = useState(active);
  if (seen !== active) {
    setSeen(active);
    if (active) setTurn(turn + 1);
  }
  const setSort = (v: string) => {
    setTurn(turn + 1);
    void update(spine ? { spineSort: v } : { sort: v });
  };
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
    onJavBatch: (list) => openBatch(list, true),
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
    turn,
    reminder,
    orient,
  });
  const byDay = useByDay() && adult && view === "grid" && !breaksDays(sort);
  const { filter, setFilter, star, setStar, counts, list, wave } = useShelfList({
    covered,
    jav: jav.map,
    byDay,
    asc: sort === "release-asc",
    narrowed: narrowOf(javFilter),
  });
  const linkJob = useLinkJob();
  const resume = linkJob.resume ? linkJob.reply.waiting : 0;
  // แผงขวาขึ้นเฉพาะตอนกดเลือกเรื่อง ปิดได้ ชั้นวางกว้างขึ้น (พี่กัน 7 พ.ย. 2569 *"แถบนี้ เราอยากให้มันขึ้นตอนที่กดหนังนั้นๆ เเละมีปุ่มปิดได้ เราอยากห้มันเเสดงชั้นวางมากกว่า"*)
  const selected = list.find((m) => m.id === sel) ?? null;

  const missingFolders = folders.filter((f) => !f.ok);
  const low = useLowDrives();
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
    pending: scanning && !query && progress && reading?.here ? Math.max(0, progress.total - movies.length) : 0,
  };

  return {
    settings,
    update,
    movies,
    folders,
    scanning,
    progress,
    scan,
    jav,
    javNameMode,
    javFavs,
    javFilter,
    setJavFilter,
    onlyImages,
    setOnlyImages,
    importingNfo,
    setImportingNfo,
    batchMovies,
    setBatchMovies,
    openBatch,
    shot,
    setShot,
    renameMovies,
    setRenameMovies,
    scopeFolders,
    toast,
    skelPreview,
    query,
    setQuery,
    ttl,
    reminder,
    sort,
    setSort,
    view,
    size,
    wrapRef,
    play,
    reveal,
    mm,
    orient,
    found,
    byDay,
    filter,
    setFilter,
    star,
    setStar,
    counts,
    list,
    wave,
    resume,
    selected,
    missingFolders,
    low,
    reading,
    grid,
  };
}
