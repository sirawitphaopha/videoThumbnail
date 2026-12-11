/* ส่วนเสริมของหน้าคลังหนังผู้ใหญ่ (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 2)
   แถบกรองนักแสดง/สตูดิโอ · การ์ดข้อมูลในแผงรายละเอียดขวา (Detail.tsx) · หน้าต่างแก้ข้อมูลรายเรื่อง */
import { useEffect, useState } from "react";
import Dialog from "../../components/Dialog";
import Dropdown from "../../components/Dropdown";
import { IbPencil, IbTick, IcFile, IcLike, IcLink, IcPoster, IcRefresh, IcSearch, LIKE_PINK } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, type JavMeta, type Movie } from "../../lib/api";
import { actressLabel, isFavActress, toggleFavActress, useJavMeta } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";
import JavWebDialog from "./JavWebDialog";

export type JavFilter = { actress: string; studio: string; tag: string; state: "all" | "has" | "none"; favOnly: boolean };

export function JavFilterBar(p: {
  movies: Movie[];
  onlyImages: boolean;
  onOnlyImages: () => void;
  filter: JavFilter;
  onChange: (f: JavFilter) => void;
  onImportAll: () => void;
  onOpenBatch: () => void;
  onOpenRename: () => void;
  importing: boolean;
}) {
  const { map } = useJavMeta();
  const { settings } = useSettings();
  const mode = settings?.javNameMode ?? "romaji";
  const favs = settings?.javFavActresses ?? [];

  const actresses = [...new Set(
    p.movies.flatMap((m) => (map[m.id]?.actresses ?? []).map((a) => actressLabel(a, mode)).filter(Boolean)),
  )].sort((a, b) => {
    const fa = isFavActress(favs, a) ? 0 : 1;
    const fb = isFavActress(favs, b) ? 0 : 1;
    return fa !== fb ? fa - fb : a.localeCompare(b);
  });

  const studios = [...new Set(
    p.movies.map((m) => map[m.id]?.studio ?? "").filter(Boolean),
  )].sort((a, b) => a.localeCompare(b));

  const tags = [...new Set(
    p.movies.flatMap((m) => map[m.id]?.tags ?? []).filter(Boolean),
  )].sort((a, b) => a.localeCompare(b));

  const actOpts = [
    { value: "", label: `นักแสดงทั้งหมด (${actresses.length})` },
    ...actresses.map((a) => ({ value: a, label: isFavActress(favs, a) ? `♥ ${a}` : a })),
  ];
  const stuOpts = [{ value: "", label: `สตูดิโอทั้งหมด (${studios.length})` }, ...studios.map((s) => ({ value: s, label: s }))];
  const tagOpts = [{ value: "", label: `แท็กทั้งหมด (${tags.length})` }, ...tags.map((t) => ({ value: t, label: `#${t}` }))];
  const stOpts: { value: "all" | "has" | "none"; label: string }[] = [
    { value: "all", label: "ข้อมูลทั้งหมด" },
    { value: "has", label: "มีข้อมูลแล้ว" },
    { value: "none", label: "ยังไม่มีข้อมูล" },
  ];

  const hasAny = !!(p.filter.actress || p.filter.studio || p.filter.tag || p.filter.favOnly || p.filter.state !== "all");

  return (
    <div className="javbar" data-jav-bar>
      <Dropdown search label="กรองนักแสดง" value={p.filter.actress} onChange={(v) => p.onChange({ ...p.filter, actress: v })} options={actOpts} />
      <button
        type="button"
        className={p.filter.favOnly ? "btn btn-main btn-sm" : "btn btn-ghost btn-sm"}
        aria-pressed={p.filter.favOnly}
        title="แสดงเฉพาะเรื่องที่มีนักแสดงที่กดหัวใจไว้"
        onClick={() => p.onChange({ ...p.filter, favOnly: !p.filter.favOnly })}
      >
        <IcLike size={14} fill={p.filter.favOnly || favs.length > 0} stroke={p.filter.favOnly ? "#fff" : LIKE_PINK} />
        นักแสดงที่ชอบ{favs.length > 0 ? ` (${favs.length})` : ""}
      </button>
      <Dropdown search label="กรองสตูดิโอ" value={p.filter.studio} onChange={(v) => p.onChange({ ...p.filter, studio: v })} options={stuOpts} />
      <Dropdown search label="กรองแท็ก" value={p.filter.tag} onChange={(v) => p.onChange({ ...p.filter, tag: v })} options={tagOpts} />
      <Dropdown label="สถานะข้อมูล" value={p.filter.state} onChange={(v) => p.onChange({ ...p.filter, state: v })} options={stOpts} />
      {hasAny && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => p.onChange({ actress: "", studio: "", tag: "", state: "all", favOnly: false })}>ล้างตัวกรอง</button>
      )}
      <span style={{ flex: 1 }} />
      <button
        type="button"
        className={p.onlyImages ? "btn btn-main btn-sm" : "btn btn-ghost btn-sm"}
        aria-pressed={p.onlyImages}
        title="ซ่อนข้อความ แสดงเฉพาะรูปปก"
        onClick={p.onOnlyImages}
      >
        <IcPoster size={14} />ดูแค่รูป
      </button>
      <button type="button" className="btn btn-ghost btn-sm" disabled={p.importing || p.movies.length === 0} onClick={p.onImportAll}>
        {p.importing ? <span className="spinner" /> : <IcFile size={14} />}
        {p.importing ? "กำลังอ่าน .nfo…" : "นำเข้า .nfo ทั้งหมด"}
      </button>
      <button type="button" className="btn btn-ghost btn-sm" disabled={p.movies.length === 0} onClick={p.onOpenRename}>
        <IbPencil size={14} />ตั้งชื่อตามรหัส
      </button>
      <button type="button" className="btn btn-main btn-sm" disabled={p.movies.length === 0} onClick={p.onOpenBatch}>
        <IcSearch size={14} />ดึงข้อมูลจากรหัส ({p.movies.length})
      </button>
    </div>
  );
}

