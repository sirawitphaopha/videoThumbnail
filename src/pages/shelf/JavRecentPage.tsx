/* หน้า "ดึงล่าสุด" (เมนูแยกในแถบซ้าย) — ดูปกคู่รายละเอียด AV ที่ดึงมาล่าสุด กรองได้ครบทุกช่อง + ปรับขนาดปก/ดูแค่รูปได้ */
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import SearchBox from "../../components/SearchBox";
import Dropdown from "../../components/Dropdown";
import { Seg } from "../../components/ui";
import { IcClock, IcCoverL, IcCoverM, IcCoverS, IcLike, IcPoster, IcTall, IcWide, LIKE_PINK } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { api, type Movie } from "../../lib/api";
import { useLibrary } from "../../lib/library";
import { actressLabel, isFavActress, javMetaTime, useJavMeta } from "../../lib/javMeta";
import { scopeOf, scopeRules } from "../../lib/adultScope";
import { useSettings } from "../../lib/settings";
import { searchByName } from "../../lib/thaiSearch";
import type { PosterStart } from "../poster/PosterPage";
import type { CheckReq } from "../check/CheckPage";
import type { Page } from "../../components/Sidebar";
import { withCover } from "./ShelfGrid";
import { Detail } from "./Detail";
import JavRecentView from "./JavRecentView";
import JavBatchDialog from "./JavBatchDialog";
import { type JavFilter } from "./JavParts";
import { useTtlAlign } from "./useTtlAlign";

