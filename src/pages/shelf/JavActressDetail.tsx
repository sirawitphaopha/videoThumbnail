/* แผงขวาแสดงรายละเอียดนักแสดงที่ชอบ — รูปใหญ่ ปุ่มใส่/เปลี่ยน/ลบรูป และลิสต์หนังทั้งหมดของนักแสดงคนนั้น */
import { useState } from "react";
import { IbPlay, IbTrash, IcLike, IcPoster, LIKE_PINK } from "../../components/icons";
import JavActressCrop, { resolveMovieCoverPath } from "./JavActressCrop";
import { pickFile, thumbUrl, type JavMeta, type Movie } from "../../lib/api";
import { actressLabel, getActressPhoto, isFavActress, toggleFavActress, withActressPhoto } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";

export default function JavActressDetail(p: {
  name: string;
  movies: Movie[];
  javMap: Record<string, JavMeta>;
  onClose: () => void;
  onOpenMovie: (id: string) => void;
  onPlay: (m: Movie) => void;
  onViewShelf: (name: string) => void;
}) {
  const { settings, update } = useSettings();
  const mode = settings?.javNameMode ?? "romaji";
  const favs = settings?.javFavActresses ?? [];
  const photos = settings?.javActressPhotos ?? {};
  const fav = isFavActress(favs, p.name);
  const photoPath = getActressPhoto(photos, p.name) ?? null;
  const photoUrl = thumbUrl(photoPath);
  const [cropPath, setCropPath] = useState<string | null>(null);

  const k = p.name.trim().toLowerCase();
  const list = p.movies.filter((m) =>
    (p.javMap[m.id]?.actresses ?? []).some((a) => {
      const lbl = actressLabel(a, mode).trim().toLowerCase();
      return lbl === k || a.name.trim().toLowerCase() === k || a.romaji.trim().toLowerCase() === k || a.kanji.trim().toLowerCase() === k;
    }),
  );
  const studios = [...new Set(list.map((m) => p.javMap[m.id]?.studio ?? "").filter(Boolean))];

  const pickPhoto = async () => {
    const picked = await pickFile("image");
    if (picked) { setCropPath(picked); return; }
  };

  const cropFromFirstCover = async () => {
    for (const m of list) {
      const path = await resolveMovieCoverPath(m, p.javMap[m.id]);
      if (path) { setCropPath(path); return; }
    }
  };

  const clearPhoto = async () => {
    await update({ javActressPhotos: withActressPhoto(photos, p.name, null) });
  };

  return (
    <aside className="detail" data-jav-actress-detail>
      <div className="dhead">
        <span>ข้อมูลนักแสดง</span>
        <button type="button" className="dclose" onClick={p.onClose} aria-label="ปิดแผงรายละเอียด">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <div>
        <div className="javact-detail-photo" onClick={() => void pickPhoto()} title="กดเพื่อใส่หรือเปลี่ยนรูปนักแสดง">
          {photoUrl ? (
            <img src={photoUrl} alt={p.name} draggable={false} />
          ) : (
            <div className="javact-none">
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                <circle cx="12" cy="8" r="4" />
                <path d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6" />
              </svg>
              <span>กดเพื่อใส่รูปนักแสดง</span>
            </div>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 10 }}>
          <div style={{ fontWeight: 700, fontSize: 16, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label={fav ? "นำออกจากนักแสดงที่ชอบ" : "กดหัวใจนักแสดง"}
            onClick={() => void update({ javFavActresses: toggleFavActress(favs, p.name) })}
          >
            <IcLike size={14} fill={fav} stroke={fav ? LIKE_PINK : "currentColor"} />
          </button>
        </div>

        <div className="small" style={{ color: "var(--txt2)", marginTop: 2 }}>
          {list.length} เรื่องในคลัง{studios.length > 0 ? ` · ${studios.join(", ")}` : ""}
        </div>

        <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
          {/* ปุ่มที่กดไม่ได้จางและบอกเหตุผล (BUGS ข้อ 369.6) */}
          <button type="button" className={"btn btn-sm " + (list.length === 0 ? "btn-wait" : "btn-main")} style={{ flex: 1 }} aria-disabled={list.length === 0 || undefined} title={list.length === 0 ? "ยังไม่มีหนังของนักแสดงคนนี้ในคลัง" : undefined} onClick={() => { if (list.length) p.onViewShelf(p.name); }}>
            ดูบนชั้นวาง ({list.length})
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void pickPhoto()}>
            <IcPoster size={13} />{photoPath ? "เปลี่ยนรูป" : "ใส่รูป"}
          </button>
          {list.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" title="ครอปจากปกหนังเรื่องแรกของนักแสดงคนนี้" onClick={() => void cropFromFirstCover()}>
              ครอปจากปก
            </button>
          )}
          {photoPath && (
            <button type="button" className="btn btn-ghost btn-sm" title="ลบรูป" aria-label="ลบรูป" onClick={() => void clearPhoto()}>
              <IbTrash size={13} />
            </button>
          )}
        </div>

        <div style={{ fontWeight: 700, fontSize: 13, marginTop: 14, marginBottom: 6, color: "var(--txt2)" }}>
          รายการหนัง ({list.length})
        </div>
        {list.length === 0 ? (
          <div className="small" style={{ color: "var(--txt3)" }}>ยังไม่มีหนังของนักแสดงคนนี้ในคลัง</div>
        ) : (
          <div className="javact-movies">
            {list.map((m) => {
              const meta = p.javMap[m.id];
              const thumb = thumbUrl(m.thumb);
              return (
                <div key={m.id} className="javact-mrow" onClick={() => p.onOpenMovie(m.id)}>
                  <div className="javact-mthumb">
                    {thumb ? <img src={thumb} alt="" loading="lazy" draggable={false} /> : <span className="small" style={{ color: "var(--txt3)" }}>—</span>}
                  </div>
                  <div className="javact-minfo">
                    <div className="javact-mcode">{meta?.code || m.name}</div>
                    <div className="javact-mttl">{meta?.titleOrig || meta?.titleEn || m.name}</div>
                    {meta?.studio && <div className="small" style={{ color: "var(--txt3)" }}>{meta.studio}</div>}
                  </div>
                  <button
                    type="button"
                    className={"btn btn-sm " + (m.missing ? "btn-wait" : "btn-ghost")}
                    style={{ padding: "0 7px", flex: "none" }}
                    aria-disabled={m.missing || undefined}
                    title={m.missing ? "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : "เปิดเล่น"}
                    aria-label="เปิดเล่น"
                    onClick={(e) => { e.stopPropagation(); if (!m.missing) p.onPlay(m); }}
                  >
                    <IbPlay size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {cropPath && <JavActressCrop actressName={p.name} imagePath={cropPath} onClose={() => setCropPath(null)} />}
    </aside>
  );
}
