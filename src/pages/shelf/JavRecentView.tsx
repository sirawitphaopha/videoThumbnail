/* แท็บ "ดึงล่าสุด" ของคลังหนังผู้ใหญ่ — แสดงปกคู่กับรายละเอียด AV เต็มใบ เรียงจากเรื่องที่ดึง/อัปเดตล่าสุด */
import { useState } from "react";
import CtxMenu from "../../components/CtxMenu";
import { IbPlay, IbSave, IcFile, IcLike, IcPoster, IcSearch, LIKE_PINK } from "../../components/icons";
import { useToast } from "../../components/Toasts";
import { javApi, thumbUrl, type JavMeta, type Movie } from "../../lib/api";
import { actressLabel, isFavActress, javMetaTime, saveCoverAs, toggleFavActress } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";
import type { PosterStart } from "../poster/PosterPage";
import JavActressCrop, { resolveMovieCoverPath } from "./JavActressCrop";
import { Hl } from "./common";

function fmtUpdated(iso?: string): string {
  const t = javMetaTime({ updatedAt: iso } as JavMeta);
  if (!t) return "";
  try {
    return new Date(t).toLocaleString("th-TH", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export default function JavRecentView(p: {
  movies: Movie[];
  javMap: Record<string, JavMeta>;
  selId: string | null;
  used: string;
  size: "s" | "m" | "l";
  orient: "tall" | "wide";
  onlyImages: boolean;
  onSel: (id: string) => void;
  onPlay: (m: Movie) => void;
  onFilterActress: (name: string) => void;
  onFilterStudio: (name: string) => void;
  onFilterTag: (tag: string) => void;
  onCoverCrop?: (moviePath: string, image: PosterStart) => void;
  /** ปุ่มในหน้าว่าง (BUGS ข้อ 369.1 พี่กันทัก "ไหนปุ่มดึงรหัส" เดิมข้อความบอกให้กดสองปุ่มนี้ แต่หน้านี้ไม่มี) · adultTotal เรื่องในคลังหนังผู้ใหญ่ทั้งหมด noMeta ที่ยังไม่มีข้อมูล */
  adultTotal?: number; noMeta?: number; importing?: boolean;
  onOpenBatch?: () => void; onImportAll?: () => void;
}) {
  const { settings, update } = useSettings();
  const toast = useToast();
  const mode = settings?.javNameMode ?? "romaji";
  const favs = settings?.javFavActresses ?? [];
  const [ctx, setCtx] = useState<{ m: Movie; meta: JavMeta; x: number; y: number } | null>(null);
  const [actCrop, setActCrop] = useState<{ name: string; path: string } | null>(null);

  if (p.movies.length === 0) {
    return (
      <div className="empty-search" data-jav-recent-empty>
        <div style={{ fontSize: 14 }}>ยังไม่มีเรื่องที่ดึงข้อมูลในตัวกรองนี้</div>
        <div className="small">{p.adultTotal ? "กด “ดึงข้อมูลจากรหัส” หรือ “นำเข้า .nfo ทั้งหมด” เพื่อเริ่มสะสมข้อมูล" : "ยังไม่มีเรื่องในคลังหนังผู้ใหญ่ ตั้งโฟลเดอร์ในหน้าตั้งค่าหัวข้อคลังหนังผู้ใหญ่ก่อน"}</div>
        {(p.onOpenBatch || p.onImportAll) && (
          <div className="minirow">
            {p.onOpenBatch && <button type="button" className={"btn btn-sm " + (!p.adultTotal ? "btn-wait" : "btn-main")} aria-disabled={!p.adultTotal || undefined} title={!p.adultTotal ? "ยังไม่มีเรื่องในคลังหนังผู้ใหญ่" : undefined}
              onClick={() => { if (p.adultTotal) p.onOpenBatch?.(); }} data-jav-recent-batch><IcSearch size={14} />ดึงข้อมูลจากรหัส ({p.noMeta || p.adultTotal || 0})</button>}
            {p.onImportAll && <button type="button" className={"btn btn-sm " + (!p.adultTotal || p.importing ? "btn-wait" : "btn-ghost")} aria-disabled={!p.adultTotal || p.importing || undefined}
              title={p.importing ? "กำลังอ่าน .nfo รอให้เสร็จก่อน" : !p.adultTotal ? "ยังไม่มีเรื่องในคลังหนังผู้ใหญ่" : undefined} onClick={() => { if (p.adultTotal && !p.importing) p.onImportAll?.(); }} data-jav-recent-nfo>
              <IcFile size={14} />{p.importing ? "กำลังอ่าน .nfo…" : "นำเข้า .nfo ทั้งหมด"}</button>}
          </div>
        )}
      </div>
    );
  }

  const openCrop = async (m: Movie, meta: JavMeta) => {
    if (!meta.coverUrl || !p.onCoverCrop) return;
    try {
      const localPath = await javApi.downloadCover(meta.coverUrl, meta.code || m.name);
      p.onCoverCrop(m.path, { path: localPath, geo: { rotate: 0, flip: false, mode: "crop", pad: "#f6dbe5", x: 0.525, y: 0, w: 0.475, h: 1 } });
    } catch (e) {
      toast({ kind: "bad", title: "โหลดรูปปกไม่สำเร็จ", detail: String(e) });
    }
  };

  const dlCover = async (m: Movie, meta: JavMeta) => {
    if (!meta.coverUrl) return;
    try {
      const saved = await saveCoverAs(meta.coverUrl, meta.code || m.name);
      if (saved) toast({ kind: "ok", title: "บันทึกรูปปกแล้ว", detail: saved });
    } catch (e) {
      toast({ kind: "bad", title: "ดาวน์โหลดรูปปกไม่สำเร็จ", detail: String(e) });
    }
  };

  return (
    <div className={"javrecent-grid size-" + p.size + (p.onlyImages ? " only" : "") + (p.orient === "wide" ? " orient-wide" : "")} data-jav-recent>
      {p.movies.map((m) => {
        const meta = p.javMap[m.id];
        if (!meta) return null;
        const src = thumbUrl(m.thumb);
        const wide = p.orient === "wide" || (src != null && (m.coverAspect ?? 0) >= 1);
        const when = fmtUpdated(meta.updatedAt);
        return (
          <div key={m.id} className={"javrecent-card" + (wide ? " has-wide" : "") + (p.selId === m.id ? " sel" : "")} title={p.onlyImages ? `${meta.code || m.name} · ${meta.titleOrig || meta.titleEn}` : undefined} onClick={() => p.onSel(m.id)} onContextMenu={(e) => { e.preventDefault(); setCtx({ m, meta, x: e.clientX, y: e.clientY }); }}>
            <div className={"javrecent-cover" + (wide ? " wide" : "")}>
              {src ? <img src={src} alt="" loading="lazy" draggable={false} /> : (
                <div className="cover none" style={{ width: "100%", height: "100%", fontSize: 11 }}>ยังไม่มีปก</div>
              )}
            </div>
            {!p.onlyImages && <div className="javrecent-body">
              <div className="javrecent-top">
                <span className="javpill code"><Hl text={meta.code || m.name} used={p.used} /></span>
                {meta.source && <span className="javpill ok">{meta.source}</span>}
                {meta.releaseDate && <span className="small" style={{ color: "var(--txt2)" }}>วางขาย {meta.releaseDate}</span>}
                {when && <span className="small" style={{ color: "var(--txt3)", marginLeft: "auto" }}>ดึงเมื่อ {when}</span>}
              </div>

              <div className="javrecent-ttl">
                <Hl text={meta.titleOrig || meta.titleEn || m.name} used={p.used} />
              </div>
              {meta.titleEn && meta.titleEn !== meta.titleOrig && (
                <div className="small" style={{ color: "var(--txt2)" }}><Hl text={meta.titleEn} used={p.used} /></div>
              )}

              <div className="javchips" onClick={(e) => e.stopPropagation()}>
                {meta.actresses.map((a, i) => {
                  const lbl = actressLabel(a, mode);
                  const fav = isFavActress(favs, lbl);
                  return (
                    <span key={lbl + i} className={"javchip act javchip-wrap" + (fav ? " fav" : "")}>
                      <button type="button" className="javchip-btn" title="กรองเฉพาะนักแสดงคนนี้" onClick={() => p.onFilterActress(lbl)}>
                        <Hl text={lbl} used={p.used} />
                      </button>
                      <button type="button" className="javchip-heart" aria-label={fav ? "เลิกกดหัวใจ" : "กดหัวใจนักแสดง"} aria-pressed={fav} title={fav ? "เลิกกดหัวใจ" : "กดหัวใจนักแสดงที่ชอบ"} onClick={() => void update({ javFavActresses: toggleFavActress(favs, lbl) })}>
                        <IcLike size={12} fill={fav} stroke={fav ? LIKE_PINK : "currentColor"} />
                      </button>
                    </span>
                  );
                })}
                {meta.studio && (
                  <button type="button" className="javchip studio" title="กรองเฉพาะค่ายนี้" onClick={() => p.onFilterStudio(meta.studio)}>
                    <Hl text={meta.studio} used={p.used} />
                  </button>
                )}
                {meta.series && <span className="javchip">ซีรีส์: {meta.series}</span>}
                {meta.tags.slice(0, 8).map((t) => (
                  <button key={t} type="button" className="javchip" style={{ cursor: "pointer" }} title="กรองเฉพาะแท็กนี้" onClick={() => p.onFilterTag(t)}>
                    #{t}
                  </button>
                ))}
              </div>

              <div className="javrecent-acts" onClick={(e) => e.stopPropagation()}>
                <button type="button" className={"btn btn-sm " + (m.missing ? "btn-wait" : "btn-main")} aria-disabled={m.missing || undefined} title={m.missing ? "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : undefined} onClick={() => { if (!m.missing) p.onPlay(m); }}><IbPlay size={13} />เปิดเล่น</button>
                {meta.coverUrl && p.onCoverCrop && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => void openCrop(m, meta)}><IcPoster size={13} />ตั้งค่าปก</button>
                )}
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => p.onSel(m.id)}>รายละเอียด</button>
              </div>
            </div>}
          </div>
        );
      })}
      {ctx && (() => {
        const names = ctx.meta.actresses.map((a) => actressLabel(a, mode)).filter(Boolean);
        const goCrop = async (nm: string) => {
          const path = await resolveMovieCoverPath(ctx.m, ctx.meta);
          if (!path) { toast({ kind: "info", title: "ยังไม่มีรูปปกของเรื่องนี้" }); return; }
          setActCrop({ name: nm, path });
        };
        return (
          <CtxMenu menu="jav-recent" title={ctx.meta.code || ctx.m.name} x={ctx.x} y={ctx.y} onClose={() => setCtx(null)} groups={[[
            ...(names.length === 1
              ? [{ id: "act-photo", label: `สร้างรูปนักแสดง (${names[0]})…`, icon: <IcLike size={15} />, run: () => void goCrop(names[0]) }]
              : names.length > 1
                ? [{ id: "act-photo", label: "สร้างรูปนักแสดงจากปกนี้", icon: <IcLike size={15} />, sub: names.map((nm) => ({ id: `act:${nm}`, label: nm, run: () => void goCrop(nm) })) }]
                : []),
            { id: "dl", label: "ดาวน์โหลดรูปปก…", icon: <IbSave size={15} />, why: ctx.meta.coverUrl ? null : "ยังไม่มีลิงก์รูปปก", run: () => void dlCover(ctx.m, ctx.meta) },
            ...(p.onCoverCrop ? [{ id: "crop", label: "ตั้งค่า/ครอปปก", icon: <IcPoster size={15} />, why: ctx.meta.coverUrl ? null : "ยังไม่มีลิงก์รูปปก", run: () => void openCrop(ctx.m, ctx.meta) }] : []),
            { id: "play", label: "เปิดเล่น", icon: <IbPlay size={15} />, why: ctx.m.missing ? "หาไฟล์ไม่เจอ" : null, run: () => p.onPlay(ctx.m) },
          ]]} />
        );
      })()}
      {actCrop && <JavActressCrop actressName={actCrop.name} imagePath={actCrop.path} onClose={() => setActCrop(null)} />}
    </div>
  );
}
