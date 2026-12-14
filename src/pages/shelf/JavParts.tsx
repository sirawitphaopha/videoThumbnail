/* ส่วนเสริมของหน้าคลังหนังผู้ใหญ่ (ROADMAP ข้อ 20 · แผน docs/PLAN-2026-12-11-ข้อมูลหนังผู้ใหญ่.md ขั้น 2)
   แถบกรองย้ายไป JavFilterBar.tsx · การ์ดข้อมูลในแผงรายละเอียดขวา (Detail.tsx) · หน้าต่างแก้ข้อมูลรายเรื่อง */
import { useEffect, useState } from "react";
import Dialog from "../../components/Dialog";
import ThaiInput from "../../components/ThaiInput";
import { IbPencil, IbTick, IcFile, IcLike, IcLink, IcRefresh, IcSearch, IcDownload, LIKE_PINK } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, type JavMeta, type Movie } from "../../lib/api";
import { actressLabel, isFavActress, toggleFavActress, useJavMeta } from "../../lib/javMeta";
import { aliasesOf } from "../../lib/actressAlias";
import { useSettings } from "../../lib/settings";
import JavWebDialog from "./JavWebDialog";
import JavRefetchFields, { type RefetchField } from "./JavRefetchFields";

export function JavDetailCard(p: {
  m: Movie;
  onFilterActress?: (name: string) => void;
  /** ตัวกรองที่ใช้อยู่ ชิปที่ตรงไฮไลต์ บอกว่ากดซ้ำเพื่อเลิกกรอง (BUGS ข้อ 584.36) */
  active?: { actress: string; studio: string; label: string; series: string; tag: string };
  onFilterStudio?: (name: string) => void;
  /** กดป้ายหรือซีรีส์เพื่อกรอง (BUGS ข้อ 584.143) */
  onFilterLabel?: (name: string) => void;
  onFilterSeries?: (name: string) => void;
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
          <div className="small" style={{ color: "var(--txt2)", textAlign: "left", textJustify: "auto" }}>
            {meta.titleEn}{meta.releaseDate ? <span className="nw" style={{ marginLeft: 8 }}>วางขาย {meta.releaseDate}</span> : null}
          </div>
        ) : meta?.releaseDate ? (
          <div className="small" style={{ color: "var(--txt2)" }}>วางขาย <span className="nw">{meta.releaseDate}</span></div>
        ) : null}
        {!meta && <div className="small" style={{ color: "var(--txt3)" }}>ยังไม่มีข้อมูลเรื่องนี้ กดแก้ข้อมูลหรืออ่านจากไฟล์ .nfo</div>}
        {(meta?.actresses.length || meta?.studio || meta?.label || meta?.series || meta?.tags.length) ? (
          <div className="javchips">
            {meta && meta.actresses.length === 0 && (
              // เว็บไม่บอกชื่อนักแสดง กดแล้วเปิดเว็บหาข้อมูล ลากกรอบตรงรายชื่อหรืออ่านทั้งหน้า เติมเฉพาะช่องที่ว่าง (BUGS ข้อ 394.1)
              <button type="button" className="javchip act" title="เว็บที่ดึงข้อมูลไม่บอกชื่อนักแสดง กดเพื่อเปิดเว็บหาชื่อ" onClick={() => setWebOpen(true)} data-jav-noact>ไม่ระบุนักแสดง · หาจากเว็บ</button>
            )}
            {meta?.actresses.map((a, i) => {
              const lbl = actressLabel(a, mode);
              const fav = isFavActress(favs, lbl);
              // ชื่ออื่นจากตัวรวมชื่อ ทั้งที่เว็บบอกและที่ตั้งเอง ต่อท้ายในวงเล็บสีจาง ชี้แล้วเห็นทุกชื่อ (BUGS ข้อ 584.46 พี่กัน "เอาใส่ที่รายละเอียดหนังด้วย")
              // เทียบตัวสะกดตรง ๆ ห้ามใช้ aliasKey เพราะคืนกุญแจของทั้งกลุ่ม ชื่อเก่าได้กุญแจเดียวกับชื่อหลักแล้วโดนตัดหมด
              const alts = aliasesOf(lbl).map((x) => x.name).filter((x) => x.trim().toLowerCase() !== lbl.trim().toLowerCase());
              return (
                <span key={lbl + i} className={"javchip act javchip-wrap" + (fav ? " fav" : "") + (p.active?.actress === lbl ? " on" : "")}>
                  <button type="button" className="javchip-btn" aria-pressed={p.active?.actress === lbl} title={(alts.length ? `ชื่ออื่น ${alts.join(", ")}\n` : "") + (p.active?.actress === lbl ? "กดอีกครั้งเพื่อเลิกกรอง" : "กดเพื่อกรองเฉพาะเรื่องของนักแสดงคนนี้")} onClick={() => p.onFilterActress?.(lbl)} data-jav-chip-act>
                    {lbl}{alts.length > 0 && <span className="javchip-alias" data-jav-chip-alias>({alts[0]}{alts.length > 1 ? ` +${alts.length - 1}` : ""})</span>}
                  </button>
                  <button type="button" className="javchip-heart" aria-label={fav ? "เลิกกดหัวใจ" : "กดหัวใจนักแสดง"} aria-pressed={fav} title={fav ? "เลิกกดหัวใจ" : "กดหัวใจนักแสดงที่ชอบ"} onClick={() => void update({ javFavActresses: toggleFavActress(favs, lbl) })}>
                    <IcLike size={12} fill={fav} stroke={fav ? LIKE_PINK : "currentColor"} />
                  </button>
                </span>
              );
            })}
            {meta?.studio && (
              <button type="button" className={"javchip studio" + (p.active?.studio === meta.studio ? " on" : "")} aria-pressed={p.active?.studio === meta.studio} title={p.active?.studio === meta.studio ? "กดอีกครั้งเพื่อเลิกกรอง" : "กดเพื่อกรองเฉพาะค่ายนี้"} onClick={() => p.onFilterStudio?.(meta.studio)} data-jav-chip-studio>
                <span className="javchip-k">ค่าย</span>{meta.studio}
              </button>
            )}
            {/* ป้ายกับซีรีส์ กดกรองได้แบบค่าย ป้ายชื่อเดียวกับค่ายไม่ขึ้นซ้ำ (BUGS ข้อ 584.143 พี่กัน "กดกรองจากรายละเอียดหนังได้ด้วย") */}
            {meta?.label && meta.label.trim().toLowerCase() !== meta.studio.trim().toLowerCase() && (
              <button type="button" className={"javchip studio" + (p.active?.label === meta.label ? " on" : "")} aria-pressed={p.active?.label === meta.label} title={p.active?.label === meta.label ? "กดอีกครั้งเพื่อเลิกกรอง" : "กดเพื่อกรองเฉพาะป้ายนี้"} onClick={() => p.onFilterLabel?.(meta.label)} data-jav-chip-label>
                <span className="javchip-k">ป้าย</span>{meta.label}
              </button>
            )}
            {meta?.series && (
              <button type="button" className={"javchip studio" + (p.active?.series === meta.series ? " on" : "")} aria-pressed={p.active?.series === meta.series} title={p.active?.series === meta.series ? "กดอีกครั้งเพื่อเลิกกรอง" : "กดเพื่อกรองเฉพาะซีรีส์นี้"} onClick={() => p.onFilterSeries?.(meta.series)} data-jav-chip-series>
                <span className="javchip-k">ซีรีส์</span>{meta.series}
              </button>
            )}
            {meta?.tags.map((t) => (
              <button key={t} type="button" className={"javchip" + (p.active?.tag === t ? " on" : "")} style={{ cursor: "pointer" }} aria-pressed={p.active?.tag === t} title={p.active?.tag === t ? "กดอีกครั้งเพื่อเลิกกรอง" : "กดเพื่อกรองเฉพาะแท็กนี้"} onClick={() => p.onFilterTag?.(t)} data-jav-chip-tag>#{t}</button>
            ))}
          </div>
        ) : null}
        <div className="javcard-acts">
          {p.onOpenBatch && <button type="button" className="btn btn-main btn-sm" style={{ gridColumn: "1 / -1" }} onClick={p.onOpenBatch}><IcDownload size={13} />ดึงข้อมูลจากรหัส</button>}
          <button type="button" className="btn btn-ghost btn-sm" style={{ gridColumn: "1 / -1" }} onClick={() => setWebOpen(true)}><IcLink size={13} />เปิดเว็บหาข้อมูล (JavBus / JavLibrary)</button>
          {p.onOpenRename && <button type="button" className="btn btn-ghost btn-sm" onClick={p.onOpenRename}><IbPencil size={13} />ตั้งชื่อตามรหัส</button>}
          {/* ปุ่มที่กดไม่ได้จางและบอกเหตุผล แบบปุ่มทั้งโปรแกรม (BUGS ข้อ 369.6 เดิมใช้ disabled เฉย ๆ) */}
          <button type="button" className={"btn btn-sm " + (busy ? "btn-wait" : "btn-ghost")} aria-disabled={busy || undefined} title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : undefined} onClick={() => { if (!busy) void doImport(); }}><IcRefresh size={13} />อ่าน .nfo</button>
          <button type="button" className={"btn btn-sm " + (busy || !meta ? "btn-wait" : "btn-ghost")} aria-disabled={busy || !meta || undefined} title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : !meta ? "ยังไม่มีข้อมูลของเรื่องนี้ ดึงข้อมูลหรือแก้ข้อมูลก่อน" : undefined} onClick={() => { if (!busy && meta) void doExport(); }}><IcFile size={13} />ส่งออก .nfo</button>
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
  const [runtime, setRuntime] = useState("");
  const [rating, setRating] = useState("");
  const [plot, setPlot] = useState("");
  const [cover, setCover] = useState("");
  // นักแสดงที่ดึงทับมา เก็บข้อมูลเต็ม (ชื่อสองภาษา รูป) ไว้ใช้ตอนบันทึก (BUGS ข้อ 518.2)
  const [gotActs, setGotActs] = useState<JavMeta["actresses"]>([]);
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
    setRuntime(x?.runtime ?? "");
    setRating(x?.rating ?? "");
    setPlot(x?.plot ?? "");
    setCover(x?.coverUrl ?? "");
    setGotActs([]);
  }, [p.open, p.meta]);

  // ดึงทับเฉพาะช่องที่เลือก ช่องที่ได้ค่าว่างจากเว็บไม่ล้างของเดิม (BUGS ข้อ 518.2)
  const applyGot = (g: JavMeta, fields: RefetchField[]) => {
    const has = (f: RefetchField) => fields.includes(f);
    if (has("title")) { if (g.titleOrig) setTitleOrig(g.titleOrig); if (g.titleEn) setTitleEn(g.titleEn); }
    if (has("date") && g.releaseDate) setDate(g.releaseDate);
    if (has("studio") && g.studio) setStudio(g.studio);
    if (has("series") && g.series) setSeries(g.series);
    if (has("director") && g.director) setDirector(g.director);
    if (has("actresses") && g.actresses.length) { setActs(g.actresses.map((a) => a.romaji || a.name || a.kanji).join(", ")); setGotActs(g.actresses); }
    if (has("tags") && g.tags.length) setTags(g.tags.join(", "));
    if (has("runtime") && g.runtime) setRuntime(g.runtime);
    if (has("rating") && g.rating) setRating(g.rating);
    if (has("plot") && g.plot) setPlot(g.plot);
    if (has("cover") && g.coverUrl) setCover(g.coverUrl);
  };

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
      // คนที่มีอยู่แล้วเก็บข้อมูลเดิมไว้ (ชื่อสองภาษา ชื่ออื่น รูปนักแสดง) ไม่ล้างทิ้งตอนบันทึก (AUDIT-2026-12-12 ข้อ 70)
      const old = [...gotActs, ...(p.meta?.actresses ?? [])];
      const actresses = acts.split(",").map((s) => s.trim()).filter(Boolean).map((name) => old.find((a) => [a.romaji, a.name, a.kanji].includes(name)) ?? {
        name,
        romaji: /^[\x00-\x7F]+$/.test(name) ? name : "",
        kanji: /^[\x00-\x7F]+$/.test(name) ? "" : name,
        aliases: [],
      });
      const tagList = tags.split(",").map((s) => s.trim().replace(/^#/, "")).filter(Boolean);
      await save({
        ...p.meta,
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
        coverUrl: cover,
        source: "manual",
        updatedAt: new Date().toISOString(),
        runtime: runtime.replace(/\D/g, ""),
        rating: rating.trim(),
        plot: plot.trim(),
      });
      toast({ kind: "ok", title: "บันทึกข้อมูลแล้ว", detail: code.trim().toUpperCase() || p.m.name });
      p.onClose();
    } catch (e) {
      toast({ kind: "bad", title: "บันทึกไม่สำเร็จ", detail: String(e) });
    } finally { setBusy(false); }
  };

  return (
    // หน้าต่างกว้าง 960 ชื่อเรื่องกับเรื่องย่อยาวอ่านได้ในช่อง (BUGS ข้อ 582 พี่กันทัก "ปุ่มแก้ไข popup จะเเคบไปไหน" · เดิมกว้าง 440)
    <Dialog open={p.open} onClose={p.onClose} kind="work" width={960} title="แก้ไขข้อมูลหนังผู้ใหญ่" actions={
      <>
        {/* ระหว่างบันทึกหรืออ่าน ปุ่มจางและบอกเหตุผล (BUGS ข้อ 369.6) */}
        <button type="button" className={"btn " + (busy ? "btn-wait" : "btn-ghost")} style={{ marginRight: "auto" }} aria-disabled={busy || undefined} title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : undefined} onClick={() => { if (!busy) void readNfo(); }}><IcFile size={14} />อ่านจาก .nfo</button>
        <button type="button" className={"btn " + (busy ? "btn-wait" : "btn-ghost")} aria-disabled={busy || undefined} title={busy ? "กำลังทำงาน รอให้เสร็จก่อน" : undefined} onClick={() => { if (!busy) p.onClose(); }}>ยกเลิก</button>
        <button type="button" className={"btn " + (busy ? "btn-wait" : "btn-main")} aria-disabled={busy || undefined} title={busy ? "กำลังบันทึก รอสักครู่" : undefined} onClick={() => { if (!busy) void submit(); }}><IbTick size={14} />{busy ? "กำลังบันทึก…" : "บันทึก"}</button>
      </>
    }>
      <div className="javform">
        <div className="javgrid2">
          <label className="javfld"><span>รหัสหนัง</span>
            <div style={{ display: "flex", gap: 6 }}>
              <div style={{ flex: 1, minWidth: 0 }}><ThaiInput label="รหัสหนัง" value={code} onChange={setCode} placeholder="เช่น SSIS-001" /></div>
              <button type="button" className="btn btn-ghost btn-sm" title="แกะรหัสจากชื่อไฟล์" onClick={parseFromName}><IcSearch size={13} />แกะรหัส</button>
            </div>
          </label>
          <label className="javfld"><span>วันวางขาย</span><ThaiInput label="วันวางขาย" value={date} onChange={setDate} placeholder="YYYY-MM-DD" /></label>
        </div>
        <label className="javfld"><span>ชื่อเรื่องต้นฉบับ (ญี่ปุ่น)</span><textarea className="javplot jt2" lang="ja" value={titleOrig} onChange={(e) => setTitleOrig(e.target.value.replace(/\n/g, " "))} rows={2} spellCheck={false} aria-label="ชื่อเรื่องต้นฉบับ (ญี่ปุ่น)" data-jav-title-orig /></label>
        <label className="javfld"><span>ชื่อเรื่องภาษาอังกฤษ</span><textarea className="javplot jt2" value={titleEn} onChange={(e) => setTitleEn(e.target.value.replace(/\n/g, " "))} rows={2} spellCheck={false} aria-label="ชื่อเรื่องภาษาอังกฤษ" data-jav-title-en-input /></label>
        <div className="javgrid2">
          <label className="javfld"><span>สตูดิโอ / ค่าย</span><ThaiInput label="สตูดิโอ / ค่าย" value={studio} onChange={setStudio} placeholder="เช่น S1 NO.1 STYLE" /></label>
          <label className="javfld"><span>ซีรีส์</span><ThaiInput label="ซีรีส์" value={series} onChange={setSeries} /></label>
        </div>
        <div className="javgrid2">
          <label className="javfld"><span>นักแสดง (คั่นด้วยจุลภาค)</span><ThaiInput label="นักแสดง (คั่นด้วยจุลภาค)" value={acts} onChange={setActs} placeholder="เช่น Aoi Sakura, Rin Fujimoto" /></label>
          <label className="javfld"><span>ผู้กำกับ</span><ThaiInput label="ผู้กำกับ" value={director} onChange={setDirector} /></label>
        </div>
        <label className="javfld"><span>แท็ก (คั่นด้วยจุลภาค)</span><ThaiInput label="แท็ก (คั่นด้วยจุลภาค)" value={tags} onChange={setTags} placeholder="เช่น เดี่ยว, ดราม่า, ซับไทย" /></label>
        {/* ช่องที่ .nfo แบบ Javinizer ใช้ Jellyfin ขึ้นเรื่องย่อ ความยาว คะแนน (AUDIT-2026-12-12 ข้อ 70 · BUGS ข้อ 464.1) */}
        <div className="javgrid2" data-jav-nfo-fields>
          <label className="javfld"><span>ความยาว (นาที)</span><ThaiInput label="ความยาว (นาที)" value={runtime} onChange={setRuntime} placeholder="เช่น 120" /></label>
          <label className="javfld"><span>คะแนนเต็ม 10</span><ThaiInput label="คะแนนเต็ม 10" value={rating} onChange={setRating} placeholder="เช่น 8.5" /></label>
        </div>
        {/* เรื่องย่อยาวหลายประโยค กล่องหลายบรรทัดอ่านได้ทั้งเรื่อง (BUGS ข้อ 583.2 · เดิมช่องบรรทัดเดียวเห็นแค่ต้นเรื่อง) */}
        <label className="javfld"><span>เรื่องย่อ</span><textarea className="javplot" value={plot} onChange={(e) => setPlot(e.target.value)} rows={4} spellCheck={false} aria-label="เรื่องย่อ" data-jav-plot /></label>
        <JavRefetchFields movieId={p.m.id} code={code} onGot={applyGot} />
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