export function JavDetailCard(p: {
  m: Movie;
  onFilterActress?: (name: string) => void;
  onFilterStudio?: (name: string) => void;
  onFilterTag?: (tag: string) => void;
  onOpenBatch?: () => void;
  onOpenRename?: () => void;
}) {
  const { map, importNfo, exportNfo } = useJavMeta();
  const { settings, update } = useSettings();
  const toast = useToast();
  const mode = settings?.javNameMode ?? "romaji";
  const favs = settings?.javFavActresses ?? [];
  const meta = map[p.m.id];
  const [editOpen, setEditOpen] = useState(false);
  const [webOpen, setWebOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const doImport = async () => {
    setBusy(true);
    try {
      const got = await importNfo(p.m.id, p.m.path);
      if (got) toast({ kind: "ok", title: "อ่าน .nfo แล้ว", detail: got.code || p.m.name });
      else toast({ kind: "info", title: "ไม่พบไฟล์ .nfo", detail: "ไม่มีไฟล์ .nfo ชื่อเดียวกันข้างไฟล์หนัง" });
    } catch (e) {
      toast({ kind: "bad", title: "อ่าน .nfo ไม่สำเร็จ", detail: String(e) });
    } finally { setBusy(false); }
  };

  const doExport = async () => {
    setBusy(true);
    try {
      const out = await exportNfo(p.m.id, p.m.path);
      toast({ kind: "ok", title: "ส่งออก .nfo แล้ว", detail: out });
    } catch (e) {
      toast({ kind: "bad", title: "ส่งออก .nfo ไม่สำเร็จ", detail: String(e) });
    } finally { setBusy(false); }
  };

  return (
    <>
      <div className="javcard" data-jav-card>
        <div className="javcard-head">
          <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
            <span className="javpill code">{meta?.code || "ยังไม่มีรหัส"}</span>
            {meta?.source ? <span className="javpill ok">{meta.source}</span> : <span className="javpill warn">ยังไม่ดึง</span>}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" style={{ height: 26, padding: "0 8px", fontSize: 12 }} onClick={() => setEditOpen(true)}>
            <IbPencil size={13} />แก้ข้อมูล
          </button>
        </div>
        {meta?.titleOrig ? <div className="javcard-ttl">{meta.titleOrig}</div> : null}
        {meta?.titleEn && meta.titleEn !== meta.titleOrig ? (
          <div className="small" style={{ color: "var(--txt2)" }}>
            {meta.titleEn}{meta.releaseDate ? <> · วางขาย <span className="nw">{meta.releaseDate}</span></> : null}
          </div>
        ) : meta?.releaseDate ? (
          <div className="small" style={{ color: "var(--txt2)" }}>วางขาย <span className="nw">{meta.releaseDate}</span></div>
        ) : null}
        {!meta && <div className="small" style={{ color: "var(--txt3)" }}>ยังไม่มีข้อมูลเรื่องนี้ กดแก้ข้อมูลหรืออ่านจากไฟล์ .nfo</div>}
        {(meta?.actresses.length || meta?.studio || meta?.tags.length) ? (
          <div className="javchips">
            {meta?.actresses.map((a, i) => {
              const lbl = actressLabel(a, mode);
              const fav = isFavActress(favs, lbl);
              return (
                <span key={lbl + i} className={"javchip act javchip-wrap" + (fav ? " fav" : "")}>
                  <button type="button" className="javchip-btn" title="กดเพื่อกรองเฉพาะเรื่องของนักแสดงคนนี้" onClick={() => p.onFilterActress?.(lbl)}>
                    {lbl}
                  </button>
                  <button type="button" className="javchip-heart" aria-label={fav ? "เลิกกดหัวใจ" : "กดหัวใจนักแสดง"} aria-pressed={fav} title={fav ? "เลิกกดหัวใจ" : "กดหัวใจนักแสดงที่ชอบ"} onClick={() => void update({ javFavActresses: toggleFavActress(favs, lbl) })}>
                    <IcLike size={12} fill={fav} stroke={fav ? LIKE_PINK : "currentColor"} />
                  </button>
                </span>
              );
            })}
            {meta?.studio && (
              <button type="button" className="javchip studio" title="กดเพื่อกรองเฉพาะค่ายนี้" onClick={() => p.onFilterStudio?.(meta.studio)}>
                {meta.studio}
              </button>
            )}
            {meta?.tags.map((t) => (
              <button key={t} type="button" className="javchip" style={{ cursor: "pointer" }} title="กดเพื่อกรองเฉพาะแท็กนี้" onClick={() => p.onFilterTag?.(t)}>#{t}</button>
            ))}
          </div>
        ) : null}
        <div className="javcard-acts">
          {p.onOpenBatch && <button type="button" className="btn btn-main btn-sm" style={{ gridColumn: "1 / -1" }} onClick={p.onOpenBatch}><IcSearch size={13} />ดึงข้อมูลจากรหัส</button>}
          <button type="button" className="btn btn-ghost btn-sm" style={{ gridColumn: "1 / -1" }} onClick={() => setWebOpen(true)}><IcLink size={13} />เปิดเว็บหาข้อมูล (JavBus / JavLibrary)</button>
          {p.onOpenRename && <button type="button" className="btn btn-ghost btn-sm" onClick={p.onOpenRename}><IbPencil size={13} />ตั้งชื่อตามรหัส</button>}
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={doImport}><IcRefresh size={13} />อ่าน .nfo</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !meta} onClick={doExport}><IcFile size={13} />ส่งออก .nfo</button>
        </div>
      </div>
      <JavEditDialog open={editOpen} onClose={() => setEditOpen(false)} m={p.m} meta={meta} />
      {webOpen && <JavWebDialog open onClose={() => setWebOpen(false)} m={p.m} initialCode={meta?.code || ""} />}
    </>
  );
}