export default function JavRecentPage(p: {
  onWatch: (path: string, id: string, fromStart?: boolean) => void;
  onGrab: (path: string, id: string) => void;
  onPage: (pg: Page) => void;
  onPoster: (path: string) => void;
  onMerge: (path: string, image: PosterStart) => void;
  onInfo: (id: string) => void;
  onCheck: (r: CheckReq) => void;
  onGraph: (path: string) => void;
  onBitrate: (path: string) => void;
  onAv: (path: string) => void;
}) {
  const { settings, update } = useSettings();
  const { movies: allMovies, scanning } = useLibrary();
  const jav = useJavMeta();
  const toast = useToast();

  const [query, setQuery] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [onlyImages, setOnlyImages] = useState(false);
  const [javFilter, setJavFilter] = useState<JavFilter>({ actress: "", studio: "", tag: "", state: "all", favOnly: false });

  const mode = settings?.javNameMode ?? "romaji";
  const favs = settings?.javFavActresses ?? [];
  const size = settings?.coverSize ?? "m";
  const orient = settings?.coverOrient ?? "tall";
  const reminder = settings?.recheckReminderDays ?? 30;

  // แยกคลังด้วยตัวช่วยกลาง โฟลเดอร์ที่ยาวที่สุดกับป้ายที่ติดเอง (BUGS ข้อ 365.1 365.5 · lib/adultScope.ts)
  const adultMovies = useMemo(() => {
    const rules = scopeRules(settings);
    return allMovies.filter((m) => scopeOf(m, rules) === "adult" && !!jav.map[m.id]);
  }, [allMovies, settings?.folders, settings?.adultFolders, settings?.javScopeOverride, jav.map]); // eslint-disable-line react-hooks/exhaustive-deps

  // เรื่องในคลังหนังผู้ใหญ่ทั้งหมด (รวมที่ยังไม่มีข้อมูล) ใช้กับปุ่มดึงข้อมูลและนำเข้า .nfo ในหน้าว่าง (BUGS ข้อ 369.1 พี่กันทัก "ไหนปุ่มดึงรหัส")
  const allAdult = useMemo(() => {
    const rules = scopeRules(settings);
    return allMovies.filter((m) => scopeOf(m, rules) === "adult");
  }, [allMovies, settings?.folders, settings?.adultFolders, settings?.javScopeOverride]); // eslint-disable-line react-hooks/exhaustive-deps
  const noMeta = useMemo(() => allAdult.filter((m) => !jav.map[m.id]), [allAdult, jav.map]);
  const [batch, setBatch] = useState<Movie[] | null>(null);
  const [importing, setImporting] = useState(false);
  const importAll = async () => {
    setImporting(true);
    let ok = 0;
    try { for (const m of allAdult) { try { if (await jav.importNfo(m.id, m.path)) ok++; } catch { /* ข้ามเรื่องที่อ่านไม่ได้ */ } } }
    finally { setImporting(false); }
    toast({ kind: ok > 0 ? "ok" : "info", title: ok > 0 ? `นำเข้า .nfo แล้ว ${ok} เรื่อง` : "ไม่พบไฟล์ .nfo ในโฟลเดอร์ของคลังหนังผู้ใหญ่" });
  };

  const ttl = useTtlAlign(adultMovies.length);

  const actresses = useMemo(() => [...new Set(
    adultMovies.flatMap((m) => (jav.map[m.id]?.actresses ?? []).map((a) => actressLabel(a, mode)).filter(Boolean)),
  )].sort((a, b) => {
    const fa = isFavActress(favs, a) ? 0 : 1;
    const fb = isFavActress(favs, b) ? 0 : 1;
    return fa !== fb ? fa - fb : a.localeCompare(b);
  }), [adultMovies, jav.map, mode, favs]);

  const studios = useMemo(() => [...new Set(
    adultMovies.map((m) => jav.map[m.id]?.studio ?? "").filter(Boolean),
  )].sort((a, b) => a.localeCompare(b)), [adultMovies, jav.map]);

  const tags = useMemo(() => [...new Set(
    adultMovies.flatMap((m) => jav.map[m.id]?.tags ?? []).filter(Boolean),
  )].sort((a, b) => a.localeCompare(b)), [adultMovies, jav.map]);

  const found = useMemo(() => searchByName(adultMovies, query, (m) => {
    const x = jav.map[m.id];
    if (!x) return m.name;
    return [m.name, x.code, x.titleOrig, x.titleEn, x.studio, ...x.actresses.map((a) => `${a.name} ${a.romaji} ${a.kanji}`), ...x.tags].filter(Boolean).join(" ");
  }), [adultMovies, query, jav.map]);

  const list = useMemo(() => {
    return found.items
      .filter((m) => {
        const x = jav.map[m.id];
        if (!x) return false;
        if (javFilter.actress && !(x.actresses ?? []).some((a) => actressLabel(a, mode) === javFilter.actress)) return false;
        if (javFilter.favOnly && !(x.actresses ?? []).some((a) => isFavActress(favs, actressLabel(a, mode)))) return false;
        if (javFilter.studio && x.studio !== javFilter.studio) return false;
        if (javFilter.tag && !(x.tags ?? []).includes(javFilter.tag)) return false;
        return true;
      })
      .sort((a, b) => javMetaTime(jav.map[b.id]) - javMetaTime(jav.map[a.id]))
      .map((m) => withCover(m, orient));
  }, [found.items, jav.map, javFilter, mode, favs, orient]);

  const selected = list.find((m) => m.id === sel) ?? null;

  const play = (m: Movie) => api.playMovie(m.path).catch((e) => {
    toast({ kind: "bad", title: "เปิดเล่นไม่ได้", detail: String(e) });
    if (String(e).includes("หาโปรแกรมเล่นหนัง")) p.onPage("settings");
  });
  const reveal = (m: Movie) => api.revealMovie(m.path).catch((e) => toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) }));

  const top = (
    <div className="topbar shelf-ttl" data-shelfttl>
      <div className="tbleft">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontWeight: 700, fontSize: 13.5, color: "var(--txt)" }}>
          <IcClock size={15} />ดึงล่าสุด ({adultMovies.length})
        </span>
        <span className="ttl-drag" data-tauri-drag-region />
      </div>
      <SearchBox value={query} onChange={setQuery} placeholder="ค้นหารหัส ชื่อเรื่อง นักแสดง สตูดิโอ" label="ค้นหาหนังที่ดึงล่าสุด" swapLabel={found.swapped ? found.used : ""} width="100%" />
      <div />
    </div>
  );

  const hasAnyFilter = !!(javFilter.actress || javFilter.studio || javFilter.tag || javFilter.favOnly);

  return (
    <>
      {ttl && createPortal(top, ttl)}
      <div className="topbar shelfhead solo">
        <div className="small" style={{ color: "var(--txt2)", paddingLeft: 4, alignSelf: "center" }}>
          เรียงจากเรื่องที่ดึง/บันทึกข้อมูลล่าสุด ({list.length} เรื่อง)
        </div>
        <div />
        <Seg small label="ขนาดปก" value={size} onChange={(v) => void update({ coverSize: v })}
          options={[{ value: "s", label: <><IcCoverS />เล็ก</> }, { value: "m", label: <><IcCoverM />กลาง</> }, { value: "l", label: <><IcCoverL />ใหญ่</> }]} />
        <div className="tborient">
          <Seg small label="ดูปก" value={orient} onChange={(v) => void update({ coverOrient: v })}
            options={[{ value: "tall", label: <><IcTall />ปกตั้ง</> }, { value: "wide", label: <><IcWide />ปกนอน</> }]} />
          <button
            type="button"
            className={onlyImages ? "btn btn-main btn-sm" : "btn btn-ghost btn-sm"}
            style={{ margin: "0 4px" }}
            aria-pressed={onlyImages}
            onClick={() => setOnlyImages((v) => !v)}
          >
            <IcPoster size={14} />ดูแค่รูป
          </button>
        </div>
      </div>

      <div className="javbar" data-jav-bar>
        <Dropdown label="กรองนักแสดง" value={javFilter.actress} onChange={(v) => setJavFilter({ ...javFilter, actress: v })}
          options={[{ value: "", label: `นักแสดงทั้งหมด (${actresses.length})` }, ...actresses.map((a) => ({ value: a, label: isFavActress(favs, a) ? `♥ ${a}` : a }))]} />
        <button
          type="button"
          className={javFilter.favOnly ? "btn btn-main btn-sm" : "btn btn-ghost btn-sm"}
          aria-pressed={javFilter.favOnly}
          onClick={() => setJavFilter({ ...javFilter, favOnly: !javFilter.favOnly })}
        >
          <IcLike size={14} fill={javFilter.favOnly || favs.length > 0} stroke={javFilter.favOnly ? "#fff" : LIKE_PINK} />
          นักแสดงที่ชอบ{favs.length > 0 ? ` (${favs.length})` : ""}
        </button>
        <Dropdown label="กรองสตูดิโอ" value={javFilter.studio} onChange={(v) => setJavFilter({ ...javFilter, studio: v })}
          options={[{ value: "", label: `สตูดิโอทั้งหมด (${studios.length})` }, ...studios.map((s) => ({ value: s, label: s }))]} />
        <Dropdown label="กรองแท็ก" value={javFilter.tag} onChange={(v) => setJavFilter({ ...javFilter, tag: v })}
          options={[{ value: "", label: `แท็กทั้งหมด (${tags.length})` }, ...tags.map((t) => ({ value: t, label: `#${t}` }))]} />
        {hasAnyFilter && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setJavFilter({ actress: "", studio: "", tag: "", state: "all", favOnly: false })}>ล้างตัวกรอง</button>
        )}
      </div>

      <div className="content">
        <div className="shelfwrap">
          <JavRecentView
            movies={list}
            javMap={jav.map}
            selId={selected?.id ?? null}
            used={found.used}
            size={size}
            orient={orient}
            onlyImages={onlyImages}
            onSel={(id) => setSel(selected?.id === id ? null : id)}
            onPlay={play}
            onFilterActress={(name) => setJavFilter((f) => ({ ...f, actress: name }))}
            onFilterStudio={(name) => setJavFilter((f) => ({ ...f, studio: name }))}
            onFilterTag={(tag) => setJavFilter((f) => ({ ...f, tag }))}
            onCoverCrop={p.onMerge}
            adultTotal={allAdult.length} noMeta={noMeta.length} importing={importing}
            onOpenBatch={() => setBatch(noMeta.length ? noMeta : allAdult)} onImportAll={() => void importAll()}
          />
        </div>
        {selected && (
          <Detail key={selected.id} m={selected} adult
            onFilterActress={(name) => setJavFilter((f) => ({ ...f, actress: name }))}
            onFilterStudio={(name) => setJavFilter((f) => ({ ...f, studio: name }))}
            onFilterTag={(tag) => setJavFilter((f) => ({ ...f, tag }))}
            showFrames={settings?.showFrames ?? false} scanning={scanning} reminder={reminder}
            onPage={p.onPage} onCheck={p.onCheck} onGraph={p.onGraph} onBitrate={p.onBitrate} onAv={p.onAv}
            onPoster={p.onPoster} onMerge={p.onMerge} onInfo={() => p.onInfo(selected.id)} onClose={() => setSel(null)}
            onPlay={() => play(selected)} onWatch={(fs) => p.onWatch(selected.path, selected.id, fs)}
            onGrab={() => p.onGrab(selected.path, selected.id)} onReveal={() => reveal(selected)} />
        )}
      </div>
      {batch && <JavBatchDialog open movies={batch} onClose={() => setBatch(null)} onCoverCrop={p.onMerge} />}
    </>
  );
}