function JavEditDialog(p: { open: boolean; onClose: () => void; m: Movie; meta?: JavMeta }) {
  const { save, importNfo } = useJavMeta();
  const { settings, update } = useSettings();
  const favs = settings?.javFavActresses ?? [];
  const toast = useToast();
  const [code, setCode] = useState("");
  const [date, setDate] = useState("");
  const [titleOrig, setTitleOrig] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [studio, setStudio] = useState("");
  const [series, setSeries] = useState("");
  const [director, setDirector] = useState("");
  const [acts, setActs] = useState("");
  const [tags, setTags] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!p.open) return;
    const x = p.meta;
    setCode(x?.code ?? "");
    setDate(x?.releaseDate ?? "");
    setTitleOrig(x?.titleOrig ?? "");
    setTitleEn(x?.titleEn ?? "");
    setStudio(x?.studio ?? "");
    setSeries(x?.series ?? "");
    setDirector(x?.director ?? "");
    setActs((x?.actresses ?? []).map((a) => a.romaji || a.name || a.kanji).join(", "));
    setTags((x?.tags ?? []).join(", "));
  }, [p.open, p.meta]);

  const parseFromName = async () => {
    try {
      const r = await javApi.parseCode(p.m.name + "." + p.m.ext);
      if (r.code) {
        setCode(r.code);
        toast({ kind: "ok", title: "แกะรหัสได้", detail: r.code });
      } else {
        toast({ kind: "info", title: "แกะรหัสจากชื่อไฟล์ไม่เจอ", detail: p.m.name });
      }
    } catch (e) {
      toast({ kind: "bad", title: "แกะรหัสไม่ได้", detail: String(e) });
    }
  };

  const readNfo = async () => {
    setBusy(true);
    try {
      const got = await importNfo(p.m.id, p.m.path);
      if (got) {
        toast({ kind: "ok", title: "อ่านข้อมูลจาก .nfo แล้ว" });
        p.onClose();
      } else {
        toast({ kind: "info", title: "ไม่พบไฟล์ .nfo ข้างไฟล์หนัง" });
      }
    } catch (e) {
      toast({ kind: "bad", title: "อ่าน .nfo ไม่สำเร็จ", detail: String(e) });
    } finally { setBusy(false); }
  };

  const submit = async () => {
    setBusy(true);
    try {
      const actresses = acts.split(",").map((s) => s.trim()).filter(Boolean).map((name) => ({
        name,
        romaji: /^[\x00-\x7F]+$/.test(name) ? name : "",
        kanji: /^[\x00-\x7F]+$/.test(name) ? "" : name,
        aliases: [],
      }));
      const tagList = tags.split(",").map((s) => s.trim().replace(/^#/, "")).filter(Boolean);
      await save({
        movieId: p.m.id,
        code: code.trim().toUpperCase(),
        titleOrig: titleOrig.trim(),
        titleEn: titleEn.trim(),
        releaseDate: date.trim(),
        studio: studio.trim(),
        label: p.meta?.label ?? "",
        series: series.trim(),
        director: director.trim(),
        actresses,
        tags: tagList,
        coverUrl: p.meta?.coverUrl ?? "",
        source: "manual",
        updatedAt: new Date().toISOString(),
      });
      toast({ kind: "ok", title: "บันทึกข้อมูลแล้ว", detail: code.trim().toUpperCase() || p.m.name });
      p.onClose();
    } catch (e) {
      toast({ kind: "bad", title: "บันทึกไม่สำเร็จ", detail: String(e) });
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={p.open} onClose={p.onClose} kind="work" title="แก้ไขข้อมูลหนังผู้ใหญ่" actions={
      <>
        <button type="button" className="btn btn-ghost" style={{ marginRight: "auto" }} disabled={busy} onClick={readNfo}><IcFile size={14} />อ่านจาก .nfo</button>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={p.onClose}>ยกเลิก</button>
        <button type="button" className="btn btn-main" disabled={busy} onClick={submit}><IbTick size={14} />บันทึก</button>
      </>
    }>
      <div className="javform">
        <div className="javgrid2">
          <label className="javfld"><span>รหัสหนัง</span>
            <div style={{ display: "flex", gap: 6 }}>
              <input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="เช่น SSIS-001" style={{ flex: 1 }} />
              <button type="button" className="btn btn-ghost btn-sm" title="แกะรหัสจากชื่อไฟล์" onClick={parseFromName}><IcSearch size={13} />แกะรหัส</button>
            </div>
          </label>
          <label className="javfld"><span>วันวางขาย</span><input className="input" value={date} onChange={(e) => setDate(e.target.value)} placeholder="YYYY-MM-DD" /></label>
        </div>
        <label className="javfld"><span>ชื่อเรื่องต้นฉบับ (ญี่ปุ่น)</span><input className="input" value={titleOrig} onChange={(e) => setTitleOrig(e.target.value)} /></label>
        <label className="javfld"><span>ชื่อเรื่องภาษาอังกฤษ</span><input className="input" value={titleEn} onChange={(e) => setTitleEn(e.target.value)} /></label>
        <div className="javgrid2">
          <label className="javfld"><span>สตูดิโอ / ค่าย</span><input className="input" value={studio} onChange={(e) => setStudio(e.target.value)} placeholder="เช่น S1 NO.1 STYLE" /></label>
          <label className="javfld"><span>ซีรีส์</span><input className="input" value={series} onChange={(e) => setSeries(e.target.value)} /></label>
        </div>
        <div className="javgrid2">
          <label className="javfld"><span>นักแสดง (คั่นด้วยจุลภาค)</span><input className="input" value={acts} onChange={(e) => setActs(e.target.value)} placeholder="เช่น Aoi Sakura, Rin Fujimoto" /></label>
          <label className="javfld"><span>ผู้กำกับ</span><input className="input" value={director} onChange={(e) => setDirector(e.target.value)} /></label>
        </div>
        <label className="javfld"><span>แท็ก (คั่นด้วยจุลภาค)</span><input className="input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="เช่น เดี่ยว, ดราม่า, ซับไทย" /></label>
        {acts.trim() && (
          <div className="javchips" style={{ alignItems: "center" }}>
            <span className="small" style={{ color: "var(--txt2)" }}>กดหัวใจนักแสดงที่ชอบ:</span>
            {acts.split(",").map((s) => s.trim()).filter(Boolean).map((name) => {
              const fav = isFavActress(favs, name);
              return (
                <button key={name} type="button" className={"javchip act" + (fav ? " fav" : "")} style={{ gap: 5 }} onClick={() => void update({ javFavActresses: toggleFavActress(favs, name) })}>
                  <IcLike size={12} fill={fav} stroke={fav ? LIKE_PINK : "currentColor"} />{name}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Dialog>
  );
}
